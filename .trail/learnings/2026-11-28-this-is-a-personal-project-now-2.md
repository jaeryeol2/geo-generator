---
title: This is a personal project now - no former-employer name or branding anywhere
author: "이재렬"
date: 2026-11-28
branch: chore/remove-company-branding
cost: { minutes: 1, tokens: 1114 }
id: l-4ce67c73
scope: repo
status: active
replaces: l-62090df6
src: agent
touches:
  - prisma/seed.ts
  - src/lib/email/resend.ts
  - docs/improve/public-repo-env.md
  - docs/improve/lightsail-deploy-guide.md
---

## Decided
The project is no longer tied to the former employer. No company name, domain, logo naming or company-specific pilot notes go into code, UI, seed data or docs. The repo is public: .env stays out of git even when dotenvx-encrypted, and history was restarted from a single commit to drop old company references and the encrypted .env versions.

## Watch out
- The seed admin emails are placeholders (example.com). Replace them with real addresses before deploying. The seed only upserts, so existing databases still hold the old company-domain accounts until someone deletes them by hand.
- The default Resend sender is Resend's test sender, which only delivers to the Resend account owner. Set a personal verified domain through the env var for real mail.
- The deploy server no longer gets .env from git; copy it with scp. The first pull/reset after this change deletes the server's .env.

In the code: prisma/seed.ts BOOTSTRAP_ADMINS, src/lib/email/resend.ts DEFAULT_FROM / RESEND_FROM_EMAIL, .env.example, docs/improve/public-repo-env.md, docs/improve/lightsail-deploy-guide.md section 7.
