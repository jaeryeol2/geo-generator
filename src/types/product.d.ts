export interface ProductSpecItem {
  key: string;
  value: string;
  category?: string;
}

export interface ProductHighlight {
  title: string;
  description: string;
  badge?: string;
}

export interface ProductFAQ {
  question: string;
  answer: string;
}

export type GeoBlockType = 'table' | 'grid';
export type GeoPlacement =
  | 'top'
  | 'between_hero_and_features'
  | 'after_features'
  | 'bottom_spec';
export type ImageSectionType =
  | 'hero'
  | 'feature'
  | 'detail'
  | 'spec'
  | 'notice';

export interface GeoStructuredBlock {
  id: string;
  type: GeoBlockType; // Structured specification table or feature grid
  title: string; // User-facing display title
  geoStandardTitle?: string; // AI-recommended formal GEO citation title (injected into aria-label & metadata)
  items: Array<{ key: string; value: string }>;
  recommendedPlacement: GeoPlacement;
  placementReason: string; // Explaining why this placement maximizes SEO crawlability and conversion
}

// Skeleton of a GeoStructuredBlock with `items` stripped - a same-domain
// product's previously generated block shape (see domain-block-schema-store.ts),
// replayed back into the extraction prompt so every product diagnosed for
// the same shopping-mall site reuses the same block template and only its
// per-product `items` differ.
export type GeoBlockSchemaEntry = Pick<
  GeoStructuredBlock,
  'id' | 'type' | 'title' | 'geoStandardTitle' | 'recommendedPlacement' | 'placementReason'
>;

export interface UploadedImageItem {
  id: string;
  file: File;
  previewUrl: string; // Object URL for direct preview
  name: string;
  size: number;
}

export interface SegmentedImage {
  id: string;
  url: string; // Blob URL or CDN URL
  originalName: string;
  section: ImageSectionType;
  alt: string;
  width?: number;
  height?: number;
  base64?: string;
}

export interface GeoScoreBreakdown {
  technicalSpecScore: number; // 1. 공식 기술 데이터시트 정형성 (Max 25)
  verifiedBenchmarkScore: number; // 2. 공인 시험 & 정량 수치 검증도 (Max 25)
  intentQnaScore: number; // 3. 검색 의도별 Q&A 해결력 (Max 20)
  comparativeScore: number; // 4. 비교 분석 & 타사 대비 차별점 (Max 15)
  machineReadabilityScore: number; // 5. Schema.org 기계가독성 (Max 15)
}

export type GeoGrade = 'S' | 'A' | 'B' | 'C' | 'D';

export interface GeoScore {
  totalScore: number;
  grade: GeoGrade;
  breakdown: GeoScoreBreakdown;
  suggestions: string[];
}

export interface GeoAiAudit {
  asIsDiagnosis: string;
  asIsIssues: string[];
  toBeBreakdown?: GeoScoreBreakdown;
  aiExpectedQuote: string;
}

export interface GeoAiSimulationScenario {
  intent: string; // e.g. "맞춤 추천", "성분/스펙 검증", "트러블슈팅/호환성"
  userQuery: string; // Real human-like natural language question
  productRecommendation: string; // "조건에 부합하는 제품으로 [상품명]을 추천합니다."
  keyGroundingFacts: Array<{ label: string; value: string }>; // 3-4 concrete facts AI extracted from specs/tests
  aiSummaryAnswer: string; // Cohesive concluding synthesis
  sourceBlockTitle?: string; // Explicitly which generated TO-BE block was cited (e.g. "제품 상세 기술 규격 & 데이터시트", "핵심 Q&A")
}

export interface SourceBreakdown {
  imageProduct?: string;
  urlProduct?: string;
  manualProduct?: string;
}

export type GeoSchemaType = 'AggregateRating' | 'HowTo';

export interface GeoSchemaRecommendation {
  schemaType: GeoSchemaType; // Additional schema.org type beyond the default Product/FAQPage graph
  reason: string; // Why this type increases AI/Google citation probability for this product
  groundingFacts: Record<string, string>; // Real values found in the input (e.g. { ratingValue: "4.8", reviewCount: "231" }) - must stay empty if no real evidence exists
}

export type ExternalContentChannel = 'community' | 'blog' | 'sns';

/**
 * AI-drafted worked EXAMPLE of off-page content for third-party channels
 * (community forums, blogs, SNS) using the same Tier-1 zero-knowledge
 * situational language as `geoSearchTags`/`marketingHooks` - the on-page copy
 * alone cannot make AI discover the product for Tier-1 queries, since those
 * users never search the brand/model name (see docs/geo-guide.md's Tier 1
 * off-page dependency section). This is a reference example demonstrating the
 * format/structure that raises citation odds, for the seller to rewrite in
 * their own genuine words and experience - never literal ready-made copy to
 * paste and publish verbatim as if it were an authentic customer's own post.
 * Only emitted when grounded in real extracted facts, same invariant as
 * `GeoSchemaRecommendation`.
 */
export interface ExternalSeedingContent {
  channel: ExternalContentChannel;
  title: string; // Short hook/headline in Tier-1 situational language
  body: string; // Example copy demonstrating the format/style for that channel - a reference to adapt, not literal text to publish as-is
  groundingFacts: Record<string, string>; // Real extracted facts backing the copy - must stay empty if no real evidence exists
}

export type ContentType = 'product' | 'article';

export interface ExtractedProductData {
  id: string;
  title: string;
  brand: string;
  category: string;
  /** 'product' (default) generates Schema.org Product+Offer JSON-LD;
   * 'article' generates Article JSON-LD instead (no brand/offers/gtin/mpn/sku/
   * category, since those are commerce-only fields) - for non-commerce input
   * like blog posts, event pages, or company-intro pages. Defaults to
   * 'product' whenever the AI's classification is missing/invalid, since
   * that's this tool's primary use case. See lib/geo/jsonld.ts. */
  contentType?: ContentType;
  gtin?: string; // GTIN/barcode - only set when explicitly present in input, never invented (distinguishes this exact listing from other sellers of the same product)
  mpn?: string; // Manufacturer part/model number - only set when explicitly present in input
  sku?: string; // Seller/listing SKU code - only set when explicitly present in input
  summary: string;
  isInputConsistent?: boolean; // False if multiple input sources describe conflicting products
  inconsistencyReason?: string; // Clear explanation of why the input sources conflict
  sourceBreakdown?: SourceBreakdown; // Extracted product names/categories per input source
  hasStructuredData: boolean; // True if image contains real SEO/GEO specifications, False if pure visual/mood image
  emptyReasonMessage?: string; // Diagnostic message when hasStructuredData is false
  geoSearchTags: string[]; // High-intent SEO/GEO hashtags extracted from image copy (e.g. ['#속보습', '#화잘먹', '#사계절데일리'])
  marketingHooks: string[]; // Key marketing copy phrases visible in the image
  blocks: GeoStructuredBlock[]; // Tailored SEO/GEO structured blocks with placement recommendations
  price?: {
    original?: number;
    discounted?: number;
    currency: string;
  };
  highlights: ProductHighlight[];
  specifications: ProductSpecItem[];
  faqs: ProductFAQ[];
  notices: string[];
  originalImages: string[];
  segmentedImages: SegmentedImage[];
  jsonLd: Record<string, unknown>;
  geoScore?: GeoScore;
  geoAudit?: GeoAiAudit;
  simulatedScenarios?: GeoAiSimulationScenario[];
  geoSchemaRecommendations?: GeoSchemaRecommendation[];
  externalSeedingContent?: ExternalSeedingContent[];
}

/**
 * The 3 fields the second ("creative") extraction pass owns - see
 * `runCreativePass`/`buildCreativePassPrompt`/`parseCreativePassResponse` in
 * lib/ai/route-helpers.ts. Named alias instead of repeating this union
 * inline (was duplicated across route-helpers.ts and all 4 app/api/extract/
 * *.ts route handlers - SonarQube typescript:S4323).
 */
export type CreativePassFields = Pick<
  ExtractedProductData,
  'simulatedScenarios' | 'marketingHooks' | 'externalSeedingContent'
>;

export type VLMProviderId = 'gemini' | 'openai' | 'claude' | 'ollama';

export type GeneratorMode = 'diagnose' | 'optimize';

export interface VLMProviderConfig {
  providerId: VLMProviderId;
}

export interface MultiSourceInputData {
  segments: SegmentedImage[];
  targetUrl?: string;
  scrapedUrlContent?: string;
  manualProductInfo?: string;
  /** Raw HTML pasted from an already-published detail page - reference-only
   * input for block placement guidance (see `buildCompositePrompt`'s Source D
   * in lib/ai/route-helpers.ts). Never used as a product-fact source and
   * never physically merged/rendered - a prior attempt at physical DOM merge
   * (`mergedPublishingHtml`/`PublishingDomMergeViewer`) was removed because
   * pasted third-party DOM has no matching CSS of its own, so the merged
   * preview always rendered with a broken layout. */
  publishingDom?: string;
  mode?: GeneratorMode;
  /** Cached block schema from a prior diagnose-mode extraction on the same
   * domain (see domain-block-schema-store.ts) - only ever set in 'diagnose'
   * mode. Tells the AI to reuse the exact same block ids/titles/placements
   * across every product on this site and only append a new block when this
   * product has a genuinely new fact category. */
  domainBlockSchema?: GeoBlockSchemaEntry[];
}
