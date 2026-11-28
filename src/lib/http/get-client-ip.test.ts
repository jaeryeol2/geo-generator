import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { NextRequest } from 'next/server';
import { getClientIp } from './get-client-ip';

const fakeRequest = (headers: Record<string, string>): NextRequest =>
  ({
    headers: {
      get: (name: string) => headers[name.toLowerCase()] ?? null,
    },
  }) as unknown as NextRequest;

test('prefers x-forwarded-for, taking only the first hop', () => {
  const req = fakeRequest({
    'x-forwarded-for': '203.0.113.5, 10.0.0.1, 10.0.0.2',
    'x-real-ip': '198.51.100.9',
  });
  assert.equal(getClientIp(req), '203.0.113.5');
});

test('trims whitespace around the first x-forwarded-for hop', () => {
  const req = fakeRequest({ 'x-forwarded-for': '  203.0.113.5  , 10.0.0.1' });
  assert.equal(getClientIp(req), '203.0.113.5');
});

test('falls back to x-real-ip when x-forwarded-for is absent', () => {
  const req = fakeRequest({ 'x-real-ip': '198.51.100.9' });
  assert.equal(getClientIp(req), '198.51.100.9');
});

test('returns null when neither header is present', () => {
  const req = fakeRequest({});
  assert.equal(getClientIp(req), null);
});
