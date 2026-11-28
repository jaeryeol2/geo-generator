# Claude Code Guidelines - GEO Generator

See [@AGENTS.md](../AGENTS.md) for full project domain knowledge, core principles, and mission.

## Quick Commands
Package manager is pnpm. Full command list and architecture: root `CLAUDE.md`.
- `pnpm dev` : Start Next.js development server (port 3010)
- `pnpm build` : Build production bundle
- `pnpm lint` : Run ESLint checks
- `pnpm test` : Run `node:test` suite

## Rules
@rules/geo-seo-standards.md
@rules/product-schema.md
@rules/tech-stack.md
@rules/code-quality.md
@rules/mcp-tools.md

`rules/auth-admin.md` is path-scoped (`paths:` frontmatter) - auto-loaded only when touching auth/admin files, so it is intentionally not `@`-imported here.

## Skills (`.claude/skills/`)
Auto-discovered native Claude Code skills:
- `image-chunking`: Long canvas overlap slicing (2000-3000px chunk + 200-300px buffer) & edge detection.
- `vlm-extraction`: Multi-AI VLM extraction of product specs, highlights, FAQs & content-type classification (`contentType`).
- `backoffice-export`: 100% inline-style HTML & Schema.org JSON-LD generation for Naver/Coupang/Cafe24.
- `browser-verification`: Chrome DevTools MCP E2E test & autonomous fix-verification loop.
- `design-system`: Apple-inspired design tokens (colors, typography, spacing, radii, components, responsive rules) for UI work.

