---
paths:
  - "src/lib/auth/**"
  - "src/lib/db/**"
  - "src/lib/email/**"
  - "src/app/api/admin/**"
  - "src/app/api/auth/**"
  - "src/app/(no-layout)/**"
  - "src/app/(with-layout)/admin/**"
  - "src/proxy.ts"
  - "prisma/**"
---

# Auth & Admin Subsystem

A server-side account/session layer sits alongside the GEO extraction pipeline described in the other rules files. It gates the entire app behind login and lets `ADMIN`/`SUPER_ADMIN` accounts manage `USER` accounts. This is a separate concern from GEO/SEO generation - none of `geo-seo-standards.md`, `product-schema.md`, or `tech-stack.md`'s pipeline rules apply here, and this file's rules don't apply back to the pipeline.

## 1. Data Model (Prisma + SQLite)
- `prisma/schema.prisma` defines a single `User` model (`id`, `email`, `passwordHash`, `role`, `mustChangePassword`, `accessExpiresAt`, `tokenVersion`, `lastLoginIp`, timestamps) and a `Role` enum (`SUPER_ADMIN | ADMIN | USER`).
- This is a real embedded SQLite database (`@prisma/client` + `@prisma/adapter-better-sqlite3`), file-backed via `src/lib/db/prisma.ts`'s Prisma client singleton. `tech-stack.md`'s "Zero external database dependency" rule is about the GEO pipeline's own state (`localStorage`/IndexedDB, no external DB service) - it does not describe this subsystem, which has its own server-side persistence and does not conflict with that rule's actual intent (no external DB *service* to operate).
- Bootstrap `SUPER_ADMIN` accounts are seeded by `prisma/seed.ts` (run via `npm run db:seed`, part of both `dev` and `start` scripts) - fixed emails in source, but each account's password comes from its own env var (never hardcoded). The env password only applies on first creation; the upsert's `update` deliberately leaves `passwordHash` alone so an in-app password change survives restarts.
- `docker-compose`/Dockerfile persist the SQLite file through a mounted volume so accounts and sessions survive container recreation (see `docs/improve/docker-ec2-deployment.md`).

## 2. Session & JWT
- `src/lib/auth/jwt.ts` issues/verifies signed JWTs (`jose`, HS256, secret from `AUTH_JWT_SECRET`) stored in the `session_token` cookie (`AUTH_COOKIE_NAME`), set `httpOnly`/`sameSite: lax`/`secure` in production, 7-day expiry by default.
- The JWT payload (`AuthTokenPayload`: `sub`, `email`, `role`, `mustChangePassword`, `tokenVersion`) is the single source of truth for a request's identity - never re-derive role/permissions from anywhere else.
- `verifyAuthToken` re-checks the token's `tokenVersion` against the DB's current value on every verification (not just at login) - a mismatch (bumped by an admin's force-logout, or a password change) invalidates the token immediately without waiting for its natural expiry. Any code that needs "is this session still valid" must go through `verifyAuthToken`/`getSession`/`requireAdminSession`, never decode the JWT directly.
- `src/lib/auth/session.ts`'s `getSession()` reads the session from a Server Component (cookie-based, returns `null` if absent/invalid). `src/lib/auth/require-admin.ts`'s `requireAdminSession()` is the API-route equivalent, additionally gating on `role === 'ADMIN' || role === 'SUPER_ADMIN'` - every `app/api/admin/**` route handler must call it first and return 403 on `null`, matching the existing routes' pattern.

## 3. Route Gating (`src/proxy.ts`)
- Next.js 16 renamed `middleware.ts` to `proxy.ts` (exporting `proxy` instead of `middleware`) - see the "This is NOT the Next.js you know" warning at the top of `AGENTS.md`; do not reintroduce a `middleware.ts`.
- `proxy.ts` is the single place that gates page routes: unauthenticated requests redirect to `/login` (`PUBLIC_PATHS` allowlist), a session with `mustChangePassword: true` is forced to `/change-password`, and `role === 'USER'` is redirected away from every path except `/` (catch-all - a future admin-only page needs no allowlist edit here, it's covered automatically).
- `proxy.ts`'s `matcher` excludes `/api/**` - API routes are not gated by proxy and must do their own auth check rather than relying on the page-level redirect: `requireAdminSession` (403) for admin routes, `requireUserSession` (401, any role, rejects `mustChangePassword`) for every pipeline route (`extract/**`, `scrape`, `scrape/image`, `reevaluate`, `providers/status`) - these spend the server's paid LLM keys and Chromium, so a new pipeline route must call it too.

## 4. Admin Operations
- `app/api/admin/users/route.ts` (list/create) and `app/api/admin/users/[id]/route.ts` (update/delete) are the only account-management endpoints; all require `requireAdminSession`.
- Creating a user always sets `mustChangePassword: true` with an auto-generated temp password, emailed via `src/lib/email/resend.ts` (falls back to returning the temp password in the response only when delivery failed/unconfigured - never expose it once the email went out).
- Admins can set/clear `accessExpiresAt` (hard account cutoff, checked only at login) and force-logout a user by bumping `tokenVersion`.
- `SUPER_ADMIN` accounts can never be deleted or created through this API (`VALID_CREATE_ROLES` excludes `SUPER_ADMIN`; delete checks `target.role === 'SUPER_ADMIN'` and refuses), and an admin can never delete their own account (`id === session.sub` check).
