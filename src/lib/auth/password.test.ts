import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  generateTempPassword,
  hashPassword,
  verifyPassword,
} from './password';

test('generateTempPassword returns a 16-char base64url string', () => {
  const pw = generateTempPassword();
  assert.equal(pw.length, 16);
  assert.match(pw, /^[A-Za-z0-9_-]+$/);
});

test('hashPassword output verifies with the same password', async () => {
  const hash = await hashPassword('correct horse battery staple');
  assert.equal(hash.split(':').length, 2);
  assert.equal(
    await verifyPassword('correct horse battery staple', hash),
    true,
  );
});

test('verifyPassword rejects a wrong password', async () => {
  const hash = await hashPassword('correct horse battery staple');
  assert.equal(await verifyPassword('wrong password', hash), false);
});

test('two hashes of the same password use different salts but both verify', async () => {
  const hashA = await hashPassword('same password');
  const hashB = await hashPassword('same password');
  assert.notEqual(hashA, hashB);
  assert.equal(await verifyPassword('same password', hashA), true);
  assert.equal(await verifyPassword('same password', hashB), true);
});

test('verifyPassword rejects a malformed stored hash', async () => {
  assert.equal(await verifyPassword('anything', 'not-a-valid-hash'), false);
  assert.equal(await verifyPassword('anything', ''), false);
});
