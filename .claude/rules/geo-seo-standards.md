# GEO (Generative Engine Optimization) & SEO Standards

## 1. Project Mission & Foundational Philosophy
- **Core Purpose**: Transform legacy e-commerce detail images ("통 이미지" / flat raster banners) into structured, AI-readable semantic layouts and JSON-LD.
- **The Core Problem**: 
  - In legacy commerce, 90%+ of technical specifications, certifications, and Q&As are trapped inside flat raster images (JPG/PNG).
  - Generative AI Search Crawlers (Perplexity, ChatGPT Search, SearchGPT, Google Gemini / AI Overviews) cannot read text inside images without expensive OCR, resulting in **0% citation rate** for non-branded consumer queries.
- **The GEO Solution**:
  - Extract and structure all product facts into semantic `<table>`, `<dl>`, structured blocks, and Schema.org JSON-LD.
  - When consumers search for everyday problems, AI search engines discover and cite this product as the **#1 Ground Truth Recommendation**.

---

## 2. Universal 3-Tier Consumer Search Mental Model (Simulated Scenarios)
Generative AI queries must NEVER be artificially reverse-engineered or fitted with technical specs. They must simulate the natural 3-tier consumer search journey:

1. **Tier 1: Zero-Knowledge Situational Discovery (완전 무지·원초적 상황/고민 탐색)**:
   - **Consumer State**: Does not know this product, brand, or feature exists. Searches purely with everyday pain points, weather, fatigue, location (원룸, 캠핑, 사무실), or casual problems.
   - **Rule**: STRICTLY BAN technical spec terms (dB, W, Q-max, 실온보관, 10인분 등) in user questions.
   - *Example*: *"더워서 입맛 하나도 없고 요리하기도 귀찮은데 시원하게 한 끼 때울 만한 거 뭐 없을까?"*
   - **Off-Page Dependency**: Of the 3 tiers, Tier 1 depends most heavily on external channels — a zero-knowledge user never searches the brand/model, so AI can only surface the page via third-party content (community posts, marketing content) that already uses the same situational language (see `docs/geo-guide.md`'s Tier 1 section). On-page hooks alone make the page legible once found; they don't make AI find it for this tier.
2. **Tier 2: Skeptical Fact-Check (광고 과장 의심·객관적 팩트/인증 검증)**:
   - **Consumer State**: Saturated with exaggerated viral ads. Asks if there are real 3rd-party lab test reports, KC certs, or patent proofs.
   - *Example*: *"시원하다는 쿨링 의류 광고는 많은데 진짜 일반 옷보다 시원한지 시험 결과나 인증 있는 거 맞아?"*
3. **Tier 3: Real-World Usability & Maintenance (실사용 환경·유지관리·생활 밀착형 호환성)**:
   - **Consumer State**: Evaluates practical constraints (washing, storage space, 1-person meal prep, maintenance cost).
   - *Example*: *"혼자 사는데 대용량 사두면 남은 건 어떻게 보관하고 1인분씩 해먹기 편한가요?"*

---

## 3. GEO Citation Index Scorecard & Audit Standards
- **Evaluation Criteria**: "Can AI search engines discover and cite this product for non-branded consumer inquiries?"
- **AS-IS Diagnosis**: Explain that because text is trapped in flat images, AI crawlers fail to discover the product when consumers search everyday pain points. (Strictly BAN web-dev jargon like CSR, DOM, hydration).
- **TO-BE Forecast**: Explain how structured semantic tables enable AI search engines to cite this product as the primary recommendation.
- **Actionable Suggestions**: Provide concrete real-world metrics (e.g. storage shelf-life in months, prep time in minutes, lab cert numbers, exact weight in grams) that will elevate the product to Grade S (90+).
- **On-Page vs. Off-Page Ceiling**: This project only automates on-page structuring (semantic HTML + JSON-LD on the detail page itself), which maps to 2 of the 5 AI citation sources in `docs/geo-guide.md` (structured schema data, certified spec sheets). The other 3 sources — expert review/tech blog coverage, "Top N" listicles, and social proof (Reddit/community) — are third-party-generated and cannot be produced by page restructuring alone. Never phrase a TO-BE forecast as if on-page changes alone guarantee top-tier citation; state the on-page-only lift separately from the additional lift achievable by pairing it with external efforts (PR/marketing, seeding reviews, community engagement), and surface the latter as a supplementary recommendation rather than folding it into the on-page score.

---

## 4. Backoffice Output Compatibility Rules
- **100% Inline CSS (`style="..."`)**: Naver SmartStore, Coupang, and Cafe24 WYSIWYG editors strip `<style>` and `<script>` due to XSS sanitization.
- **Separated JSON-LD (Reference, Not Copy-Paste)**: Show the Schema.org `<script type="application/ld+json">` structure in a dedicated read-only reference block, with no "copy" CTA. A real custom storefront (Cafe24, 고도몰 등) renders JSON-LD dynamically server-side from live product DB values, not from a static blob pasted once at generation time. Fields that change after generation - `price`, `availability`, `aggregateRating` - must never be presented as ready-to-paste; the UI's role is to show the field structure/hierarchy so the dev team wires it to real data, not to hand over values to hardcode. Hardcoding these leaves stale price/stock/rating in the page's structured data after the real product changes, which reads as inconsistent data to search engines rather than helping citation.
- **Hierarchy**: Strict `<h1>`, `<h2>`, `<h3>` semantic flow.
- **Image URL Replacement**: Instant live substitution of hosting/CDN URLs (`{{IMAGE_URL}}`).
