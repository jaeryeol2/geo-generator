# Tech Stack & Architectural Guidelines

## Core Stack
- Client persistence via `localStorage` / `IndexedDB` (Zero external database dependency for the GEO pipeline). RSC/client boundary rules: `code-quality.md` §5.

## Pluggable Multi-AI Architecture (Provider Strategy Pattern)
- Unified `VLMProvider` interface (`lib/ai/providers.ts`); per-provider model via `GEMINI_MODEL`/`OPENAI_MODEL`/`ANTHROPIC_MODEL`/`OLLAMA_MODEL` (defaults in each route).
- **Fail-Fast Single Model Execution**: No multi-model fallback loops. On provider error, fail immediately and surface clear diagnostic modal for user to switch engines.
- Dynamic UI switcher with local API Key configuration.

## Generator Mode Architecture (신규프로젝트 / 운영용)
- Two top-level modes (`GeneratorMode`: `'diagnose' | 'optimize'`) sit at the same UI depth as the per-engine tabs (`ModeTabBar` next to `EngineTabBar`), not nested inside them.
- Each mode renders its own `GeneratorModePanel`, which owns an independent `useGeoPipeline(config, mode)` instance (own images/URL/notes/results). Both panels stay mounted simultaneously; switching modes only toggles visibility via React 19's `<Activity mode="visible"|"hidden">` in `GeoGeneratorClient.tsx`, so in-progress input in the inactive mode is never lost.
- `mode` is threaded all the way to the backend (`MultiSourceInputData.mode` → `lib/ai/providers.ts` → each `app/api/extract/*/route.ts` → `buildCompositePrompt`) and is the single source of truth for whether AS-IS diagnosis (`geoAudit`) is allowed: `diagnose` mode diagnoses whenever a URL is present; `optimize` mode must never populate `geoAudit`, regardless of what's provided.
- `<Activity>` hides content via `display:none` while keeping it mounted, and runs effect cleanup on hide exactly like an unmount would - never attach an unmount-style "cleanup on teardown" effect to state that must survive a mode switch (see Code Quality rules).

## Per-Engine Direct URL Fetch Capability
- Claude (`web_fetch` server tool) and Gemini (`urlContext` server tool) can visit a target URL themselves in a single API call, no client round-trip - used as a supplement/cross-check to scraping (see `lib/ai/route-helpers.ts`'s `supportsDirectUrlFetch` branch), never as a bare "paste the URL into the prompt" trick (that's hallucination, not the real tool).
- OpenAI and Ollama have no equivalent tool; a scraping failure for those engines must still abort with the existing diagnostic modal rather than let the model guess at a page from its URL alone.
- Known Gemini gotcha (confirmed via live testing, undocumented): combining `generationConfig.responseMimeType: 'application/json'` with the `urlContext` tool makes the API hang indefinitely. When the URL tool is enabled, drop `responseMimeType` and rely on the prompt's own "respond only with JSON" instruction plus `parseJsonResponse()`'s brace-matching fallback.

## Client-Side Session Persistence
- `lib/storage/session-store.ts` is the single module for both halves of session restore: `sessionStorage` for per-mode text/result state (versioned payload, `SESSION_PAYLOAD_VERSION` - bump it whenever the persisted shape changes; old versions are discarded rather than migrated) and IndexedDB for the actual uploaded image `File` blobs (never store images in sessionStorage - size limits, and blob: URLs die on reload anyway).
- IndexedDB persists across a full browser close; sessionStorage does not. `hooks/useSessionRestoreGate.ts` reconciles this with a sessionStorage liveness flag that detects a genuinely new browser session and wipes stale IndexedDB image blobs before either mode panel mounts - this gate must stay centralized (not duplicated per mode) to avoid a wipe racing a concurrent restore.
- A per-mode session is only restored across a refresh once it has produced at least one real result (`session.resultsByEngine` has a non-null entry for some engine) - see the restore effect in `hooks/useGeoPipeline.ts`. A draft with no result yet (images uploaded, URL scraped, notes typed, but "생성하기" never completed) is discarded on refresh instead of restored: its image blobs are deleted and its session entry is overwritten with empty state, landing the user back on the initial empty screen rather than resuming an in-progress draft that was never going to survive the refresh's aborted in-flight request anyway.
- Any state read from `sessionStorage`/IndexedDB must be hydrated in a post-mount `useEffect`, never in a `useState` lazy initializer or during render - this codebase has hit the resulting hydration-mismatch bug more than once (see `hooks/useVlmConfig.ts`/`useProviderStatus.ts` for the synchronous-storage version of this fix via `useSyncExternalStore`; IndexedDB can't use that pattern since it has no synchronous read).
