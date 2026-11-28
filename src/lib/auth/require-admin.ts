import { AUTH_COOKIE_NAME, verifyAuthToken } from '@/lib/auth/jwt';
import type { AuthTokenPayload } from '@/types/auth';
import { NextRequest } from 'next/server';

/**
 * Verifies the request's session cookie for any role. Rejects a session still
 * on a forced password change, matching proxy.ts's page-level gate.
 */
export const requireUserSession = async (
  req: NextRequest,
): Promise<AuthTokenPayload | null> => {
  const token = req.cookies.get(AUTH_COOKIE_NAME)?.value;
  const session = token ? await verifyAuthToken(token) : null;
  return session && !session.mustChangePassword ? session : null;
};

/** Verifies the request's session cookie and that it belongs to an ADMIN or SUPER_ADMIN. */
export const requireAdminSession = async (
  req: NextRequest,
): Promise<AuthTokenPayload | null> => {
  const token = req.cookies.get(AUTH_COOKIE_NAME)?.value;
  const session = token ? await verifyAuthToken(token) : null;
  return session?.role === 'ADMIN' || session?.role === 'SUPER_ADMIN'
    ? session
    : null;
};
