import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMockReloader } from '@/lib/test-utils/mock-modules';
import type { SegmentedImage, UploadedImageItem } from '@/types/product';

const applyMocks = createMockReloader();

type FetchImpl = (
  url: string,
  init?: unknown,
) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;
type SliceImpl = (
  file: File,
  options: unknown,
) => Promise<SegmentedImage[]>;

const neverCalledFetch: FetchImpl = () => {
  throw new Error('internalApiFetch should not have been called');
};
const neverCalledSlice: SliceImpl = () => {
  throw new Error('sliceLongImage should not have been called');
};

const loadPipelineHelpers = async (opts: {
  apiFetchImpl?: FetchImpl;
  sliceImpl?: SliceImpl;
}) => {
  applyMocks({
    '@/lib/http/api-fetch': {
      internalApiFetch: opts.apiFetchImpl ?? neverCalledFetch,
    },
    '@/lib/image/slicer': {
      sliceLongImage: opts.sliceImpl ?? neverCalledSlice,
    },
  });
  return import(
    `./pipeline-helpers.ts?case=${Math.random()}`
  ) as Promise<typeof import('./pipeline-helpers')>;
};

const jsonResponse = (body: unknown, ok = true) => ({
  ok,
  json: async () => body,
});

const uploadedImage = (name: string): UploadedImageItem => ({
  id: name,
  file: new File(['x'], name),
  previewUrl: `blob:${name}`,
  name,
  size: 1,
});

// --- scrapeUrlIfNeeded -------------------------------------------------

test('scrapeUrlIfNeeded: a blank URL short-circuits without calling the fetch client', async () => {
  const { scrapeUrlIfNeeded } = await loadPipelineHelpers({});
  const result = await scrapeUrlIfNeeded('   ', '');
  assert.deepEqual(result, { text: '' });
});

test('scrapeUrlIfNeeded: already-scraped text short-circuits without re-fetching', async () => {
  const { scrapeUrlIfNeeded } = await loadPipelineHelpers({});
  const result = await scrapeUrlIfNeeded('https://x.com', '이미 있는 텍스트');
  assert.deepEqual(result, { text: '이미 있는 텍스트' });
});

test('scrapeUrlIfNeeded: returns the extracted text on a successful scrape', async () => {
  const { scrapeUrlIfNeeded } = await loadPipelineHelpers({
    apiFetchImpl: async () => jsonResponse({ extractedText: '스크래핑된 본문' }),
  });
  const result = await scrapeUrlIfNeeded('https://x.com', '');
  assert.deepEqual(result, { text: '스크래핑된 본문' });
});

test('scrapeUrlIfNeeded: a non-ok response surfaces the server error/solution, with a Korean default', async () => {
  const { scrapeUrlIfNeeded } = await loadPipelineHelpers({
    apiFetchImpl: async () =>
      jsonResponse(
        { error: '차단됨', solution: '직접 붙여넣으세요', technicalError: '403' },
        false,
      ),
  });
  const result = await scrapeUrlIfNeeded('https://x.com', '');
  assert.equal(result.text, '');
  assert.equal(result.error, '차단됨');
  assert.equal(result.solution, '직접 붙여넣으세요');
  assert.equal(result.technicalError, '403');
});

test('scrapeUrlIfNeeded: a response.json() failure falls back to the default error message', async () => {
  const { scrapeUrlIfNeeded } = await loadPipelineHelpers({
    apiFetchImpl: async () => ({
      ok: true,
      json: async () => {
        throw new Error('bad json');
      },
    }),
  });
  const result = await scrapeUrlIfNeeded('https://x.com', '');
  assert.equal(result.text, '');
  assert.match(result.error ?? '', /보안 정책/);
});

test('scrapeUrlIfNeeded: a network-level throw is caught and reported', async () => {
  const { scrapeUrlIfNeeded } = await loadPipelineHelpers({
    apiFetchImpl: async () => {
      throw new Error('ECONNRESET');
    },
  });
  const result = await scrapeUrlIfNeeded('https://x.com', '');
  assert.equal(result.text, '');
  assert.equal(result.error, 'ECONNRESET');
  assert.equal(result.technicalError, 'ECONNRESET');
});

// --- prepareSegments ------------------------------------------------------

test('prepareSegments: an empty image list returns an empty segment array without slicing', async () => {
  const { prepareSegments } = await loadPipelineHelpers({});
  const result = await prepareSegments([], () => {});
  assert.deepEqual(result, { segments: [] });
});

test('prepareSegments: slices every uploaded image and concatenates the segments', async () => {
  const calls: File[] = [];
  const { prepareSegments } = await loadPipelineHelpers({
    sliceImpl: async (file) => {
      calls.push(file);
      return [
        {
          id: `${file.name}-seg`,
          url: 'blob:x',
          originalName: file.name,
          section: 'detail',
          alt: 'x',
        },
      ];
    },
  });
  const stages: string[] = [];
  const result = await prepareSegments(
    [uploadedImage('a.png'), uploadedImage('b.png')],
    (s) => stages.push(s),
  );
  assert.equal(result.segments?.length, 2);
  assert.equal(calls.length, 2);
  assert.equal(stages.length, 1);
});

test('prepareSegments: a slicing failure is caught and reported as an error, not thrown', async () => {
  const originalConsoleError = console.error;
  console.error = () => {};
  try {
    const { prepareSegments } = await loadPipelineHelpers({
      sliceImpl: async () => {
        throw new Error('캔버스 렌더링 실패');
      },
    });
    const result = await prepareSegments([uploadedImage('a.png')], () => {});
    assert.equal(result.segments, null);
    assert.equal(result.error, '캔버스 렌더링 실패');
  } finally {
    console.error = originalConsoleError;
  }
});

// --- resolveScrapedContent --------------------------------------------------

test('resolveScrapedContent: no URL short-circuits without touching stage callback or fetch', async () => {
  const { resolveScrapedContent } = await loadPipelineHelpers({});
  const stages: string[] = [];
  const result = await resolveScrapedContent(
    false,
    '',
    '',
    (s) => stages.push(s),
  );
  assert.deepEqual(result, { text: '' });
  assert.deepEqual(stages, []);
});

test('resolveScrapedContent: already-scraped content short-circuits without touching stage callback or fetch', async () => {
  const { resolveScrapedContent } = await loadPipelineHelpers({});
  const stages: string[] = [];
  const result = await resolveScrapedContent(
    true,
    'https://x.com',
    '기존 텍스트',
    (s) => stages.push(s),
  );
  assert.deepEqual(result, { text: '기존 텍스트' });
  assert.deepEqual(stages, []);
});

test('resolveScrapedContent: a real scrape reports its stage before delegating to the fetch client', async () => {
  const { resolveScrapedContent } = await loadPipelineHelpers({
    apiFetchImpl: async () => jsonResponse({ extractedText: '본문' }),
  });
  const stages: string[] = [];
  const result = await resolveScrapedContent(
    true,
    'https://x.com',
    '',
    (s) => stages.push(s),
  );
  assert.deepEqual(result, { text: '본문' });
  assert.equal(stages.length, 1);
  assert.match(stages[0], /스크래핑/);
});

test('getImageLimitWarning: warns only past the engine cap (claude 20, ollama 8), never for uncapped engines', async () => {
  const { getImageLimitWarning } = await loadPipelineHelpers({});
  assert.equal(getImageLimitWarning('claude', 20), null);
  assert.match(getImageLimitWarning('claude', 23) ?? '', /20장[\s\S]*23장[\s\S]*3장/);
  assert.match(getImageLimitWarning('ollama', 9) ?? '', /8장/);
  assert.equal(getImageLimitWarning('gemini', 100), null);
  assert.equal(getImageLimitWarning('openai', 100), null);
});
