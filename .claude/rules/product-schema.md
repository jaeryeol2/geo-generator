# Product Data Schema & Contract

Standard schema for extracted product data across all modules, VLMs, and generators. Source of truth is `src/types/product.d.ts` - read it for field definitions; this doc only holds the invariants the type system cannot express.

## Related Types
- `GeneratorMode` (`'diagnose' | 'optimize'`) - the active top-level tab (신규프로젝트/운영용). Not a field on `ExtractedProductData` itself; it's threaded through `MultiSourceInputData.mode` to the backend and controls whether `geoAudit` may be populated (see `tech-stack.md`'s Generator Mode Architecture section).

## Schema Invariants
- `hasStructuredData` must be false if image is purely visual/mood cut without specifications.
- `isInputConsistent` must be false, with `inconsistencyReason` explaining the conflict, whenever multiple input sources (image/URL/manual notes) describe different products - never silently merge mismatched products.
- `blocks` array specifies AI recommended section placements for structured HTML rendering.
- `geoAudit` must stay unset (`undefined`) outside `diagnose` mode, regardless of what sources are provided - `optimize` mode must never populate it.
- `geoSchemaRecommendations[].schemaType` must be one of the whitelisted `GeoSchemaType` values; any other type is discarded during parsing. A recommendation without concrete `groundingFacts` (e.g. no real rating/review count) must not be emitted, and the JSON-LD builder silently drops any recommendation whose required facts are missing.
- `externalSeedingContent[].channel` must be one of the whitelisted `ExternalContentChannel` values; any other value is discarded during parsing. An entry without a non-empty `body` or without concrete `groundingFacts` must not be emitted - an empty array is the correct output when the input has no real facts to ground off-page copy in.
- `gtin`/`mpn`/`sku` must stay unset (empty string) unless explicitly present as text in the input (a barcode, a "모델명"/"제조번호"/"상품코드" field, etc.) - never derived or guessed from the product name/category. Their purpose is letting AI/Schema.org tell this exact listing apart from other sellers of the same product on other marketplaces; a fabricated value would misidentify the product rather than help.
- `contentType` must be one of the whitelisted `ContentType` values (`'product' | 'article'`); any other value defaults to `'product'` during parsing. The JSON-LD builder (`lib/geo/jsonld.ts`) must never attach commerce-only fields (`brand`/`offers`/`gtin`/`mpn`/`sku`/`category`) to an `'article'`-classified item, since asserting a fake price/availability/brand for non-commerce content (a blog post, event page, company-intro page) is misleading structured data, not just a cosmetic mismatch.
- There is no per-product `themeConfig`/color-palette field. Every generated detail page (live preview and backoffice export) uses one fixed site theme (`SITE_THEME_PALETTE` in `lib/geo/generator.ts`, sourced from `.claude/skills/design-system/SKILL.md`'s tokens) - a prior per-image AI/canvas-extracted theme was removed (inconsistent output quality, and real prompt/output token cost for no longer-wanted value; see `docs/improve/site-theme-only.md`).
