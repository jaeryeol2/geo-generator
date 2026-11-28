import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMockReloader } from '@/lib/test-utils/mock-modules';

type FetchImpl = (
  url: string,
  init?: unknown,
) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

const applyMocks = createMockReloader();

const loadDiagnose = async (aiProviderFetch: FetchImpl) => {
  applyMocks({ '@/lib/ai/route-helpers': { aiProviderFetch } });
  return import(
    `./diagnose.ts?case=${Math.random()}`
  ) as Promise<typeof import('./diagnose')>;
};

const neverCalled: FetchImpl = () => {
  throw new Error('aiProviderFetch should not have been called');
};

const goodResult = { friendlyMessage: '친절한 설명', solution: '이렇게 해보세요' };

// --- provider dispatch -------------------------------------------------------

test('diagnoseScrapeFailure defaults to Gemini when no providerId is given', async () => {
  let capturedUrl = '';
  const { diagnoseScrapeFailure } = await loadDiagnose(async (url) => {
    capturedUrl = String(url);
    return {
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: JSON.stringify(goodResult) }] } }],
      }),
    };
  });
  const result = await diagnoseScrapeFailure({
    url: 'https://shop.example.com/p/1',
    apiKey: 'test-key',
  });
  assert.ok(capturedUrl.includes('generativelanguage.googleapis.com'));
  assert.deepEqual(result, goodResult);
});

test('diagnoseScrapeFailure dispatches to the right endpoint per providerId and parses each response shape', async () => {
  const cases: Array<{
    providerId: string;
    urlSubstring: string;
    response: unknown;
  }> = [
    {
      providerId: 'openai',
      urlSubstring: 'api.openai.com',
      response: { choices: [{ message: { content: JSON.stringify(goodResult) } }] },
    },
    {
      providerId: 'claude',
      urlSubstring: 'api.anthropic.com',
      response: { content: [{ text: JSON.stringify(goodResult) }] },
    },
    {
      providerId: 'ollama',
      urlSubstring: '/api/generate',
      response: { response: JSON.stringify(goodResult) },
    },
  ];

  for (const c of cases) {
    let capturedUrl = '';
    const { diagnoseScrapeFailure } = await loadDiagnose(async (url) => {
      capturedUrl = String(url);
      return { ok: true, json: async () => c.response };
    });
    const result = await diagnoseScrapeFailure({
      url: 'https://shop.example.com',
      providerId: c.providerId,
      apiKey: 'test-key',
    });
    assert.ok(capturedUrl.includes(c.urlSubstring), c.providerId);
    assert.deepEqual(result, goodResult, c.providerId);
  }
});

test('diagnoseScrapeFailure treats providerId case-insensitively', async () => {
  const { diagnoseScrapeFailure } = await loadDiagnose(async () => ({
    ok: true,
    json: async () => ({
      candidates: [{ content: { parts: [{ text: JSON.stringify(goodResult) }] } }],
    }),
  }));
  const result = await diagnoseScrapeFailure({
    url: 'https://x.com',
    providerId: 'GEMINI',
    apiKey: 'test-key',
  });
  assert.deepEqual(result, goodResult);
});

test('diagnoseScrapeFailure never calls the AI for an unrecognized providerId - falls straight to the default', async () => {
  const { diagnoseScrapeFailure } = await loadDiagnose(neverCalled);
  const result = await diagnoseScrapeFailure({
    url: 'https://x.com',
    providerId: 'not-a-real-provider',
  });
  assert.match(result.friendlyMessage, /보안 정책/);
});

// --- fallback behavior --------------------------------------------------------

test('diagnoseScrapeFailure falls back to the default message when the AI call is not ok', async () => {
  const { diagnoseScrapeFailure } = await loadDiagnose(async () => ({
    ok: false,
    json: async () => ({}),
  }));
  const result = await diagnoseScrapeFailure({ url: 'https://x.com' });
  assert.match(result.friendlyMessage, /보안 정책/);
});

test('diagnoseScrapeFailure falls back when the AI response is missing a required field', async () => {
  const { diagnoseScrapeFailure } = await loadDiagnose(async () => ({
    ok: true,
    json: async () => ({
      candidates: [
        { content: { parts: [{ text: JSON.stringify({ friendlyMessage: '설명만 있음' }) }] } },
      ],
    }),
  }));
  const result = await diagnoseScrapeFailure({ url: 'https://x.com' });
  assert.match(result.friendlyMessage, /보안 정책/);
});

test('diagnoseScrapeFailure falls back when the AI response text is not valid JSON', async () => {
  const { diagnoseScrapeFailure } = await loadDiagnose(async () => ({
    ok: true,
    json: async () => ({
      candidates: [{ content: { parts: [{ text: '이것은 JSON이 아님' }] } }],
    }),
  }));
  const result = await diagnoseScrapeFailure({ url: 'https://x.com' });
  assert.match(result.friendlyMessage, /보안 정책/);
});

test('diagnoseScrapeFailure falls back when the AI call throws (network error), preferring the caller-supplied error text', async () => {
  const { diagnoseScrapeFailure } = await loadDiagnose(async () => {
    throw new Error('ECONNRESET');
  });
  const result = await diagnoseScrapeFailure({
    url: 'https://x.com',
    error: '원본 스크래핑 에러 메시지',
  });
  assert.equal(result.friendlyMessage, '원본 스크래핑 에러 메시지');
});

test('diagnoseScrapeFailure skips the AI call entirely when a keyed provider has no API key available', async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const { diagnoseScrapeFailure } = await loadDiagnose(neverCalled);
    const result = await diagnoseScrapeFailure({
      url: 'https://x.com',
      providerId: 'gemini',
    });
    assert.match(result.friendlyMessage, /보안 정책/);
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});
