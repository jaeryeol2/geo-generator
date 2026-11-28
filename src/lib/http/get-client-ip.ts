import type { NextRequest } from 'next/server';

/**
 * Best-effort client IP from reverse-proxy headers. Spoofable unless a
 * trusted proxy in front of the app strips/overwrites these before they
 * reach Next.js - fine for audit logging (lastLoginIp), not for access
 * control decisions.
 */
export const getClientIp = (req: NextRequest): string | null => {
  const forwardedFor = req.headers.get('x-forwarded-for');
  if (forwardedFor) {
    return forwardedFor.split(',')[0].trim();
  }
  return req.headers.get('x-real-ip');
};
