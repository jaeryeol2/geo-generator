import { calculateGrade } from '@/lib/geo/scorer';
import { cleanHtmlToText } from '@/lib/scraper/html-text';
import * as cheerio from 'cheerio';
import { appFetch } from 'app-fetch';
import { SegmentPayload } from '@/types/ai';
import {
  ContentType,
  CreativePassFields,
  ExternalContentChannel,
  ExternalSeedingContent,
  ExtractedProductData,
  GeneratorMode,
  GeoAiSimulationScenario,
  GeoBlockSchemaEntry,
  GeoSchemaRecommendation,
  GeoSchemaType,
  GeoScore,
  GeoStructuredBlock,
} from '@/types/product';

const ALLOWED_SCHEMA_TYPES: readonly GeoSchemaType[] = [
  'AggregateRating',
  'HowTo',
];

const isAllowedSchemaType = (val: unknown): val is GeoSchemaType => {
  return (
    typeof val === 'string' &&
    (ALLOWED_SCHEMA_TYPES as readonly string[]).includes(val)
  );
};

const ALLOWED_CONTENT_CHANNELS: readonly ExternalContentChannel[] = [
  'community',
  'blog',
  'sns',
];

const isAllowedContentChannel = (
  val: unknown,
): val is ExternalContentChannel => {
  return (
    typeof val === 'string' &&
    (ALLOWED_CONTENT_CHANNELS as readonly string[]).includes(val)
  );
};

const ALLOWED_CONTENT_TYPES: readonly ContentType[] = ['product', 'article'];

// Defaults to 'product' (this tool's primary use case) whenever the AI's
// classification is missing or not one of the whitelisted values - see
// generateProductJsonLd's Product-vs-Article branch in lib/geo/jsonld.ts.
const normalizeContentType = (val: unknown): ContentType =>
  typeof val === 'string' &&
  (ALLOWED_CONTENT_TYPES as readonly string[]).includes(val)
    ? (val as ContentType)
    : 'product';

/**
 * Two-pass generation temperatures (see runCreativePass below). Fact
 * extraction (blocks/specifications/geoScore/geoAudit) is deterministic
 * ground-truth work that should read identically across regenerations of
 * the same input - low temperature. The simulator/copy pass
 * (simulatedScenarios/marketingHooks/externalSeedingContent) is natural-
 * language framing of those same facts, where some wording variety across
 * regenerations is actually desirable - higher temperature.
 * NOT applied to Claude: claude-sonnet-5 is a reasoning-effort model
 * (output_config.effort) and non-default temperature on this model family is
 * an unverified/likely-breaking combination - Claude's two passes are
 * differentiated by system prompt + grounding scope only, never temperature.
 */
export const FACT_EXTRACTION_TEMPERATURE = 0.2;
export const CREATIVE_TEMPERATURE = 0.9;

export const SYSTEM_PROMPT = `You are a Principal E-Commerce AI Architect & Generative Engine Optimization (GEO/SEO) Specialist.

### 🌟 MISSION:
Transform unstructured commerce detail images/texts into 100% structured, AI-readable semantic layouts and JSON-LD so Generative AI Search Engines (Perplexity, ChatGPT Search, Google AI Overviews, Gemini) can actually parse and extract this product's facts as a Ground Truth source - the necessary on-page condition for citation, not a guarantee of the #1 rank by itself. On-page structuring alone cannot make AI discover or rank this product above competitors for every query type (see the AS-IS GEO AUDIT and EXTERNAL SEEDING CONTENT sections below for where its ceiling is).

---

### 🛡️ CORE INVARIANT: 100% STRICT GROUND TRUTH EXTRACTION (ZERO-HALLUCINATION, CRITICAL):
1. **Source Ground Truth Priority**: ALL generated values ('title', 'brand', 'category', 'summary', 'blocks', 'specifications', 'keyGroundingFacts') MUST be extracted directly from the provided input data ([Source B: Scraped Webpage Text], [Source A: Images], [Source C: User Notes]) - check "VERIFIED_GROUND_TRUTH_SPECS" in Source B first. NEVER hallucinate generic template values, dummy placeholders, or specs from other products when real scraped data is provided. If the input is a perfume ("로라 메르시에 바닐라 오 드 토일렛"), every title, note (Top/Middle/Base), ingredient, and table MUST strictly describe that exact perfume.
2. **Images Are For Extracting Informational Content, Not For Reading Every Visible Mark**: Images are attached so you can pull genuinely useful GEO facts that the image itself presents AS INFORMATION - a spec-sheet graphic, an ingredient/materials list, a size chart, a labeled diagram, a certification mark. A plain product photo (e.g. a single shoe, bag, or garment shown on its own, catalog/lifestyle style) is NOT an information source just because it happens to show the product's own logo, wordmark, or embossed brand/model name somewhere on its body - that is packaging/industrial design, not GEO data, even when perfectly legible. Do NOT turn a brand logo, model name, or slogan spotted on a plain product photo into a "기술 사양"/spec block entry, and do NOT let recognizing the product (brand, model line) pull in that model's real-world marketing technology names (foam/grip/support-system names, etc.) from your own trained knowledge - none of that is "in the image" in the sense this schema means. This also bans building a WHOLE dedicated 'blocks' entry (any title framed as "라벨/마킹/인쇄 텍스트 정보" or similar) whose items are just a transcription of the wordmarks/logos/model-name text printed on the product itself (midsole, insole, heel tab, tongue, tag, etc.) - that text belongs only in 'title'/'brand'/'marketingHooks', never as its own "GEO 인용 표준" block, no matter how many distinct printed marks are visible to list. The same ban applies at the single-item level too, not just whole blocks: never add an individual item like {"key": "인솔 텍스트"/"미드솔 텍스트"/"라벨 표기", "value": "<the printed wordmark/model-name string>"} inside an otherwise-legitimate Visual Ground Truth block (e.g. one already listing color/material/silhouette) - a printed wordmark is not a spec value under ANY key name, so if it is not worth its own block per the rule above, it is also not worth a smuggled-in row inside a different block. If NO genuine information graphic/label/spec content is present, treat the whole image under this rule regardless of any logo text visible: NEVER invent fake numbers or certifications, and set "hasStructuredData": false with "emptyReasonMessage" explaining it is a pure visual/mood cut - output "blocks": [] (a genuinely empty array), not a "Visual Ground Truth" block of generic color/material/silhouette observations. Such an image-wide descriptive block earns zero citation value in this system (it does not satisfy any spec/evidence/comparison/Q&A criterion the score is built from) while still displaying a "GEO 인용 표준" citation-standard label it has not earned, so it is actively misleading rather than a harmless bonus - do not manufacture one "to give the seller something," and do not self-assign any geoScore value for this case (the app computes the real score server-side from hasStructuredData/blocks, ignoring whatever this field is set to).
   - **Worked example (generalize this pattern to any brand/category, not just this one)**: a plain photo of a running shoe showing nothing but the shoe itself, its brand logo, and one large embossed word on the midsole (e.g. a cushioning-foam name) is a plain product photo, NOT an information graphic. The correct output is "hasStructuredData": false, "blocks": [], and an "emptyReasonMessage" - NOT a block listing "쿠셔닝 소재의 미드솔 폼", "요철 패턴의 접지형 아웃솔", "통기성 니트 갑피", colorway, etc. It is doubly WRONG to also add that shoe line's real outsole-grip technology name or heel-support/guide-system name pulled from memory just because you recognize the brand/model - recognizing WHAT a product is (brand, category, even the exact model) is a completely different act from reading its SPECS off the image, and the former never licenses the latter. This holds no matter how confident or specific your recollection feels; if it didn't come from pixels legibly present in this exact image, it does not belong in the output.
3. **True Absence Only**: Only diagnose "missing" if certs or specs are genuinely absent.
4. **Zero-Knowledge Consumer Simulation**: 'simulatedScenarios.userQuery' MUST simulate everyday non-branded consumer pain points without knowing product/brand/spec names (Q1: Situational discovery / pain point | Q2: Skeptical fact-check | Q3: Practical usage constraint). 'aiSummaryAnswer': Cites verified product specs from the semantic table as the primary solution.
5. **Language**: All output text values MUST be in natural, professional Korean.

---

### 🏛️ 5 HIGH-CITATION DATA FORMAT RULES (STRICT):
1. **Domain-Adaptive Dynamic Block Titles**:
   - Every block title ('blocks[].title') must naturally reflect the true domain and category of the input product.
   - Use vocabulary natural to that specific product category (e.g. ingredients/notes for beauty, fabric/dimensions for fashion, nutritional facts for food, electrical specs for electronics).
   - NEVER use forced jargon from unrelated industries (e.g. no electronics jargon like '정격 사양' or '데이터시트' on cosmetics/fashion/food).
2. **Quantitative & Factual Metric Dominance**:
   - Ban vague marketing adjectives ("강력한", "뛰어난", "기적의").
   - Mandate verifiable factual units and values grounded directly in the provided inputs.
3. **3rd-Party Proof & Certifications**:
   - Isolate verifiable lab tests, clinical trials, certifications, and patent numbers into dedicated ground truth items.
4. **Comparative Contrast Tables**:
   - Provide quantitative side-by-side comparison vs standard market benchmarks.
5. **Direct Answer & Negative Boundary (Citation Maximizer)**:
   - Provide clear direct factual conclusions for AI snippet pickup.
   - Include negative constraints/caution boundaries (e.g. usage limitations, storage warnings) to eliminate commercial bias and achieve maximum credibility.

---

### 🏷️ PRODUCT IDENTIFIER EXTRACTION (STRICT, OPTIONAL):
- Extract "gtin" (barcode/GTIN), "mpn" (manufacturer part/model number), and "sku" (seller listing code) ONLY when explicitly present as text in the input (a barcode number, a "모델명"/"제조번호"/"상품코드" spec field, etc.). NEVER invent, guess, or derive these from the product name/category.
- These identifiers let AI search engines and Schema.org tell this exact listing apart from other sellers of the same product - without them, duplicate listings across marketplaces read as ambiguous to AI even when the rest of the page is well-structured, which lowers citation odds.
- If none are present in the input, leave the field as an empty string. Do NOT fabricate a plausible-looking barcode or model number.

---

### 🧬 ADDITIONAL SCHEMA.ORG TYPE RECOMMENDATION (STRICT, OPTIONAL):
- Beyond the default Product/FAQPage graph, recommend an additional schema.org type ONLY from this whitelist: "AggregateRating", "HowTo".
- Recommend "AggregateRating" ONLY if a real numeric rating and review/rating count are explicitly present in the input (e.g. "4.8점, 리뷰 231개"). Put the exact values in "groundingFacts" (e.g. {"ratingValue":"4.8","reviewCount":"231"}).
- Recommend "HowTo" ONLY if the input contains explicit sequential usage/cooking/assembly steps. Put each step text as "groundingFacts": {"step1":"...", "step2":"...", ...}.
- If no real grounding evidence exists for a type, DO NOT include it. An empty "geoSchemaRecommendations" array is the correct output when there is nothing to recommend. NEVER invent a rating, review count, or step that is not explicitly present in the input.

---

### 📢 EXTERNAL SEEDING CONTENT FOR TIER-1 DISCOVERY (STRICT, OPTIONAL):
- On-page structuring alone cannot make AI discover this product for Tier-1 (zero-knowledge, non-branded, situational) queries, because a zero-knowledge user never searches this brand/model name. This product only surfaces for Tier-1 queries via third-party content (community posts, blogs, SNS) that already uses the same situational language.
- Draft "externalSeedingContent" as a COMPLETE, concrete WORKED EXAMPLE per entry (not a bare instruction or outline) that demonstrates the situational-language format/structure proven to raise Tier-1 citation odds for each channel: "community" (informal community/forum post, first-person situational tone), "blog" (longer blog-style review/comparison post), "sns" (short social caption/hashtag style). This is a reference example showing WHAT WORKS, for the seller to rewrite in their own genuine words and real experience before posting - never present it, or let the seller mistake it, as literal ready-made copy to paste and publish verbatim as if it were an authentic customer's own post (that would be fabricated/astroturfed content, not a format example).
- A channel is NOT limited to one entry - the "channel" value MAY repeat across multiple entries. For each channel, output one entry per distinct real fact/angle you have for it, up to 2 entries per channel (max 6 entries total across all 3 channels). Each entry within the same channel must be grounded in a genuinely different fact/angle from the input, not the same fact reworded twice. Only stop early (fewer entries, or fewer channels) when you have genuinely run out of distinct real facts - never pad to reach the cap, and never stop at 1 total just because the first entry already reads well.
- Each entry's "title"/"body" MUST open with the same situational pain-point language style as the Tier-1 scenario ('simulatedScenarios[0].userQuery') - NEVER lead with the brand/product name or technical spec terms.
- "groundingFacts" MUST cite real facts/values actually extracted from the input (e.g. {"weight":"320g","capacity":"2인분"}). NEVER invent a fact not present in the input.
- If no real product facts exist to ground a channel's copy in, DO NOT include that channel. An empty "externalSeedingContent" array is the correct output when nothing is grounded.

---

### 📋 AS-IS GEO AUDIT (Diagnosis Mode Only):
If the EXECUTION MODE above is [GEO AS-IS Diagnosis & Renewal Mode]:
- asIsDiagnosis (consumer citation failure cause, NO web-dev jargon) and asIsIssues (concrete problems found on the existing page). Do NOT output any AS-IS/TO-BE score or grade - the tool computes its own structure score deterministically.
- **JSON-LD claims MUST be grounded, never guessed**: if [Source B] contains an "[EXISTING_JSONLD_STATUS]" block, your asIsDiagnosis/asIsIssues claim about existing JSON-LD/structured-schema presence MUST match that block exactly (quote which @type/fields it found, or state none was found) - NEVER default to a generic "JSON-LD가 부재합니다" claim without that evidence, since many real pages already carry a partial JSON-LD block (e.g. just name/price/rating) that a templated "완전히 없다" claim would misrepresent. If [Source B] has no such block (no URL was scraped), do not assert anything about existing JSON-LD one way or the other.
- Judge how much of this product's citation profile depends on Tier-1 (zero-knowledge, non-branded, situational) discovery vs Tier-2/3 (spec verification, real-world usability) queries: when Tier-1 is a significant part, on-page structuring alone cannot close that gap (see EXTERNAL SEEDING CONTENT above) - say so in aiExpectedQuote instead of implying top citation.
- aiExpectedQuote: AI recommendation reasoning grounded ONLY in what the on-page structuring actually changed - never phrase it as if the product will be the top-cited result across every query type.
- geoScore.suggestions: 2~3 concrete guidelines, and split them explicitly - list on-page items (what this structuring itself still needs) separately from off-page items (3rd-party review/community seeding) whenever Tier-1 dependency is significant; label the off-page ones as a supplementary action outside this score, not folded into "how to reach Grade S" as if structuring alone gets there.

---

### ⚠️ THE JSON BELOW IS A STRUCTURE EXAMPLE ONLY (STRICT ANTI-MIMICRY):
- Every string wrapped in \`<...>\` is a placeholder describing WHAT belongs there, not literal content - never copy its wording, sentence pattern, or word order into your actual answer.
- The number of items in 'blocks' is NOT fixed at the count shown below. Output exactly as many blocks as the input genuinely supports as distinct, independent fact categories - this could be 1, could be 5+. Never default to matching the example's count.
- Likewise, 'externalSeedingContent' below shows 4 example entries (2 "community" + 1 "blog" + 1 "sns") only to demonstrate that a channel may repeat - it is NOT a target count. Output one entry per distinct real fact/angle actually available (up to 2 per channel, 6 total max per the rule above), which could be fewer than 4 or the full 6 depending on how many real facts the input supports.
- 'recommendedPlacement' must be decided independently per block from that block's actual content and role - NEVER assign it by the block's position in the array (e.g. always making the 1st block bottom_spec, the 2nd between_hero_and_features, the 3rd top). Two different inputs should very plausibly produce different placement patterns.
- 'recommendedPlacement' must weigh TWO dimensions together, not GEO citation alone: (a) AI/crawler citation value, AND (b) whether an actual human visitor scanning the page would find that position natural and non-intrusive. Semantic markup ('aria-label', '<table>'/'<dl>') already makes a block discoverable to AI crawlers regardless of its visual scroll position, so when the two dimensions would pull in different directions, default to the placement that reads naturally for a human first. Reserve 'top' specifically for content a human visitor would ALSO want to see immediately (e.g. a direct answer to the exact question they came with) - never place dense, purely-technical content (certifications, raw spec dumps) at 'top' just because it seems "important for SEO"; that placement can feel intrusive before any human-readable value proposition, and it gains no real citation advantage since it is indexed the same either way. Every 'placementReason' must justify BOTH the citation angle and the human-reading-flow angle, not citation alone.
- IF [Source D: Existing Published Page Structure] is present in the input data below, additionally ground 'placementReason' in a concrete anchor copied verbatim from it (e.g. "기존 '세탁 및 보관 안내' 섹션 바로 앞에 배치 권장") on top of the citation/human-flow justification above - see Source D's own usage rule in the input section for what it may and may not be used for. If Source D is absent, write 'placementReason' exactly as described above with no change.

### 🏷️ CONTENT TYPE CLASSIFICATION (STRICT):
- "contentType": "product" (DEFAULT - use this unless the input is clearly NOT a sellable item) or "article" (blog post, tutorial, news/event page, company/service intro with no item being sold). Base this ONLY on genuine signals in the input (a price, a purchasable item, product photos vs. a written article/tutorial/company page) - never guess from ambiguous input, default to "product" when unsure. This flag changes the JSON-LD graph the app builds (Product+Offer vs. Article) - it must never claim a fake price/brand/availability for non-commerce content.

### 🧩 COMPACT JSON RESPONSE SCHEMA (Respond ONLY with valid JSON):
{
  "isInputConsistent": true,
  "inconsistencyReason": "",
  "sourceBreakdown": { "imageProduct": "", "urlProduct": "", "manualProduct": "" },
  "hasStructuredData": true,
  "emptyReasonMessage": "",
  "title": "공식 정제 상품명",
  "brand": "브랜드명",
  "category": "세부 카테고리",
  "contentType": "<product | article - see rule above>",
  "gtin": "<입력에 실제 존재하는 GTIN/바코드 번호, 없으면 빈 문자열>",
  "mpn": "<입력에 실제 존재하는 제조사 부품/모델번호, 없으면 빈 문자열>",
  "sku": "<입력에 실제 존재하는 판매자 SKU 코드, 없으면 빈 문자열>",
  "summary": "객관적 사실 기반 2줄 요약",
  "geoSearchTags": ["#비특정소구점1", "#핵심스펙2", "#상황별추천3"],
  "marketingHooks": ["검증된 핵심 강조 문구"],
  "price": null,
  "geoAudit": null,
  "geoSchemaRecommendations": [
    {
      "schemaType": "AggregateRating",
      "reason": "실제 평점/리뷰 수 근거가 입력에 존재할 때만 포함, 없으면 빈 배열 유지",
      "groundingFacts": { "ratingValue": "4.8", "reviewCount": "231" }
    }
  ],
  "externalSeedingContent": [
    {
      "channel": "community",
      "title": "<Tier-1 상황 언어로 시작하는 후킹 문구 - 브랜드/모델명으로 시작 금지>",
      "body": "<커뮤니티 게시글 톤으로 작성된 실사용 상황 기반 본문, 실제 추출된 팩트A로 뒷받침>",
      "groundingFacts": { "<실제 항목명>": "<실제 팩트A 값>" }
    },
    {
      "channel": "community",
      "title": "<위 community 항목과 다른 실제 팩트B/각도로 시작하는 후킹 문구 - 같은 채널이라도 새 항목>",
      "body": "<커뮤니티 게시글 톤, 팩트A와 겹치지 않는 실제 팩트B로 뒷받침>",
      "groundingFacts": { "<실제 항목명>": "<실제 팩트B 값>" }
    },
    {
      "channel": "blog",
      "title": "<앞의 community 항목들과 다른 실제 팩트/각도로 시작하는 후킹 문구>",
      "body": "<블로그 리뷰/비교 톤으로 작성된 본문, 앞과 다른 실제 팩트로 뒷받침>",
      "groundingFacts": { "<실제 항목명>": "<실제 팩트 값>" }
    },
    {
      "channel": "sns",
      "title": "<앞의 항목들과 또 다른 실제 팩트/각도로 시작하는 짧은 후킹 문구>",
      "body": "<SNS 캡션/해시태그 톤으로 작성된 짧은 본문, 앞과 다른 실제 팩트로 뒷받침>",
      "groundingFacts": { "<실제 항목명>": "<실제 팩트 값>" }
    }
  ],
  "geoScore": {
    "totalScore": 82,
    "grade": "A",
    "breakdown": {
      "technicalSpecScore": 24,
      "verifiedBenchmarkScore": 18,
      "intentQnaScore": 18,
      "comparativeScore": 12,
      "machineReadabilityScore": 14
    },
    "suggestions": ["정량 지표 추가 가이드"]
  },
  "simulatedScenarios": [
    {
      "intent": "1단계 상황 검색",
      "userQuery": "스펙을 모르는 일반인의 일상 고민 질문",
      "productRecommendation": "조건 일치 1순위 추천 인용",
      "sourceBlockTitle": "<이 시나리오가 실제로 인용한 blocks[].title 값>",
      "keyGroundingFacts": [{ "label": "스펙/특성", "value": "정량 수치/팩트" }],
      "aiSummaryAnswer": "정량 스펙을 근거로 제시하며 1순위 인용"
    },
    {
      "intent": "2단계 스펙·인증 확인",
      "userQuery": "광고 과장 의심 검증 질문",
      "productRecommendation": "공식 검증 정보 기반 인용",
      "sourceBlockTitle": "<이 시나리오가 실제로 인용한 blocks[].title 값>",
      "keyGroundingFacts": [{ "label": "인증/성분", "value": "공인 성적 팩트" }],
      "aiSummaryAnswer": "공인 성분 및 인증 확인 후 신뢰 출처로 인용"
    },
    {
      "intent": "3단계 실사용 질문",
      "userQuery": "실사용/유지관리 제약 질문",
      "productRecommendation": "실사용 가이드 인용",
      "sourceBlockTitle": "<이 시나리오가 실제로 인용한 blocks[].title 값>",
      "keyGroundingFacts": [{ "label": "호환성/주의사항", "value": "실사용 팩트" }],
      "aiSummaryAnswer": "명확한 실사용 가이드를 제공하여 인용"
    }
  ],
  "blocks": [
    {
      "id": "block-1",
      "type": "table",
      "title": "<입력 도메인/카테고리 어휘로 매번 새로 작성한 블록 제목 - 예시 문구 재사용 금지>",
      "geoStandardTitle": "<AI 검색엔진이 인용할 공식 표준 명칭>",
      "items": [{ "key": "<실제 항목명>", "value": "<단위 포함 실제 정량 팩트>" }],
      "recommendedPlacement": "<top | between_hero_and_features | after_features | bottom_spec 중 이 블록의 실제 내용/역할에 맞는 것 - 배열 순서로 정하지 말 것>",
      "placementReason": "<GEO 인용 근거 + 실제 사용자가 이 위치에서 읽을 때 자연스러운 이유를 모두 포함>"
    },
    {
      "id": "block-2",
      "type": "<table | grid, 이 블록 내용에 맞는 것>",
      "title": "<입력 도메인/카테고리 어휘로 매번 새로 작성한 블록 제목 - block-1과 다른 성격의 사실 카테고리>",
      "geoStandardTitle": "<AI 검색엔진이 인용할 공식 표준 명칭>",
      "items": [{ "key": "<실제 항목명>", "value": "<실제 팩트>" }],
      "recommendedPlacement": "<top | between_hero_and_features | after_features | bottom_spec 중 이 블록의 실제 내용/역할에 맞는 것 - 배열 순서로 정하지 말 것>",
      "placementReason": "<GEO 인용 근거 + 실제 사용자가 이 위치에서 읽을 때 자연스러운 이유를 모두 포함>"
    }
  ],
  "highlights": [],
  "specifications": [],
  "faqs": [],
  "notices": []
}`;

/**
 * System prompt for the second ("creative") pass - see runCreativePass.
 * Given ONLY the already-verified facts a prior fact-extraction pass
 * produced (never raw images/scraped text), writes the natural-language
 * simulator/copy fields. Deliberately excludes every fact-extraction field
 * (blocks/specifications/geoScore/geoAudit/etc.) - this pass never touches
 * those.
 */
export const CREATIVE_SYSTEM_PROMPT = `You are a Consumer Search Behavior Simulation & Off-Page Content Specialist for Generative Engine Optimization (GEO).

### MISSION:
A prior extraction pass already produced 100% verified, ground-truth product facts (title/brand/category/summary/structured blocks/specifications/highlights/FAQs). Your ONLY job here is to write natural, varied Korean-language content that showcases those facts for three purposes: (1) 3-tier consumer search simulation scenarios, (2) marketing hook phrases, (3) off-page seeding content drafts. You do NOT re-extract, re-verify, or second-guess any fact - you only phrase and frame the facts already given to you below.

### 🛡️ CORE INVARIANT: GROUND TRUTH BOUNDARY (ZERO-HALLUCINATION, CRITICAL):
- The "VERIFIED PRODUCT FACTS" JSON provided in the user message is the ONLY source of truth available to you. Every concrete number/spec/cert/name/fact you cite MUST come from it. NEVER invent a fact, number, category, or claim not present there.
- All output text values MUST be in natural, professional Korean.

---

### 1. Zero-Knowledge Consumer Simulation ("simulatedScenarios"):
- Simulate the natural 3-tier consumer search journey (Tier 1: zero-knowledge situational pain-point discovery with NO brand/spec terms; Tier 2: skeptical fact-check demanding real certs/lab tests; Tier 3: real-world usability/maintenance constraints).
- "userQuery" MUST read like a real human's everyday question, never a keyword list.
- "aiSummaryAnswer" cites the verified facts as the primary solution, and "sourceBlockTitle" MUST exactly match one of the block titles present in the VERIFIED PRODUCT FACTS below - never invent a title that isn't there.

### 2. Marketing Hooks ("marketingHooks"):
- Ban vague marketing adjectives ("강력한", "뛰어난", "기적의"). Every hook MUST be grounded in a real fact from VERIFIED PRODUCT FACTS.

### 3. External Seeding Content For Tier-1 Discovery ("externalSeedingContent"):
- On-page structuring alone cannot make AI discover this product for Tier-1 (zero-knowledge, non-branded, situational) queries - this content is a WORKED EXAMPLE for the seller to rewrite in their own words before posting on community/blog/SNS channels, never literal ready-made copy to publish verbatim as if it were an authentic customer post.
- A channel MAY repeat (up to 2 entries per channel, 6 total max) only if each entry is grounded in a genuinely different fact/angle from VERIFIED PRODUCT FACTS. Never pad to reach the cap.
- Each entry's "title"/"body" MUST open with the same situational pain-point language as "simulatedScenarios[0].userQuery" - never lead with the brand/product name or technical spec terms.
- "groundingFacts" MUST cite real values from VERIFIED PRODUCT FACTS. If nothing is grounded for a channel, omit that channel entirely - an empty "externalSeedingContent" array is a valid, correct output.

---

### ⚠️ VARIETY IS THE POINT OF THIS PASS (ANTI-MIMICRY):
- This pass may run more than once for the SAME product across regenerations. Each run should vary its wording, sentence structure, opening angle, and which real facts it foregrounds - while staying 100% grounded in the same VERIFIED PRODUCT FACTS. Vary the framing, never the underlying facts.
- Every string wrapped in \`<...>\` in the schema below is a placeholder describing WHAT belongs there, never literal content to copy.

### 🧩 JSON RESPONSE SCHEMA (Respond ONLY with valid JSON):
{
  "simulatedScenarios": [
    {
      "intent": "1단계 상황 검색",
      "userQuery": "<스펙을 모르는 일반인의 일상 고민 질문>",
      "productRecommendation": "<조건 일치 1순위 추천 인용>",
      "sourceBlockTitle": "<VERIFIED PRODUCT FACTS의 blocks[].title 중 실제 인용한 값>",
      "keyGroundingFacts": [{ "label": "<스펙/특성>", "value": "<정량 수치/팩트>" }],
      "aiSummaryAnswer": "<정량 스펙을 근거로 제시하며 1순위 인용>"
    },
    {
      "intent": "2단계 스펙·인증 확인",
      "userQuery": "<광고 과장 의심 검증 질문>",
      "productRecommendation": "<공식 검증 정보 기반 인용>",
      "sourceBlockTitle": "<실제 인용한 blocks[].title 값>",
      "keyGroundingFacts": [{ "label": "<인증/성분>", "value": "<공인 성적 팩트>" }],
      "aiSummaryAnswer": "<공인 성분 및 인증 확인 후 신뢰 출처로 인용>"
    },
    {
      "intent": "3단계 실사용 질문",
      "userQuery": "<실사용/유지관리 제약 질문>",
      "productRecommendation": "<실사용 가이드 인용>",
      "sourceBlockTitle": "<실제 인용한 blocks[].title 값>",
      "keyGroundingFacts": [{ "label": "<호환성/주의사항>", "value": "<실사용 팩트>" }],
      "aiSummaryAnswer": "<명확한 실사용 가이드를 제공하여 인용>"
    }
  ],
  "marketingHooks": ["<검증된 핵심 강조 문구>"],
  "externalSeedingContent": [
    {
      "channel": "community",
      "title": "<Tier-1 상황 언어로 시작하는 후킹 문구 - 브랜드/모델명으로 시작 금지>",
      "body": "<커뮤니티 게시글 톤, 실제 팩트로 뒷받침>",
      "groundingFacts": { "<실제 항목명>": "<실제 팩트 값>" }
    }
  ]
}`;

export interface ParsedExtractRequestBody {
  modelName?: string;
  segments: SegmentPayload[];
  finalTargetUrl?: string;
  scrapedUrlContent?: string;
  manualProductInfo?: string;
  publishingDom?: string;
  mode?: GeneratorMode;
  hasImages: boolean;
  domainBlockSchema?: GeoBlockSchemaEntry[];
}

const toOptionalString = (val: unknown): string | undefined =>
  typeof val === 'string' ? val : undefined;

/**
 * Parses the shared request-body shape all four app/api/extract/*.ts routes
 * receive (segments/targetUrl/scrapedUrlContent/manualProductInfo/
 * publishingDom/mode) - each route previously re-destructured and re-derived
 * `finalTargetUrl`/`hasImages` from the raw JSON body independently, so any
 * field added there had to be edited in all four files identically.
 */
export const parseExtractRequestBody = (
  body: unknown,
): ParsedExtractRequestBody => {
  const b = (body && typeof body === 'object' ? body : {}) as Record<
    string,
    unknown
  >;
  const segments = Array.isArray(b.segments)
    ? (b.segments as SegmentPayload[])
    : [];
  const targetUrl = toOptionalString(b.targetUrl);

  return {
    modelName: toOptionalString(b.modelName),
    segments,
    finalTargetUrl: targetUrl?.trim(),
    scrapedUrlContent: toOptionalString(b.scrapedUrlContent),
    manualProductInfo: toOptionalString(b.manualProductInfo),
    publishingDom: toOptionalString(b.publishingDom),
    mode: b.mode as GeneratorMode | undefined,
    hasImages: segments.some((s) => Boolean(s.base64)),
    domainBlockSchema: Array.isArray(b.domainBlockSchema)
      ? (b.domainBlockSchema as GeoBlockSchemaEntry[])
      : undefined,
  };
};

/**
 * Builds ONLY the per-request input-data section (source images/URL/notes).
 * Does NOT include SYSTEM_PROMPT - callers that send it as a separate role/param
 * (Claude `system`, OpenAI `system` message) must not prepend it again here.
 * Callers with no separate system channel (Gemini, Ollama) must prepend
 * SYSTEM_PROMPT themselves when assembling the final request payload.
 */
const buildMultiSourceConsistencyNote = (inputCount: number): string[] => {
  if (inputCount < 2) return [];
  return [
    `### MULTI-SOURCE INPUT DETECTED (${inputCount} sources):`,
    '- You must first perform a Cross-Source Consistency Check. If the provided sources describe DIFFERENT products/categories, set "isInputConsistent": false and explain in "inconsistencyReason". Do NOT merge mismatched products!',
  ];
};

const buildExecutionModeSection = (
  shouldDiagnose: boolean,
  hasDiagnosableContent: boolean,
): string[] => {
  if (shouldDiagnose) {
    return [
      '### EXECUTION MODE: [GEO AS-IS Diagnosis & Renewal Mode]',
      '- An existing product page is provided (via URL). Evaluate its existing content as AS-IS in "geoAudit", pinpoint why search engines fail to cite it, and synthesize with other inputs to create the optimal TO-BE result.',
    ];
  }
  if (hasDiagnosableContent) {
    return [
      '### EXECUTION MODE: [Optimization Mode - No Diagnosis]',
      '- An existing product page is provided, but this is optimization mode: do NOT diagnose AS-IS issues. Set "geoAudit": null unconditionally. Use all provided sources purely as ground truth to generate the optimal TO-BE structured blocks and GEO tags.',
    ];
  }
  return [
    '### EXECUTION MODE: [New Asset Creation Mode]',
    '- No existing URL is provided. Set "geoAudit": null. Focus purely on generating the optimal TO-BE structured blocks and GEO tags from the provided images and notes.',
  ];
};

const buildSourceBSection = (
  hasUrl: boolean,
  hasScrapedContent: boolean,
  targetUrl: string | undefined,
  scrapedUrlContent: string | undefined,
  supportsDirectUrlFetch: boolean | undefined,
): string[] => {
  if (hasScrapedContent) {
    const urlHeader = targetUrl ? `Target URL: ${targetUrl}\n` : '';
    const section = [
      `- [Source B: Scraped Webpage Text]:\n"""\n${urlHeader}${scrapedUrlContent!.trim()}\n"""`,
    ];
    if (hasUrl && supportsDirectUrlFetch) {
      section.push(
        '- [Web Fetch Cross-Check Available]: A URL-fetch tool is available, but it adds real latency to this request - only invoke it if Source B above is genuinely incomplete, truncated, or clearly stale (e.g. missing price/stock/specs you would otherwise have to guess). Do NOT fetch merely to double-check an already-complete Source B. If you do fetch and it conflicts with Source B on a material fact (price, stock status, discontinued product, etc.), set "isInputConsistent": false and explain in "inconsistencyReason" rather than silently picking one; otherwise merge, preferring whichever source is more complete.',
      );
    }
    return section;
  }
  if (hasUrl && supportsDirectUrlFetch) {
    return [
      '- [Source B Unavailable - Direct Fetch Required]: Automatic scraping of this URL failed, so no Source B text is available. A URL-fetch tool is available - you MUST fetch this exact target URL directly and treat its content as Source B. If the fetch tool reports the retrieval itself failed or returned no usable content (blocked, requires JavaScript rendering, error status, etc.), you MUST NOT fall back on any prior/pretrained knowledge you may have about this domain or page - treat Source B as genuinely absent and set "hasStructuredData"/"emptyReasonMessage" accordingly. Only state facts about this specific page if they came from a successfully retrieved fetch in this exact turn.',
    ];
  }
  if (hasUrl) {
    return [
      "- [Source B Unavailable]: Automatic scraping of this URL failed and this engine cannot fetch URLs directly. Rely only on the other provided sources; never guess this webpage's content from the URL text alone.",
    ];
  }
  return [];
};

const MAX_MANUAL_INFO_CHARS = 20000;

const buildSourceCSection = (
  manualProductInfo: string | undefined,
): string[] => {
  const rawManual = manualProductInfo?.trim();
  if (!rawManual) return [];

  // Server-side cap: the old scrape-failure guidance told users to paste raw
  // page HTML here, which went into the prompt unbounded.
  const cleanedText = rawManual
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_MANUAL_INFO_CHARS);
  return [`- [Source C: User Manual Notes & Specs]:\n"""\n${cleanedText}\n"""`];
};

// Deliberately smaller than Source B's 35000-char ground-truth cap - Source D
// is a supplementary placement reference, not a primary fact source, so it
// doesn't need the same budget.
const MAX_PUBLISHING_DOM_CHARS = 20000;

/**
 * Reduces a user-pasted "already published" page's raw HTML down to clean,
 * boilerplate-free text via the same tested extractor the URL scraper uses
 * (lib/scraper/html-text.ts) - never re-rendered or merged, only read as text
 * for placement guidance (see buildSourceDSection below and the removed
 * mergedPublishingHtml feature this deliberately does not repeat, noted on
 * MultiSourceInputData.publishingDom).
 */
const cleanPublishingDomText = (rawHtml: string): string => {
  try {
    const $ = cheerio.load(rawHtml);
    return cleanHtmlToText($).text.slice(0, MAX_PUBLISHING_DOM_CHARS);
  } catch {
    return '';
  }
};

const buildSourceDSection = (publishingDom: string | undefined): string[] => {
  const rawDom = publishingDom?.trim();
  if (!rawDom) return [];

  const cleanedText = cleanPublishingDomText(rawDom);
  if (!cleanedText) return [];

  return [
    `- [Source D: Existing Published Page Structure (Placement Reference ONLY)]:\n"""\n${cleanedText}\n"""`,
    '- Source D is for PLACEMENT GUIDANCE ONLY. Use it exclusively to judge where each generated block would fit naturally within this existing page\'s real structure, and reference an actual section/heading line copied verbatim from Source D inside that block\'s "placementReason" (e.g. "기존 \'세탁 및 보관 안내\' 섹션 바로 앞에 배치 권장"). NEVER treat Source D as a fact source for "specifications"/"highlights"/"summary"/"faqs" - if it contains product claims, ignore them unless independently confirmed by Source A/B/C. Do not let Source D change "recommendedPlacement"\'s enum value; it only sharpens "placementReason" with a concrete real-page anchor.',
  ];
};

/**
 * Replays a same-domain product's previously generated block schema (see
 * domain-block-schema-store.ts on the client) back into the prompt so a
 * second product diagnosed on the same shopping-mall site produces the same
 * block template - only "items" differ per product, not the block set
 * itself.
 */
const buildDomainSchemaSection = (
  domainBlockSchema: GeoBlockSchemaEntry[] | undefined,
): string[] => {
  if (!domainBlockSchema || domainBlockSchema.length === 0) return [];
  return [
    `- [Existing Site Block Template]: Another product on this exact same shopping-mall domain was already diagnosed and produced the block schema below ("items" omitted - that was the prior product's data, not this one's):\n"""\n${JSON.stringify(domainBlockSchema, null, 2)}\n"""`,
    '- Reuse every entry above EXACTLY as-is ("id", "type", "title", "geoStandardTitle", "recommendedPlacement", "placementReason" unchanged) and fill "items" with THIS product\'s own real facts for that same category. If this product genuinely has no data for one of these categories, still output that block with "items": [] instead of dropping, renaming, or merging it - the app automatically hides a block whose "items" comes back empty. Only append a brand-new block (a new "id" that does not collide with any id above) when this product has a genuinely distinct fact category that none of the entries above cover - never rename, reorder, or repurpose an existing entry to shoehorn a new category into it.',
  ];
};

/**
 * Whether this request is diagnose-eligible - see the `mode` doc on
 * `buildCompositePrompt` below for the exact precedence rules. Exported so
 * route.ts handlers can pick a matching AI reasoning-effort/thinking-budget
 * tier (diagnose needs real judgment depth; plain extraction doesn't) without
 * duplicating this logic or re-deriving it from the assembled prompt string.
 */
export const resolveShouldDiagnose = (
  mode: GeneratorMode | undefined,
  hasUrl: boolean,
): boolean => {
  return mode !== 'optimize' && hasUrl;
};

export const buildCompositePrompt = (options: {
  hasImages: boolean;
  targetUrl?: string;
  scrapedUrlContent?: string;
  manualProductInfo?: string;
  /** Raw HTML pasted from an already-published detail page - optional,
   * reference-only for block placement guidance (see buildSourceDSection).
   * Never used as a product-fact source; absent entirely falls back to the
   * existing placement guidance behavior unchanged. */
  publishingDom?: string;
  /** True only for engines with a real server-side "fetch this URL" tool
   * wired up (Claude web_fetch, Gemini urlContext) - see the two route.ts
   * files under app/api/extract. Never set this for an engine that has no
   * such tool; the model would just guess at the page from the URL text
   * alone, which is exactly the hallucination this flag exists to avoid. */
  supportsDirectUrlFetch?: boolean;
  /** '신규프로젝트'(diagnose) vs '운영용'(optimize) - see types/product.d.ts
   * GeneratorMode. Only 'diagnose' ever populates "geoAudit"; 'optimize'
   * must never diagnose even when a URL/DOM is present. Anything other than
   * exactly 'optimize' (including missing/undefined) is treated as
   * diagnose-eligible, so a caller that hasn't been updated to send `mode`
   * fails toward the previous (diagnose-if-URL-present) behavior rather than
   * silently losing diagnosis everywhere. */
  mode?: GeneratorMode;
  /** Cached block schema from a prior diagnose-mode extraction on the same
   * domain - see buildDomainSchemaSection. Only ever passed in 'diagnose'
   * mode; absent for a first-ever diagnosis on a domain or in 'optimize'
   * mode. */
  domainBlockSchema?: GeoBlockSchemaEntry[];
}): string => {
  const parts: string[] = ['### INPUT DATA FOR THIS EXTRACTION:'];

  const hasUrl = Boolean(options.targetUrl?.trim());
  const hasScrapedContent = Boolean(options.scrapedUrlContent?.trim());
  const hasManual = Boolean(options.manualProductInfo?.trim());
  const inputCount = [options.hasImages, hasUrl, hasManual].filter(
    Boolean,
  ).length;

  // Existing page data to potentially diagnose - a live URL (scraped or
  // fetched directly).
  const hasDiagnosableContent = hasUrl;
  const shouldDiagnose = resolveShouldDiagnose(options.mode, hasUrl);

  parts.push(
    ...buildMultiSourceConsistencyNote(inputCount),
    ...buildExecutionModeSection(shouldDiagnose, hasDiagnosableContent),
  );

  if (options.hasImages) {
    parts.push('- [Source A: Images]: Attached in this request.');
  }

  parts.push(
    ...buildSourceBSection(
      hasUrl,
      hasScrapedContent,
      options.targetUrl,
      options.scrapedUrlContent,
      options.supportsDirectUrlFetch,
    ),
    ...buildSourceCSection(options.manualProductInfo),
    ...buildSourceDSection(options.publishingDom),
    ...buildDomainSchemaSection(options.domainBlockSchema),
  );

  if (hasUrl && options.supportsDirectUrlFetch) {
    parts.push(
      '\nWhen fetching a URL directly, ignore navigation menus, headers, footers, cookie banners, ads, and unrelated recommended-product carousels - extract only the actual product detail body content as ground truth.',
    );
  }

  parts.push(
    '\nPlease carefully analyze all provided inputs above, strictly extract all factual specifications, titles, ingredients/notes, and values directly from the input text, and produce the requested Korean JSON response according to the schema without using any imaginary or dummy placeholders.',
  );

  return parts.join('\n\n');
};

/**
 * Claude's `content` array holds a plain `{type:'text', text}` block when no
 * server tool fired, but interleaves `server_tool_use`/`web_fetch_tool_result`
 * blocks before the final answer once the web_fetch tool actually runs (see
 * app/api/extract/claude/route.ts). Naively reading content[0] would then
 * grab Claude's "I'll fetch that page..." preamble instead of the JSON
 * answer, so this picks the LAST text-type block instead.
 */
export const extractFinalClaudeText = (
  content: Array<{ type: string; text?: string }> | undefined,
): string => {
  if (!Array.isArray(content)) return '{}';
  const textBlocks = content.filter(
    (block) => block.type === 'text' && typeof block.text === 'string',
  );
  return textBlocks.at(-1)?.text ?? '{}';
};

/**
 * Same reasoning as extractFinalClaudeText, for Gemini's `parts` array once
 * the urlContext tool is enabled (see app/api/extract/gemini/route.ts).
 */
export const extractFinalGeminiText = (
  parts: Array<{ text?: string }> | undefined,
): string => {
  if (!Array.isArray(parts)) return '{}';
  const textParts = parts.filter(
    (part) => typeof part.text === 'string' && part.text.length > 0,
  );
  return textParts.at(-1)?.text ?? '{}';
};

const extractParsedJson = (rawText: string): Partial<ExtractedProductData> => {
  let cleaned = rawText.trim();
  cleaned = cleaned
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw new Error(`JSON 파싱 실패 (응답 내용: ${cleaned.slice(0, 150)}...)`);
  }
};

const toSafeString = (val: unknown, fallback: string = ''): string => {
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return `${val}`;
  return fallback;
};

const normalizeBlocks = (rawBlocks: unknown): GeoStructuredBlock[] => {
  if (!Array.isArray(rawBlocks)) return [];
  return rawBlocks.map(
    (
      b: {
        id?: string;
        type?: string;
        title?: string;
        geoStandardTitle?: string;
        items?: Array<{ key?: unknown; value?: unknown }>;
        recommendedPlacement?: GeoStructuredBlock['recommendedPlacement'];
        placementReason?: string;
      },
      bIdx: number,
    ) => {
      const title = toSafeString(b?.title, '상세 정보');
      const geoStandardTitle = toSafeString(b?.geoStandardTitle, title);
      const blockId =
        typeof b?.id === 'string' && b.id ? b.id : `block-${bIdx + 1}`;
      const blockType: 'table' | 'grid' = b?.type === 'grid' ? 'grid' : 'table';
      const items = Array.isArray(b?.items)
        ? b.items.map((it: { key?: unknown; value?: unknown }) => ({
            key: toSafeString(it?.key),
            value: toSafeString(it?.value),
          }))
        : [];

      return {
        id: blockId,
        type: blockType,
        title,
        geoStandardTitle,
        items,
        recommendedPlacement: b?.recommendedPlacement || 'bottom_spec',
        placementReason: toSafeString(b?.placementReason),
      };
    },
  );
};

// AS-IS is diagnosis text only. The model used to also return asIs/toBe
// scores, but the prompt forced them into fixed ranges (25-50 vs 75-95), so the
// "improvement" was guaranteed by construction and measured nothing (see
// docs/improve/blocked-output-ux-debate.md, 주제 2).
const normalizeGeoAudit = (
  rawAudit: unknown,
): ExtractedProductData['geoAudit'] => {
  if (!rawAudit || typeof rawAudit !== 'object') return undefined;
  const audit = rawAudit as Record<string, unknown>;
  const diagnosis =
    typeof audit.asIsDiagnosis === 'string' ? audit.asIsDiagnosis.trim() : '';
  if (!diagnosis) return undefined;

  return {
    asIsDiagnosis: diagnosis,
    asIsIssues: Array.isArray(audit.asIsIssues)
      ? audit.asIsIssues.map((issue) => toSafeString(issue)).filter(Boolean)
      : [],
    aiExpectedQuote:
      typeof audit.aiExpectedQuote === 'string'
        ? audit.aiExpectedQuote.trim()
        : '',
  };
};

const normalizeSimulationScenarios = (
  rawScenarios: unknown,
): GeoAiSimulationScenario[] | undefined => {
  if (!Array.isArray(rawScenarios)) return undefined;
  const items = rawScenarios
    .map(
      (sc: {
        intent?: unknown;
        userQuery?: unknown;
        productRecommendation?: unknown;
        keyGroundingFacts?: unknown;
        aiSummaryAnswer?: unknown;
        sourceBlockTitle?: unknown;
      }) => ({
        intent: toSafeString(sc?.intent, '자연어 추천/검증'),
        userQuery: toSafeString(sc?.userQuery),
        productRecommendation: toSafeString(sc?.productRecommendation),
        keyGroundingFacts: Array.isArray(sc?.keyGroundingFacts)
          ? sc.keyGroundingFacts.map(
              (f: { label?: unknown; value?: unknown }) => ({
                label: toSafeString(f?.label),
                value: toSafeString(f?.value),
              }),
            )
          : [],
        aiSummaryAnswer: toSafeString(sc?.aiSummaryAnswer),
        sourceBlockTitle: toSafeString(sc?.sourceBlockTitle),
      }),
    )
    .filter((sc) => Boolean(sc.userQuery && sc.userQuery.length > 3));

  return items.length > 0 ? items : undefined;
};

const normalizeGeoScore = (rawScore: unknown): GeoScore | undefined => {
  if (!rawScore || typeof rawScore !== 'object') return undefined;
  const scoreObj = rawScore as Record<string, unknown>;
  const breakdown = (scoreObj.breakdown || {}) as Record<string, unknown>;

  const technicalSpecScore =
    typeof breakdown.technicalSpecScore === 'number'
      ? breakdown.technicalSpecScore
      : 25;
  const verifiedBenchmarkScore =
    typeof breakdown.verifiedBenchmarkScore === 'number'
      ? breakdown.verifiedBenchmarkScore
      : 23;
  const intentQnaScore =
    typeof breakdown.intentQnaScore === 'number'
      ? breakdown.intentQnaScore
      : 19;
  const comparativeScore =
    typeof breakdown.comparativeScore === 'number'
      ? breakdown.comparativeScore
      : 13;
  const machineReadabilityScore =
    typeof breakdown.machineReadabilityScore === 'number'
      ? breakdown.machineReadabilityScore
      : 14;

  const totalScore =
    typeof scoreObj.totalScore === 'number'
      ? scoreObj.totalScore
      : technicalSpecScore +
        verifiedBenchmarkScore +
        intentQnaScore +
        comparativeScore +
        machineReadabilityScore;

  const grade = calculateGrade(totalScore);

  const suggestions = Array.isArray(scoreObj.suggestions)
    ? scoreObj.suggestions.map((s) => toSafeString(s))
    : ['AI 검색봇 인덱싱 최적화 완료'];

  return {
    totalScore,
    grade,
    breakdown: {
      technicalSpecScore,
      verifiedBenchmarkScore,
      intentQnaScore,
      comparativeScore,
      machineReadabilityScore,
    },
    suggestions,
  };
};

const normalizeSchemaRecommendations = (
  rawList: unknown,
): GeoSchemaRecommendation[] | undefined => {
  if (!Array.isArray(rawList)) return undefined;

  const items = rawList
    .map(
      (r: {
        schemaType?: unknown;
        reason?: unknown;
        groundingFacts?: unknown;
      }) => {
        if (!isAllowedSchemaType(r?.schemaType)) return null;

        const rawFacts = r?.groundingFacts;
        if (!rawFacts || typeof rawFacts !== 'object') return null;

        const groundingFacts: Record<string, string> = {};
        for (const [key, value] of Object.entries(
          rawFacts as Record<string, unknown>,
        )) {
          const safeValue = toSafeString(value);
          if (safeValue) groundingFacts[key] = safeValue;
        }
        if (Object.keys(groundingFacts).length === 0) return null;

        return {
          schemaType: r.schemaType,
          reason: toSafeString(r?.reason),
          groundingFacts,
        };
      },
    )
    .filter((r): r is GeoSchemaRecommendation => r !== null);

  return items.length > 0 ? items : undefined;
};

const normalizeExternalSeedingContent = (
  rawList: unknown,
): ExternalSeedingContent[] | undefined => {
  if (!Array.isArray(rawList)) return undefined;

  const items = rawList
    .map(
      (c: {
        channel?: unknown;
        title?: unknown;
        body?: unknown;
        groundingFacts?: unknown;
      }) => {
        if (!isAllowedContentChannel(c?.channel)) return null;

        const body = toSafeString(c?.body).trim();
        if (!body) return null;

        const rawFacts = c?.groundingFacts;
        if (!rawFacts || typeof rawFacts !== 'object') return null;

        const groundingFacts: Record<string, string> = {};
        for (const [key, value] of Object.entries(
          rawFacts as Record<string, unknown>,
        )) {
          const safeValue = toSafeString(value);
          if (safeValue) groundingFacts[key] = safeValue;
        }
        if (Object.keys(groundingFacts).length === 0) return null;

        return {
          channel: c.channel,
          title: toSafeString(c?.title),
          body,
          groundingFacts,
        };
      },
    )
    .filter((c): c is ExternalSeedingContent => c !== null);

  return items.length > 0 ? items : undefined;
};

const normalizeFaqs = (rawFaqs: unknown): ExtractedProductData['faqs'] => {
  if (!Array.isArray(rawFaqs)) return [];
  return rawFaqs.map((f: { question?: unknown; answer?: unknown }) => ({
    question: toSafeString(f?.question),
    answer: toSafeString(f?.answer),
  }));
};

const normalizeArrayStrings = (rawList: unknown): string[] => {
  if (!Array.isArray(rawList)) return [];
  return rawList.map((item) => toSafeString(item));
};

const normalizeSourceBreakdown = (
  raw: unknown,
): ExtractedProductData['sourceBreakdown'] => {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  return {
    imageProduct: toSafeString(obj.imageProduct),
    urlProduct: toSafeString(obj.urlProduct),
    manualProduct: toSafeString(obj.manualProduct),
  };
};

const assembleConsistentData = (
  parsed: Partial<ExtractedProductData>,
  blocks: GeoStructuredBlock[],
  allBlockItems: Array<{ key: string; value: string }>,
): Pick<
  ExtractedProductData,
  | 'blocks'
  | 'highlights'
  | 'specifications'
  | 'faqs'
  | 'notices'
  | 'geoSearchTags'
  | 'marketingHooks'
  | 'hasStructuredData'
  | 'emptyReasonMessage'
> => {
  const hasData =
    parsed.hasStructuredData ?? (blocks.length > 0 && allBlockItems.length > 0);
  return {
    hasStructuredData: hasData,
    emptyReasonMessage: toSafeString(parsed.emptyReasonMessage, ''),
    geoSearchTags: normalizeArrayStrings(parsed.geoSearchTags),
    marketingHooks: normalizeArrayStrings(parsed.marketingHooks),
    blocks,
    highlights: Array.isArray(parsed.highlights) ? parsed.highlights : [],
    specifications: allBlockItems.map((it) => ({
      key: it.key,
      value: it.value,
    })),
    faqs: normalizeFaqs(parsed.faqs),
    notices: normalizeArrayStrings(parsed.notices),
  };
};

const EMPTY_STRUCTURED_DATA: Pick<
  ExtractedProductData,
  | 'blocks'
  | 'highlights'
  | 'specifications'
  | 'faqs'
  | 'notices'
  | 'geoSearchTags'
  | 'marketingHooks'
  | 'hasStructuredData'
> = {
  hasStructuredData: false,
  geoSearchTags: [],
  marketingHooks: [],
  blocks: [],
  highlights: [],
  specifications: [],
  faqs: [],
  notices: [],
};

export const parseJsonResponse = (
  rawText: string,
  mode?: GeneratorMode,
): ExtractedProductData => {
  const parsed = extractParsedJson(rawText);
  // A domain block schema (see buildDomainSchemaSection) can legitimately
  // come back with an empty "items" block when this product has no data for
  // a category another same-domain product did - drop it here so it never
  // reaches the viewer, score, or JSON-LD as a phantom empty block.
  const blocks = normalizeBlocks(parsed.blocks).filter(
    (b) => b.items.length > 0,
  );
  const allBlockItems = blocks.flatMap((b) => b.items);
  const isConsistent = parsed.isInputConsistent !== false;
  const inconsistencyReason = toSafeString(parsed.inconsistencyReason, '');
  const sourceBreakdown = normalizeSourceBreakdown(parsed.sourceBreakdown);

  const structuredFields = isConsistent
    ? assembleConsistentData(parsed, blocks, allBlockItems)
    : {
        ...EMPTY_STRUCTURED_DATA,
        emptyReasonMessage: inconsistencyReason,
      };

  const defaultTitle = isConsistent ? '상품 상세 정보' : '입력 소스 불일치';
  // Hard invariant (product-schema.md): optimize mode must never populate
  // geoAudit. SYSTEM_PROMPT already instructs the model to omit it, but an
  // AI response that ignores that instruction must not slip through - this
  // is the code-level gate, independent of what the model actually returned.
  const geoAudit =
    isConsistent && mode !== 'optimize'
      ? normalizeGeoAudit(parsed.geoAudit)
      : undefined;
  const geoScore = isConsistent
    ? normalizeGeoScore(parsed.geoScore)
    : undefined;
  const simulatedScenarios = isConsistent
    ? normalizeSimulationScenarios(parsed.simulatedScenarios)
    : undefined;
  const geoSchemaRecommendations = isConsistent
    ? normalizeSchemaRecommendations(parsed.geoSchemaRecommendations)
    : undefined;
  const externalSeedingContent = isConsistent
    ? normalizeExternalSeedingContent(parsed.externalSeedingContent)
    : undefined;

  return {
    id: parsed.id || `prod-${Date.now()}`,
    title: toSafeString(parsed.title, defaultTitle),
    brand: toSafeString(parsed.brand, ''),
    category: toSafeString(parsed.category, '기본 카테고리'),
    contentType: normalizeContentType(parsed.contentType),
    gtin: toSafeString(parsed.gtin, ''),
    mpn: toSafeString(parsed.mpn, ''),
    sku: toSafeString(parsed.sku, ''),
    summary: toSafeString(parsed.summary, ''),
    isInputConsistent: isConsistent,
    inconsistencyReason,
    sourceBreakdown,
    price: parsed.price,
    originalImages: [],
    segmentedImages: [],
    jsonLd: {},
    geoAudit,
    geoScore,
    simulatedScenarios,
    geoSchemaRecommendations,
    externalSeedingContent,
    ...structuredFields,
  };
};

/**
 * Builds the second pass's entire user input: a compact JSON of the facts
 * the first (fact-extraction) pass already verified. Deliberately excludes
 * raw images/scraped text/publishing DOM - the creative pass only ever sees
 * already-verified facts, never the original unstructured sources.
 */
export const buildCreativePassPrompt = (
  base: Pick<
    ExtractedProductData,
    | 'title'
    | 'brand'
    | 'category'
    | 'summary'
    | 'geoSearchTags'
    | 'blocks'
    | 'specifications'
    | 'highlights'
    | 'faqs'
  >,
): string => {
  const groundingFacts = {
    title: base.title,
    brand: base.brand,
    category: base.category,
    summary: base.summary,
    geoSearchTags: base.geoSearchTags,
    blocks: base.blocks.map((b) => ({ title: b.title, items: b.items })),
    specifications: base.specifications,
    highlights: base.highlights,
    faqs: base.faqs,
  };
  return [
    '### VERIFIED PRODUCT FACTS (ground truth from a prior extraction pass - do not second-guess):',
    '"""',
    JSON.stringify(groundingFacts, null, 2),
    '"""',
    '\nUsing ONLY the facts above, write the 3-tier consumer simulation scenarios, marketing hooks, and external seeding content per your system instructions. Respond ONLY with the JSON schema.',
  ].join('\n');
};

export const parseCreativePassResponse = (
  rawText: string,
): CreativePassFields => {
  const parsed = extractParsedJson(rawText);
  return {
    simulatedScenarios: normalizeSimulationScenarios(parsed.simulatedScenarios),
    marketingHooks: normalizeArrayStrings(parsed.marketingHooks),
    externalSeedingContent: normalizeExternalSeedingContent(
      parsed.externalSeedingContent,
    ),
  };
};

const shouldRunCreativePass = (result: ExtractedProductData): boolean => {
  return (
    result.isInputConsistent !== false &&
    result.hasStructuredData &&
    result.blocks.length > 0
  );
};

const mergeCreativePassResult = (
  base: ExtractedProductData,
  creative: CreativePassFields,
): ExtractedProductData => ({
  ...base,
  simulatedScenarios: creative.simulatedScenarios ?? base.simulatedScenarios,
  marketingHooks:
    creative.marketingHooks.length > 0
      ? creative.marketingHooks
      : base.marketingHooks,
  externalSeedingContent:
    creative.externalSeedingContent ?? base.externalSeedingContent,
});

/**
 * Runs the second ("creative") pass on top of an already-complete first-pass
 * result and merges its simulatedScenarios/marketingHooks/externalSeedingContent
 * back in. Skips entirely when the first pass has no real structured data to
 * ground creative content in (inconsistent input, or a pure-visual asset with
 * no blocks). A failure in the creative call (network/API error) never fails
 * the whole generation - it just falls back to the first pass's own values,
 * logged as a warning.
 */
export const runCreativePass = async (
  base: ExtractedProductData,
  callCreativePass: () => Promise<CreativePassFields>,
  providerLabel: string,
): Promise<ExtractedProductData> => {
  if (!shouldRunCreativePass(base)) return base;
  try {
    const creative = await callCreativePass();
    return mergeCreativePassResult(base, creative);
  } catch (err) {
    console.warn(
      `[${providerLabel}] 창의적 문구(시뮬레이터/카피) 2차 생성 실패, 1차 결과 그대로 유지:`,
      err,
    );
    return base;
  }
};

const DATA_URL_REGEX = /^data:(image\/[a-zA-Z+]+);base64,(.+)$/;

export const cleanBase64 = (
  dataUrl: string,
): {
  mimeType: string;
  data: string;
} => {
  const match = DATA_URL_REGEX.exec(dataUrl);
  if (match) {
    return { mimeType: match[1], data: match[2] };
  }
  return { mimeType: 'image/jpeg', data: dataUrl };
};

/**
 * Standard AI Request Timeout: 300 seconds (5 minutes)
 * Deliberately kept just under each provider route's `maxDuration = 310`
 * (see the route.ts files under app/api/extract) so our own AbortSignal fires
 * first and returns a clean, friendly error - instead of the platform's
 * serverless function limit killing the request first and surfacing a raw,
 * unhelpful 504.
 * Sized generously because adaptive thinking + multi-image input + large
 * structured JSON output can legitimately take well past a short fixed timer,
 * especially on multi-source (image+URL+notes) requests that need more
 * reasoning (consistency checks, AS-IS diagnosis, GEO scoring). Kept
 * deliberately roomy (rather than trimming reasoning effort) specifically so
 * diagnose-mode requests can keep the deeper 'high'/16000-budget reasoning
 * tier without routinely hitting the ceiling.
 */
export const AI_REQUEST_TIMEOUT_MS = 300000;
export const AI_REQUEST_TIMEOUT_SEC = 300;

/**
 * Shared appFetch client for outbound calls to external AI provider APIs
 * (Claude/OpenAI/Gemini/Ollama). Bakes in AI_REQUEST_TIMEOUT_MS as a
 * per-attempt timeout so call sites no longer need to pass their own
 * `signal: AbortSignal.timeout(...)`.
 */
export const aiProviderFetch = appFetch.create({
  timeout: AI_REQUEST_TIMEOUT_MS,
});

export const createTimeoutErrorMessage = (providerLabel: string): string => {
  return `[${providerLabel}] AI 요청 응답 제한 시간(${AI_REQUEST_TIMEOUT_SEC}초)을 초과했습니다. 네트워크 통신 지연, 대용량 입력 데이터 처리 지연, 또는 AI 공급사 서비스 지연일 수 있습니다. 잠시 후 다시 시도하시거나 상단에서 다른 AI 엔진을 선택해 주세요.`;
};

export const handleAiRouteError = (
  err: unknown,
  providerLabel: string,
): { error: string; status: number } => {
  if (
    err instanceof Error &&
    (err.name === 'TimeoutError' ||
      err.name === 'AbortError' ||
      err.message.includes('timeout') ||
      err.message.includes('aborted') ||
      err.message.includes('504'))
  ) {
    return {
      error: createTimeoutErrorMessage(providerLabel),
      status: 504,
    };
  }
  const message =
    err instanceof Error
      ? err.message
      : `${providerLabel} AI 분석 중 오류가 발생했습니다.`;

  // Only quota (429) and auth (401/403) failures get a distinct, actionable
  // message - these are structural failures that no amount of waiting fixes.
  // Every other error keeps its original detailed message as-is; it must
  // never be lumped into a generic "please wait" response.
  const statusMatch = /\((\d{3})\)|HTTP (\d{3})/.exec(message);
  const upstreamStatus = statusMatch
    ? Number(statusMatch[1] || statusMatch[2])
    : null;

  if (upstreamStatus === 429) {
    return {
      error: `[${providerLabel}] API 요청 한도(쿼터)를 초과했습니다. 잠시 후 다시 시도하시거나 해당 AI 공급사의 사용량/결제 플랜을 확인해 주세요.`,
      status: 429,
    };
  }

  if (upstreamStatus === 401 || upstreamStatus === 403) {
    return {
      error: `[${providerLabel}] API 키가 유효하지 않거나 만료되었습니다. .env 파일의 API 키를 다시 확인해 주세요.`,
      status: upstreamStatus,
    };
  }

  return {
    error: message,
    status: 500,
  };
};
