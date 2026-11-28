import { cookies } from 'next/headers';
import { AUTH_COOKIE_NAME, verifyAuthToken } from './jwt';
import type { AuthTokenPayload } from '@/types/auth';

/**
 * Reads and verifies the current session from a Server Component. Returns
 * `null` when there's no cookie or the token is invalid/expired - callers
 * that must be logged in already went through `proxy.ts`'s redirect, so a
 * `null` here just means auth is disabled (`AUTH_ENABLED=false`).
 */
export const getSession = async (): Promise<AuthTokenPayload | null> => {
  const store = await cookies();
  const token = store.get(AUTH_COOKIE_NAME)?.value;
  return token ? verifyAuthToken(token) : null;
};
