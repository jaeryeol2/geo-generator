import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { assertSafePublicUrl, SsrfBlockedError } from './ssrf-guard';

const assertBlocked = async (url: string) => {
  await assert.rejects(() => assertSafePublicUrl(url), SsrfBlockedError);
};

test('rejects malformed URLs', async () => {
  await assertBlocked('not a url');
});

test('rejects non-http(s) protocols', async () => {
  await assertBlocked('ftp://example.com/file');
  await assertBlocked('file:///etc/passwd');
});

test('rejects localhost', async () => {
  await assertBlocked('http://localhost/');
});

test('rejects private/reserved IPv4 literals', async () => {
  await assertBlocked('http://127.0.0.1/');
  await assertBlocked('http://10.0.0.5/');
  await assertBlocked('http://192.168.1.1/');
  await assertBlocked('http://172.16.0.5/');
  await assertBlocked('http://169.254.169.254/'); // cloud metadata
  await assertBlocked('http://100.64.0.1/'); // carrier-grade NAT
  await assertBlocked('http://0.0.0.0/');
  await assertBlocked('http://224.0.0.1/'); // multicast
});

test('rejects private/reserved IPv6 literals', async () => {
  await assertBlocked('http://[::1]/');
  await assertBlocked('http://[fe80::1]/'); // link-local
  await assertBlocked('http://[fc00::1]/'); // unique local
  await assertBlocked('http://[::ffff:127.0.0.1]/'); // IPv4-mapped loopback
});

test('rejects an IPv4-mapped IPv6 private address after WHATWG URL hex-normalizes it', async () => {
  // WHATWG URL parsing rewrites "::ffff:10.0.0.1" to the hex form
  // "::ffff:a00:1" before this function ever sees it - this must still block.
  await assertBlocked('http://[::ffff:10.0.0.1]/');
});

test('accepts public IPv4/IPv6 literals via the IP fast path, without a DNS lookup', async () => {
  // Stub dns/promises.lookup to blow up if called, so this actually proves
  // IP literals take the no-lookup fast path instead of merely happening to
  // resolve through it (this caught a real bug: URL.hostname keeps IPv6
  // literals bracketed, e.g. "[::1]", which made isIPv6() miss them and fall
  // through to lookup() until the bracket-stripping fix in ssrf-guard.ts).
  const activeMock = mock.module('node:dns/promises', {
    namedExports: {
      lookup: () => {
        throw new Error('dns lookup should not be called for IP literals');
      },
    },
  });
  try {
    const { assertSafePublicUrl: assertSafePublicUrlFresh } = (await import(
      `./ssrf-guard.ts?case=${Math.random()}`
    )) as typeof import('./ssrf-guard');

    const parsed = await assertSafePublicUrlFresh('http://8.8.8.8/');
    assert.equal(parsed.hostname, '8.8.8.8');

    const parsedV6 = await assertSafePublicUrlFresh(
      'http://[2001:4860:4860::8888]/',
    );
    assert.equal(parsedV6.hostname, '[2001:4860:4860::8888]');
  } finally {
    activeMock.restore();
  }
});
