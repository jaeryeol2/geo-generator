import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SignJWT } from 'jose';
import { createMockReloader } from '@/lib/test-utils/mock-modules';
import type { AuthTokenPayload } from '@/types/auth';

const applyMocks = createMockReloader();

const basePayload: AuthTokenPayload = {
  sub: 'user-1',
  email: 'user@example.com',
  role: 'USER',
  mustChangePassword: false,
  tokenVersion: 3,
};

const withMockedPrisma = async (tokenVersion: number | null) => {
  applyMocks({
    '@/lib/db/prisma': {
      prisma: {
        user: {
          findUnique: async () =>
            tokenVersion === null ? null : { tokenVersion },
        },
      },
    },
  });
  // Cache-bust so each test gets a fresh module instance bound to its own mock.
  return import(`./jwt.ts?case=${tokenVersion}-${Math.random()}`) as Promise<
    typeof import('./jwt')
  >;
};

test('verifyAuthToken accepts a valid token matching the DB tokenVersion', async () => {
  const { signAuthToken, verifyAuthToken } = await withMockedPrisma(3);
  const token = await signAuthToken(basePayload);
  const result = await verifyAuthToken(token);
  assert.equal(result?.sub, 'user-1');
  assert.equal(result?.tokenVersion, 3);
});

test('verifyAuthToken rejects a token whose tokenVersion was bumped (force logout)', async () => {
  const { signAuthToken, verifyAuthToken } = await withMockedPrisma(4);
  const token = await signAuthToken(basePayload);
  assert.equal(await verifyAuthToken(token), null);
});

test('verifyAuthToken rejects a token for a deleted user', async () => {
  const { signAuthToken, verifyAuthToken } = await withMockedPrisma(null);
  const token = await signAuthToken(basePayload);
  assert.equal(await verifyAuthToken(token), null);
});

test('verifyAuthToken rejects a tampered/invalid signature', async () => {
  const { signAuthToken, verifyAuthToken } = await withMockedPrisma(3);
  const token = await signAuthToken(basePayload);
  assert.equal(await verifyAuthToken(`${token}tampered`), null);
});

test('verifyAuthToken rejects an expired token', async () => {
  const { verifyAuthToken } = await withMockedPrisma(3);
  const expiredToken = await new SignJWT(basePayload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) - 10)
    .sign(new TextEncoder().encode(process.env.AUTH_JWT_SECRET));
  assert.equal(await verifyAuthToken(expiredToken), null);
});

test('verifyAuthToken rejects a payload with an invalid role', async () => {
  const { verifyAuthToken } = await withMockedPrisma(3);
  const badToken = await new SignJWT({ ...basePayload, role: 'HACKER' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(new TextEncoder().encode(process.env.AUTH_JWT_SECRET));
  assert.equal(await verifyAuthToken(badToken), null);
});
