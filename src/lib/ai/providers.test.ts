import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMockReloader } from '@/lib/test-utils/mock-modules';
import type { ExtractedProductData, MultiSourceInputData } from '@/types/product';

const applyMocks = createMockReloader();

type FetchImpl = (
  url: string,
  init?: unknown,
) => Promise<{
  ok: boolean;
  status: number;
  statusText?: string;
  json: () => Promise<unknown>;
}>;

const loadProviders = async (apiFetchImpl: FetchImpl) => {
  applyMocks({ '@/lib/http/api-fetch': { internalApiFetch: apiFetchImpl } });
  return import(
    `./providers.ts?case=${Math.random()}`
  ) as Promise<typeof import('./providers')>;
};

const minimalResult = (): Partial<ExtractedProductData> => ({
  id: 'p1',
  title: '테스트 상품',
  hasStructuredData: false,
  blocks: [],
  faqs: [],
  specifications: [],
});

// --- getVLMProvider (Factory Pattern) ---------------------------------------

test('getVLMProvider returns a correctly-labeled provider for each known id', async () => {
  const { getVLMProvider } = await loadProviders(async () => {
    throw new Error('not called');
  });
  assert.equal(getVLMProvider('gemini').name, 'Google Gemini 3.6 Flash');
  assert.equal(getVLMProvider('openai').name, 'OpenAI GPT-5.6');
  assert.equal(getVLMProvider('claude').name, 'Anthropic Claude Sonnet 5');
  assert.equal(getVLMProvider('ollama').name, 'Local Ollama / Vision');
});

test('getVLMProvider throws for an unrecognized providerId', async () => {
  const { getVLMProvider } = await loadProviders(async () => {
    throw new Error('not called');
  });
  assert.throws(
    () =>
      getVLMProvider(
        'unknown' as unknown as Parameters<typeof getVLMProvider>[0],
      ),
    /알 수 없는 VLM providerId/,
  );
});

// --- ExternalVLMProvider.extract (via callServerExtractApi) -----------------

test('extract() posts to /api/extract/<providerId> and re-attaches jsonLd/geoScore from the raw server result', async () => {
  let capturedUrl = '';
  const { getVLMProvider } = await loadProviders(async (url) => {
    capturedUrl = String(url);
    return {
      ok: true,
      status: 200,
      json: async () => minimalResult(),
    };
  });
  const input: MultiSourceInputData = { segments: [] };
  const result = await getVLMProvider('gemini').extract(input, {
    providerId: 'gemini',
  });
  assert.equal(capturedUrl, '/api/extract/gemini');
  assert.equal(result.title, '테스트 상품');
  assert.ok(result.jsonLd && Object.keys(result.jsonLd).length > 0);
  assert.ok(result.geoScore);
});

test('extract() accepts a bare SegmentedImage[] (legacy calling convention), normalizing it into segments', async () => {
  let capturedBody: Record<string, unknown> = {};
  const { getVLMProvider } = await loadProviders(async (_url, init) => {
    capturedBody = JSON.parse(
      (init as { body: string }).body,
    ) as Record<string, unknown>;
    return { ok: true, status: 200, json: async () => minimalResult() };
  });
  await getVLMProvider('gemini').extract(
    [{ id: 's1', url: 'blob:x', originalName: 'a.jpg', section: 'hero', alt: 'x' }],
    { providerId: 'gemini' },
  );
  assert.equal((capturedBody.segments as unknown[]).length, 1);
});

test('extract() throws the server-provided error message for a 401/500 response', async () => {
  const { getVLMProvider } = await loadProviders(async () => ({
    ok: false,
    status: 401,
    json: async () => ({ error: 'API 키가 유효하지 않습니다' }),
  }));
  await assert.rejects(
    () =>
      getVLMProvider('gemini').extract({ segments: [] }, { providerId: 'gemini' }),
    /API 키가 유효하지 않습니다/,
  );
});

test('extract() throws a generic message (with status) for a non-401/500 failure', async () => {
  const { getVLMProvider } = await loadProviders(async () => ({
    ok: false,
    status: 400,
    statusText: 'Bad Request',
    json: async () => ({}),
  }));
  await assert.rejects(
    () =>
      getVLMProvider('gemini').extract({ segments: [] }, { providerId: 'gemini' }),
    /AI 추출 요청 실패 \(400\)/,
  );
});

test('extract() falls back to a generic error when the error response body is not JSON', async () => {
  const { getVLMProvider } = await loadProviders(async () => ({
    ok: false,
    status: 500,
    json: async () => {
      throw new Error('not json');
    },
  }));
  await assert.rejects(
    () =>
      getVLMProvider('gemini').extract({ segments: [] }, { providerId: 'gemini' }),
    /AI 서버 오류 \(500\)/,
  );
});

test('extract() wraps a network-level throw into a plain Error with its message', async () => {
  const { getVLMProvider } = await loadProviders(async () => {
    throw new Error('fetch failed: ECONNRESET');
  });
  await assert.rejects(
    () =>
      getVLMProvider('gemini').extract({ segments: [] }, { providerId: 'gemini' }),
    /ECONNRESET/,
  );
});
