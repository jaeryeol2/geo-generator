import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FakeStorage } from '@/lib/test-utils/fake-storage';
import type { GeoBlockSchemaEntry } from '@/types/product';
import {
  domainSchemaKey,
  getDomainBlockSchema,
  getUrlDomain,
  mergeDomainBlockSchema,
} from './domain-block-schema-store';

(globalThis as { localStorage: Storage }).localStorage = new FakeStorage();

const resetStorage = () => {
  (globalThis as { localStorage: Storage }).localStorage = new FakeStorage();
};

const block = (
  overrides: Partial<GeoBlockSchemaEntry> = {},
): GeoBlockSchemaEntry => ({
  id: 'block-1',
  type: 'table',
  title: '스펙',
  recommendedPlacement: 'bottom_spec',
  placementReason: 'x',
  ...overrides,
});

// --- getUrlDomain ------------------------------------------------------------

test('getUrlDomain strips a leading www. and returns the bare hostname', () => {
  assert.equal(getUrlDomain('https://www.example.co.kr/product/1'), 'example.co.kr');
  assert.equal(getUrlDomain('https://shop.example.com'), 'shop.example.com');
});

test('getUrlDomain trims whitespace and returns null for an invalid URL', () => {
  assert.equal(getUrlDomain('  https://example.com  '), 'example.com');
  assert.equal(getUrlDomain('not a url'), null);
});

// --- getDomainBlockSchema -----------------------------------------------------

test('getDomainBlockSchema returns null when nothing is cached for the domain', () => {
  resetStorage();
  assert.equal(getDomainBlockSchema('example.com'), null);
});

test('getDomainBlockSchema returns null for corrupted JSON or a non-array value, without throwing', () => {
  resetStorage();
  globalThis.localStorage.setItem(domainSchemaKey('example.com'), '{not valid json');
  assert.equal(getDomainBlockSchema('example.com'), null);

  globalThis.localStorage.setItem(
    domainSchemaKey('example.com'),
    JSON.stringify({ not: 'an array' }),
  );
  assert.equal(getDomainBlockSchema('example.com'), null);
});

test('getDomainBlockSchema returns the cached array when valid', () => {
  resetStorage();
  globalThis.localStorage.setItem(
    domainSchemaKey('example.com'),
    JSON.stringify([block()]),
  );
  assert.deepEqual(getDomainBlockSchema('example.com'), [block()]);
});

// --- mergeDomainBlockSchema (add-only merge) ----------------------------------

test('mergeDomainBlockSchema stores the first product\'s blocks as the domain template', () => {
  resetStorage();
  mergeDomainBlockSchema('example.com', [block({ id: 'a' }), block({ id: 'b' })]);
  const cached = getDomainBlockSchema('example.com');
  assert.deepEqual(
    cached?.map((b) => b.id),
    ['a', 'b'],
  );
});

test('mergeDomainBlockSchema keeps an already-cached entry exactly as-is, ignoring a same-id block with different fields', () => {
  resetStorage();
  mergeDomainBlockSchema('example.com', [block({ id: 'a', title: '원본 제목' })]);
  mergeDomainBlockSchema('example.com', [block({ id: 'a', title: '다른 제목(무시됨)' })]);
  const cached = getDomainBlockSchema('example.com');
  assert.equal(cached?.length, 1);
  assert.equal(cached?.[0].title, '원본 제목');
});

test('mergeDomainBlockSchema appends a genuinely new block id without touching existing entries', () => {
  resetStorage();
  mergeDomainBlockSchema('example.com', [block({ id: 'a' })]);
  mergeDomainBlockSchema('example.com', [block({ id: 'a' }), block({ id: 'b' })]);
  const cached = getDomainBlockSchema('example.com');
  assert.deepEqual(
    cached?.map((b) => b.id),
    ['a', 'b'],
  );
});

test('mergeDomainBlockSchema keeps different domains in separate caches', () => {
  resetStorage();
  mergeDomainBlockSchema('a.com', [block({ id: 'a' })]);
  mergeDomainBlockSchema('b.com', [block({ id: 'b' })]);
  assert.deepEqual(
    getDomainBlockSchema('a.com')?.map((b) => b.id),
    ['a'],
  );
  assert.deepEqual(
    getDomainBlockSchema('b.com')?.map((b) => b.id),
    ['b'],
  );
});
