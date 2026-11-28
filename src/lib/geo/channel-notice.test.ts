import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getChannelNotice } from './channel-notice';

test('getChannelNotice: matches host and subdomains, ignores look-alikes and junk', () => {
  assert.match(
    getChannelNotice('https://smartstore.naver.com/shop/products/1') ?? '',
    /Google/,
  );
  assert.match(getChannelNotice('https://www.coupang.com/vp/products/1') ?? '', /막아/);
  assert.match(getChannelNotice('https://www.musinsa.com/products/1') ?? '', /허용/);
  assert.equal(getChannelNotice('https://notcoupang.com/x'), null);
  assert.equal(getChannelNotice('https://my-own-store.co.kr/p/1'), null);
  assert.equal(getChannelNotice(''), null);
});
