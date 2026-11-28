import type { Role } from '@prisma/client';
import type { JWTPayload } from 'jose';

/** Signed session JWT's payload shape - issued by `signAuthToken`, verified by `verifyAuthToken`. */
export interface AuthTokenPayload extends JWTPayload {
  sub: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
  tokenVersion: number;
}

/** Client-facing subset of the session, for passing down to UI components. */
export interface SessionSummary {
  email: string;
  role: Role;
}
