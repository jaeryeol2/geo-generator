# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Domain rules (GEO/SEO standards, schema contract, tech stack, code quality, auth) live in `.claude/rules/*.md` and are imported via `.claude/CLAUDE.md`. Project mission and Next.js 16 warning: see `AGENTS.md`. This file covers commands and cross-file architecture only.

## Commands
Package manager is **pnpm** (not npm). Node 24. Env is injected by `dotenvx run --` (`.env` is encrypted-capable; scripts already wrap it).

- `pnpm dev` : runs `db:generate` + `db:deploy` + `db:seed` first, then Next dev server on **port 3010** (chrome-devtools MCP owns 3001 - keep the two ports different)
- `pnpm build` / `pnpm start` (`start` also runs `db:deploy` + `db:seed`)
- `pnpm lint` : ESLint (`.claude/helpers/*.cjs` excluded)
- `pnpm test` : all `src/**/*.test.ts` via `node:test` + `tsx` (no Jest/Vitest)
- Single test file: `pnpm exec dotenvx run -- tsx --test --experimental-test-module-mocks src/lib/geo/scorer.test.ts`
- `pnpm db:migrate` (new Prisma migration, dev), `pnpm db:generate`
- Type check: `pnpm exec tsc --noEmit` (no script)

Tests are colocated `<name>.test.ts`. Module mocking uses `mock.module()` with `createMockReloader()` from `src/lib/test-utils/mock-modules.ts` plus cache-busting dynamic imports - see `docs/improve/test-infrastructure.md` before writing a mocked test. Only `src/lib` pure logic is tested; canvas/Next-runtime code (`lib/image/slicer.ts`, `lib/auth/session.ts`) is not.

## Architecture
Path alias `@/*` → `src/*`. Shared types are in `src/types/*.d.ts` (`product.d.ts` is the `ExtractedProductData` source of truth; rules docs that say `types/product.d.ts` mean this).

### Two unrelated subsystems
1. **GEO pipeline** (the product) - no server DB; state in browser `sessionStorage`/IndexedDB.
2. **Auth/admin** - Prisma 7 + SQLite (`better-sqlite3` adapter), JWT cookie, `src/proxy.ts` gating (Next 16's renamed `middleware`). Details in `.claude/rules/auth-admin.md`. `proxy.ts` excludes `/api/**`, so every API route does its own auth check.

### GEO pipeline flow (spans many files)
`GeoGeneratorClient` renders one `GeneratorModePanel` per mode (`diagnose` / `optimize`), both mounted under React 19 `<Activity>`; each owns its own `useGeoPipeline(config, mode)` instance (`src/hooks/useGeoPipeline.ts`). `handleGenerate` runs:
1. Scrape URL (`/api/scrape` → `lib/scraper/url-scraper.ts`, guarded by `ssrf-guard.ts`; failure → `lib/ai/diagnose.ts` asks the AI for a friendly message) - helpers in `lib/generator/pipeline-helpers.ts`.
2. Slice uploaded long images client-side on canvas (`lib/image/slicer.ts`).
3. `getVLMProvider(id).extract()` (`lib/ai/providers.ts`) POSTs to `/api/extract/{gemini|openai|claude|ollama}`; `/api/extract/route.ts` is a thin proxy to those.
4. Each provider route is a thin adapter over the huge shared `lib/ai/route-helpers.ts` (system prompts, `parseExtractRequestBody`, `buildCompositePrompt`, `parseJsonResponse` validation/whitelisting, timeouts, error handling). Extraction is **two passes**: fact pass (`FACT_EXTRACTION_TEMPERATURE` 0.2) then a creative pass (`runCreativePass`, temp 0.9) for simulated scenarios/off-page seeding copy.
5. Client `ExternalVLMProvider` **always recomputes** `jsonLd` (`lib/geo/jsonld.ts`) and `geoScore` (`lib/geo/scorer.ts`) from the AI result - never trust server-provided values for those. `/api/reevaluate` re-scores after user edits.
6. Output: `lib/geo/generator.ts` builds 100% inline-style backoffice HTML (HTML-escapes all text); JSON-LD is shown separately as reference only.

Invariants that bite: `mode === 'optimize'` must never yield `geoAudit` (gate is `resolveShouldDiagnose`); input-source mismatch discards AI-derived fields; `contentType: 'article'` JSON-LD must omit commerce fields; `gtin/mpn/sku` only when literally in input.

### Provider quirks
- Gemini: do not combine `responseMimeType: 'application/json'` with the `urlContext` tool (hangs); retry once on 429/503.
- Claude (`web_fetch`) and Gemini (`urlContext`) can fetch the target URL themselves; OpenAI/Ollama cannot, so scrape failure must abort for them.
- API keys: UI-entered browser key takes priority over `.env`. Fail fast on provider error - no multi-model fallback.
- Routes set `maxDuration` (310s extract, 120s scrape); `AI_REQUEST_TIMEOUT_MS` is 300s and `internalApiFetch` client timeout 310s - keep that ordering if changing any.

### Client persistence
`lib/storage/session-store.ts` owns both sessionStorage (versioned - bump `SESSION_PAYLOAD_VERSION` on shape change) and IndexedDB image blobs. Hydrate only in post-mount `useEffect`, never in render/lazy `useState`. A mode session is restored only if it has at least one result.

## Conventions worth knowing
- Docs are Korean. Improvement-type changes require a `docs/improve/<topic>.md` write-up (see `code-quality.md` §10).
- HTTP goes through `app-fetch` (`internalApiFetch`/`aiProviderFetch`); only `lib/email/resend.ts` uses bare `fetch`.
- Deployment: Lightsail Seoul + Docker Compose (app + Caddy TLS); server steps in `docs/improve/lightsail-deploy-guide.md`, SQLite volume rationale in `docs/improve/docker-ec2-deployment.md`.

## Multi-task / parallel work
Follow the `parallel-branches` skill (parent branch → task branch + worktree per subagent → merge → main). Parallel only when tasks touch disjoint files; otherwise one parent branch, sequential. Never push `main` without asking.
- Each worktree needs `pnpm install`; only one worktree can run `pnpm dev` (port 3010).
- Run chrome-devtools E2E verification once, on the parent branch after merging - not per worktree.
- graft rewrites `.claude/helpers/*.cjs` and `.mcp.json` per machine/worktree; never commit those diffs.
