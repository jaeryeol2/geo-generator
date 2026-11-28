import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FakeStorage } from '@/lib/test-utils/fake-storage';
import type { ExtractedProductData } from '@/types/product';
import {
  isSessionLive,
  markSessionLive,
  readModeSession,
  sessionKey,
  writeModeSession,
  type PersistedModeSession,
} from './session-store';

(globalThis as { sessionStorage: Storage }).sessionStorage = new FakeStorage();

const resetStorage = () => {
  (globalThis as { sessionStorage: Storage }).sessionStorage = new FakeStorage();
};

const emptyResultsByEngine = {
  gemini: null,
  openai: null,
  claude: null,
  ollama: null,
};

const basePayload: Omit<PersistedModeSession, 'version'> = {
  targetUrl: 'https://example.com',
  scrapedUrlContent: '',
  urlScrapeError: null,
  manualProductInfo: '',
  publishingDom: '',
  resultsByEngine: emptyResultsByEngine,
  imageMeta: [],
  regenCounts: { gemini: 0, openai: 0, claude: 0, ollama: 0 },
  regenSignatures: { gemini: '', openai: '', claude: '', ollama: '' },
};

// --- read/write round-trip ---------------------------------------------------

test('readModeSession returns null when nothing has been written yet', () => {
  resetStorage();
  assert.equal(readModeSession('diagnose'), null);
});

test('writeModeSession then readModeSession round-trips the payload with a version stamp', () => {
  resetStorage();
  writeModeSession('diagnose', basePayload);
  const session = readModeSession('diagnose');
  assert.equal(session?.targetUrl, 'https://example.com');
  assert.equal(typeof session?.version, 'number');
});

test('writeModeSession strips originalImages/segmentedImages from any real result before persisting', () => {
  resetStorage();
  const result: ExtractedProductData = {
    id: 'p1',
    title: 't',
    brand: '',
    category: 'c',
    summary: '',
    hasStructuredData: false,
    geoSearchTags: [],
    marketingHooks: [],
    blocks: [],
    highlights: [],
    specifications: [],
    faqs: [],
    notices: [],
    originalImages: ['blob:should-be-stripped'],
    segmentedImages: [
      { id: 's1', url: 'blob:x', originalName: 'a.jpg', section: 'hero', alt: 'x' },
    ],
    jsonLd: {},
  };
  writeModeSession('diagnose', {
    ...basePayload,
    resultsByEngine: { ...emptyResultsByEngine, gemini: result },
  });
  const session = readModeSession('diagnose');
  assert.deepEqual(session?.resultsByEngine.gemini?.originalImages, []);
  assert.deepEqual(session?.resultsByEngine.gemini?.segmentedImages, []);
});

test('diagnose and optimize modes are stored under separate keys, independently', () => {
  resetStorage();
  writeModeSession('diagnose', { ...basePayload, targetUrl: '진단 모드 URL' });
  writeModeSession('optimize', { ...basePayload, targetUrl: '최적화 모드 URL' });
  assert.equal(readModeSession('diagnose')?.targetUrl, '진단 모드 URL');
  assert.equal(readModeSession('optimize')?.targetUrl, '최적화 모드 URL');
});

// --- version mismatch / corruption discard ------------------------------------

test('readModeSession discards and removes a session with an old/mismatched version', () => {
  resetStorage();
  globalThis.sessionStorage.setItem(
    sessionKey('diagnose'),
    JSON.stringify({ ...basePayload, version: 999 }),
  );
  assert.equal(readModeSession('diagnose'), null);
  assert.equal(globalThis.sessionStorage.getItem(sessionKey('diagnose')), null);
});

test('readModeSession discards and removes corrupted (non-JSON) session data', () => {
  resetStorage();
  globalThis.sessionStorage.setItem(sessionKey('diagnose'), '{not valid json');
  assert.equal(readModeSession('diagnose'), null);
  assert.equal(globalThis.sessionStorage.getItem(sessionKey('diagnose')), null);
});

test('writeModeSession silently swallows a storage write failure instead of throwing', () => {
  resetStorage();
  globalThis.sessionStorage.setItem = () => {
    throw new Error('QuotaExceededError');
  };
  assert.doesNotThrow(() => writeModeSession('diagnose', basePayload));
});

// --- session-live flag ---------------------------------------------------------

test('isSessionLive reflects whether the live flag is set, and markSessionLive sets it', () => {
  resetStorage();
  assert.equal(isSessionLive(), false);
  markSessionLive();
  assert.equal(isSessionLive(), true);
});

test('isSessionLive fails safe (true) if storage access itself throws', () => {
  resetStorage();
  globalThis.sessionStorage.getItem = () => {
    throw new Error('storage unavailable');
  };
  assert.equal(isSessionLive(), true);
});
