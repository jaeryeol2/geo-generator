<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Agent Guidelines - GEO Generator

See [../AGENTS.md](../AGENTS.md) for full project domain knowledge, core principles, commands, and cross-file architecture.

## Quick Commands
Package manager is **pnpm**. Full command list and architecture: root [`AGENTS.md`](../AGENTS.md).
- `pnpm dev` : Start Next.js development server (port 3010)
- `pnpm build` : Build production bundle
- `pnpm lint` : Run ESLint checks
- `pnpm test` : Run `node:test` suite

## Rules (`.agents/rules/`)
@[GEO & SEO Standards](./rules/geo-seo-standards.md)
@[Product Data Schema](./rules/product-schema.md)
@[Tech Stack & Architecture](./rules/tech-stack.md)
@[Code Quality & Execution](./rules/code-quality.md)
@[MCP Tools](./rules/mcp-tools.md)

Path-scoped rules (loaded when touching matching paths):
- [UI Verification & Color Contrast](./rules/ui-verification.md) (`src/components/**`, `src/app/**/*.tsx`, `src/hooks/**`)
- [Auth & Admin Subsystem](./rules/auth-admin.md) (`src/lib/auth/**`, `src/lib/db/**`, `src/lib/email/**`, `src/app/api/admin/**`, `src/app/api/auth/**`, `src/app/(no-layout)/**`, `src/app/(with-layout)/admin/**`, `src/proxy.ts`, `prisma/**`)

## Skills (`.agents/skills/`)
- [`graft`](./skills/graft/SKILL.md): Codebase graph index (`graft ask`, `graft grep`, `graft skeleton`, `graft callers`, `graft map`).
- [`image-chunking`](./skills/image-chunking/SKILL.md): Long canvas overlap slicing (2000-3000px chunk + 200-300px buffer) & edge detection.
- [`vlm-extraction`](./skills/vlm-extraction/SKILL.md): Multi-AI VLM extraction of product specs, highlights, FAQs & content-type classification (`contentType`).
- [`backoffice-export`](./skills/backoffice-export/SKILL.md): 100% inline-style HTML & Schema.org JSON-LD generation for Naver/Coupang/Cafe24.
- [`browser-verification`](./skills/browser-verification/SKILL.md): Chrome DevTools MCP E2E test & autonomous fix-verification loop.
- [`design-system`](./skills/design-system/SKILL.md): Apple-inspired design tokens (colors, typography, spacing, radii, components, responsive rules) for UI work.
