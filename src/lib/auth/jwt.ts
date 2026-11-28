import type { Role } from '@prisma/client';
import { SignJWT, jwtVerify } from 'jose';
import { prisma } from '@/lib/db/prisma';
import type { AuthTokenPayload } from '@/types/auth';

/**
 * Cookie the session token is stored under. Set by the login route, read
 * here and in `proxy.ts` to gate access to non-public routes.
 */
export const AUTH_COOKIE_NAME = 'session_token';

const JWT_ALG = 'HS256';
const VALID_ROLES = new Set<Role>(['SUPER_ADMIN', 'ADMIN', 'USER']);

const getSecretKey = (): Uint8Array => {
  const secret = process.env.AUTH_JWT_SECRET;
  if (!secret) {
    throw new Error('AUTH_JWT_SECRET is not set');
  }
  return new TextEncoder().encode(secret);
};

export const signAuthToken = (
  payload: AuthTokenPayload,
  expiresIn = '7d',
): Promise<string> => {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: JWT_ALG })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(getSecretKey());
};

export const verifyAuthToken = async (
  token: string,
): Promise<AuthTokenPayload | null> => {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (typeof payload.sub !== 'string') return null;
    if (typeof payload.email !== 'string') return null;
    if (typeof payload.mustChangePassword !== 'boolean') return null;
    if (typeof payload.tokenVersion !== 'number') return null;
    if (!VALID_ROLES.has(payload.role as Role)) return null;

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { tokenVersion: true },
    });
    if (user?.tokenVersion !== payload.tokenVersion) return null;

    return payload as AuthTokenPayload;
  } catch {
    return null;
  }
};
