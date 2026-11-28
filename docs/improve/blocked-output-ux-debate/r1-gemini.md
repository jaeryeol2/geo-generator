# 라운드 1 기술 토론 (Gemini 측 입장): 차단 채널 대응 · 결과물 실효성 · 실무자/MD UX

---

## 주제 1. 차단 채널(쿠팡·스마트스토어·올리브영·G마켓) 대응 방안

### 1) 현황 진단 및 대안 비교
- **스크래퍼 구조 분리성 확인**: [`scrapeProductUrl`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/scraper/url-scraper.ts#L872-L976)에서 네트워크에 의존하는 구간은 [`obtainPageHtml`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/scraper/url-scraper.ts#L816-L829) 단 한 곳뿐이다. 이후 [`cheerio.load(html)`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/scraper/url-scraper.ts#L915)부터 이어지는 [`extractMetadata`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/scraper/url-scraper.ts#L751-L773), [`extractJsonLdSpecs`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/scraper/url-scraper.ts#L586-L595), [`extractTableSpecs`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/scraper/url-scraper.ts#L714-L749), [`summarizeExistingJsonLd`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/scraper/url-scraper.ts#L634-L661), [`cleanHtmlToText`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/scraper/html-text.ts#L44-L77), [`formatGroundTruthText`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/scraper/url-scraper.ts#L797-L808) 파이프라인은 **순수 인메모리 함수**다.
- **기존 우회 안내의 구조적 모순**: 현재 스크래핑 실패 시 [`GeneratorModePanel.tsx:108-110`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/generator/GeneratorModePanel.tsx#L108-L110)은 *"본문 루트 `<div>` HTML을 복사하여 '3. 추가 팩트 정보 및 소구점 메모'란에 붙여넣으라"*고 안내한다. 그러나 사용자가 실제로 `3. 메모`(`manualProductInfo`)에 HTML을 붙여넣으면 [`buildSourceCSection`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/ai/route-helpers.ts#L471-L482)은 태그 정제나 스펙 추출(`[VERIFIED_SPEC]`, `[EXISTING_JSONLD_STATUS]`) 없이 날것의 HTML 문자열을 프롬프트에 주입한다. 반대로 `4. 기존 퍼블리싱 DOM`(`publishingDom`)에 붙여넣으면 [`buildSourceDSection`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/ai/route-helpers.ts#L506-L517)이 *"배치 참고 전용이며 팩트 소스로 절대 쓰지 말라"*고 프롬프트에서 금지한다. 게다가 [`resolveScrapeStep`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/hooks/useGeoPipeline.ts#L124-L182)은 `scrapedUrlContent`가 비어 있으면 OpenAI/Ollama에서는 생성을 중단(`abortDiagnostic`)하고, Gemini/Claude에서는 이미 차단된 URL에 대해 서버 툴(`urlContext`/`web_fetch`) 재호출을 유도해 시간만 낭비한다.
- **공식 판매자 API(네이버 커머스API, 쿠팡 WING API) 기각 사유**:
  1. 본 툴의 실무자·MD는 자사 상품뿐 아니라 **경쟁사 레퍼런스 상품 진단(`diagnose`)**이나 대행 고객사 상품을 수시로 다룬다. 타사 상품은 판매자 API Key 자체가 없으며, 올리브영·G마켓은 공개 Open API조차 제한적이다.
  2. 대행 구조에서 고객사별 HMAC 키·애플리케이션 권한을 발급·보관하는 것은 소수 내부 툴 단계에서 과잉 설계다(API 응답에 상세 HTML 원문이 온전히 포함되는지도 각 플랫폼 문서상 **확인 필요**).

### 2) 단일 권고안: **「사용자 브라우저 렌더 HTML 오프라인 파싱(`parseProductHtml`) + 원클릭 북마클릿 & CDN 이미지 프록시 연동」**
서버가 차단 채널(쿠팡·스마트스토어·올리브영·G마켓)에 직접 접속하지 않고, **실무자 브라우저에서 이미 합법적으로 열려 있는 페이지의 렌더된 DOM을 넘겨받아 기존 스크래퍼 파서와 이미지 프록시를 100% 재사용**하는 최소 구현을 권고한다.

- **구현 범위**:
  1. **오프라인 파서 분리 (`src/lib/scraper/url-scraper.ts`)**: [`url-scraper.ts:915-963`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/scraper/url-scraper.ts#L915-L963) 구간을 `parseProductHtml(html: string, sourceUrl?: string): ScrapeResult`로 추출한다. 이때 Cheerio 상에서 상세 영역의 `<img src>` 및 지연 로딩 속성(`data-src`, `data-original`, `data-lazy-src`) 중 아이콘/배너(`a[href]` 감싸임 등, [`collectDetailImageUrls`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/scraper/url-scraper.ts#L181-L220)와 동일 기준)를 제외한 상세 이미지 URL 목록을 `detailImageUrls`로 함께 추출한다.
  2. **`POST /api/scrape` 확장 (`src/app/api/scrape/route.ts`)**: 요청 바디에 선택적 `rawHtml?: string`을 추가한다. `rawHtml`이 전달되면 [`obtainPageHtml`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/scraper/url-scraper.ts#L816-L829) 네트워크 호출을 건너뛰고 즉시 `parseProductHtml(rawHtml, url)` 결과를 반환한다.
  3. **UX 흐름 (`src/components/MultiInputPanel.tsx` 내 [`UrlSourceSection`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/MultiInputPanel.tsx#L251-L401))**:
     - URL 스크래핑이 봇 차단으로 실패하거나 사용자가 `[차단몰 HTML 직접 입력]` 토글을 열면, 2번 URL 영역 바로 아래에 인라인 붙여넣기 창과 **[보조 도구: `📌 GEO 페이지 복사` 북마클릿]**(북마크바에 드래그해 두면 열린 상품 페이지에서 스크롤·상세 더보기 펼침 후 `document.documentElement.outerHTML`을 클립보드에 복사하는 15줄짜리 JS 스니펫) 및 단축키 안내(`F12 → <html> 우클릭 → Copy outerHTML`)를 노출한다.
     - 붙여넣기 후 `[HTML 분석 적용]` 클릭 시 `scrapedUrlContent`(`[VERIFIED_SPEC]` + `[EXISTING_JSONLD_STATUS]` + 본문)와 `detailImageUrls`가 정상 스크래핑과 **완전히 동일한 상태**로 채워진다.
     - 이어서 기존 `[이미지 가져오기]` 버튼([`handleImportDetailImages`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/MultiInputPanel.tsx#L736-L762))이 활성화되어 WAF가 없는 이미지 CDN(`shop-phinf.pstatic.net`, `thumbnail*.coupangcdn.com`, `gdimg.gmarket.co.kr`)에서 상세 통이미지를 `/api/scrape/image`로 즉시 가져온다(실제 상품 이미지 URL 핫링크 허용 여부는 `Referer` 포함 시 동작할 것으로 **추정**되나 채널별 실측 **확인 필요**). 만약 올리브영처럼 이미지 CDN까지 403이 나면 그때만 *"크롬 개발자도구 영역 캡처 이미지를 1번에 드래그"*하도록 폴백 안내를 띄운다.
- **보안 및 신뢰 경계 (Trust Boundary)**:
  - **서버 측 코드 실행 차단**: `rawHtml`은 Headless 브라우저에 로드하지 않고 오직 정적 토크나이저인 `cheerio.load(rawHtml)`로만 파싱하므로 `<script>`, `onload` 등 악성 스크립트가 서버에서 실행될 수 없다.
  - **메모리 DoS 방어**: [`/api/scrape/route.ts`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/app/api/scrape/route.ts#L16)에서 `rawHtml.length > 5_000_000` (약 5MB) 초과 시 `413`으로 즉시 거부한다.
  - **SSRF 및 이미지 XSS 방어**: `rawHtml`에서 추출된 `detailImageUrls`를 내려받을 때 기존 [`fetchPublicImage`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/scraper/image-fetch.ts#L31-L77)가 리다이렉트 hop마다 [`assertSafePublicUrl`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/scraper/image-fetch.ts#L44) 검증, [`isAllowedImageContentType`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/scraper/image-fetch.ts#L19-L22)(SVG 차단), `MAX_IMAGE_BYTES`(15MB) 제한을 이미 강제하고 있어 추가 프록시 취약점이 생기지 않는다.

### 3) 주제 1 우선순위 목록
- **P0**: `parseProductHtml` 분리 및 `/api/scrape`의 `rawHtml` 오프라인 파싱 지원 + [`UrlSourceSection`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/MultiInputPanel.tsx#L251-L401) 차단 시 인라인 HTML 붙여넣기 UI (`scrapedUrlContent` 및 `detailImageUrls` 연동).
- **P1**: 상세 더보기 자동 펼침 + lazy 이미지 주소 고정 후 클립보드로 복사하는 **원클릭 북마클릿(`GEO 페이지 복사`)** 제공 및 [`diagnoseScrapeFailure`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/app/api/scrape/route.ts#L29-L37)의 느린 AI 호출 제거(즉시 폴백 UI 노출).
- **P2**: CDN 이미지 프록시 실패(올리브영 등) 시 부분 실패 안내 및 크롬 전체/노드 캡처 단축키 가이드 제공.

---

## 주제 2. AI 결과 데이터의 실효성 검증 및 채널별 한계

### 1) 측정 가능한 실제 가치 vs 검증되지 않은 주장 구분
- **측정 가능한 실제 가치 (Proven Value)**:
  1. **통이미지 텍스트의 HTML 테이블·리스트 변환 및 MD 공수 절감**: 통이미지(`JPG/PNG`) 안에 갇혀 있던 치수·소재·인증·세탁법·FAQ를 추출해 오픈마켓 에디터(스마트스토어·쿠팡·카페24)의 XSS 필터를 통과하는 100% 인라인 스타일 HTML([`generateInlineSemanticHtml`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/geo/generator.ts#L252-L347))로 즉시 만들어 주는 기능은 명백한 실무 생산성 도구다.
  2. **전통적 검색엔진(Googlebot, Naver Yeti) 텍스트 인덱싱**: 이미지 픽셀이던 스펙이 실제 DOM 텍스트(`<table>`, `<dl>`)로 노출되므로 일반 검색엔진의 스펙 키워드 매칭에는 물리적 효과가 있다.
- **검증되지 않은 주장 및 오도 위험 (Unverified / Misleading Claims)**:
  1. **`aria-label`이 AI 인용의 핵심 식별자라는 주장**: [`generator.ts:235-236`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/geo/generator.ts#L235-L236) 및 [`CodeExportPanel.tsx:297-306`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/CodeExportPanel.tsx#L297-L306)은 `<section aria-label="...">`을 *"생성형 AI가 정답 출처를 발췌·인용할 때 사용하는 핵심 식별값"*이라고 단정한다. 그러나 ChatGPT Search, Perplexity, Gemini의 웹 파서가 HTML 접근성 속성인 `aria-label`에 별도 인용 가중치를 둔다는 공식 근거는 없다(**추정**을 기정사실처럼 서술).
  2. **자기충족적(Self-fulfilling) 자체 GEO 점수 ([`src/lib/geo/scorer.ts`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/geo/scorer.ts#L204-L256))**:
     - [`calculateGeoScore`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/geo/scorer.ts#L204-L256)는 ① 항목 개수 6개 이상(24점, [`getTechnicalSpecScore`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/geo/scorer.ts#L6-L36)), ② 단위(`%`, `cm`, `g` 등) 또는 인증 키워드 3개 이상(23점, [`getLabEvidenceScore`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/geo/scorer.ts#L41-L113)), ③ FAQ 3개 + `'Q&A'`/`'문답'` 블록 제목(19점, [`getIntentQnaScore`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/geo/scorer.ts#L118-L135)), ④ `'비교'`/`'차별점'` 블록 제목 + 해시태그 3개(14점, [`getComparativeScore`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/geo/scorer.ts#L140-L157)), ⑤ `jsonLd` 객체 존재(9점) + 이미지 alt(5점)([`getMachineReadabilityScore`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/geo/scorer.ts#L162-L190))의 단순 규칙 합산이다.
     - 프롬프트([`SYSTEM_PROMPT`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/ai/route-helpers.ts#L159-L273))가 바로 이 구조로 출력하도록 지시하므로, AI가 생성한 TO-BE 결과물은 입력 품질과 무관하게 거의 항상 75~94점(A~S등급)을 받는다.
     - 심지어 오픈마켓(스마트스토어·쿠팡·11번가 등)은 판매자가 `<script type="application/ld+json">`을 넣을 수 없는데도, [`getMachineReadabilityScore`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/geo/scorer.ts#L168-L173)는 무조건 JSON-LD 점수(+9점)를 TO-BE 점수에 산입한다.
  3. **근거 없는 'AI 인용 가능성 %' 배지 ([`AiSearchSimulator.tsx:130-137`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/AiSearchSimulator.tsx#L130-L137))**:
     - `Math.min(98, Math.max(75, (data.geoScore?.totalScore || 78) + 8))` 수식으로 **최소 75%에서 최대 98%**라는 가공의 확률(%)을 상단 배지에 띄운다. 또한 [`AiSearchSimulator.tsx:226`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/AiSearchSimulator.tsx#L226)은 `"생성형 AI(SearchGPT / Perplexity) 답변 및 인용 근거"`라고 표기해, 가상 생성문(`simulatedScenarios`)을 실제 검색 결과나 보장된 인용 확률로 오해하게 만든다.
  4. **미세 환각(Micro-hallucination) 리스크**: 무신사 실측에서 원문 `"사이드 포켓"`이 `"캥거루형"`으로 과장된 것처럼, VLM이 이미지나 상투적 카테고리 표현에서 스펙을 부풀릴 위험이 있다. 전자상거래 상세페이지에서 잘못된 소재·인증·형태 표기는 표시광고법 위반 및 CS 사유가 된다.

### 2) `robots.txt` 및 WAF 실측 기반 채널별 GEO 효과 상한
| 채널 분류 | 대표 채널 | AI 크롤러 접근성 (`robots.txt` / WAF) | 온페이지 HTML 구조화의 실제 효과 상한 |
| :--- | :--- | :--- | :--- |
| **Tier A (완전 개방)** | 자사몰(카페24 등), 무신사, 29CM, 컬리, 11번가(`/products/`) | `OAI-SearchBot`, `PerplexityBot`, `Claude-SearchBot`, `Google-Extended`, `Googlebot` 모두 Allow | **높음 (전 채널 유효)**: ChatGPT·Perplexity·Claude·Google AI Overviews 모두 본문 시맨틱 표 직접 크롤링 가능 (자사몰은 JSON-LD 동적 연동까지 가능) |
| **Tier B (구글 한정 개방)** | 네이버 스마트스토어 | `GPTBot`, `OAI-SearchBot`, `PerplexityBot`, `ClaudeBot`, `Google-Extended` 전부 `Disallow: /`. **`Googlebot`·`StoreBot-Google`만 Allow** | **제한적 (Google·네이버 검색 한정)**: 상세 HTML을 아무리 고쳐도 **ChatGPT·Perplexity·Claude 직접 크롤링 인용률 상한은 0%**. Google 검색 스니펫/AI Overviews 및 네이버 쇼핑 검색에만 유효 |
| **Tier C (WAF 전면 차단)** | 쿠팡, 올리브영, G마켓 | Akamai / Cloudflare 403 챌린지 (G마켓은 `GPTBot`·`ClaudeBot`·`Google-Extended` Disallow 병행) | **매우 낮음 (내부 검색/제휴 봇 한정)**: 일반 AI 검색 봇의 직접 페이지 수집 불가(플랫폼별 비공개 제휴 여부는 **확인 필요**). 마켓 내부 검색 키워드 매칭 및 구매자 가독성 개선 효과로 한정 |

### 3) 단일 권고안: **「'인용 확률 %' 폐지 및 채널별 크롤러 도달 한계 고지 + 20개 상품 전후(A/B) 인용 실측 실험」**
- **UI/점수 교정**:
  1. [`AiSearchSimulator.tsx:130-137`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/AiSearchSimulator.tsx#L130-L137)의 `AI 인용 가능성 XX%` 배지를 즉시 삭제하고, 시뮬레이터 제목에 `[가상 시뮬레이션 예시]`를 명시한다.
  2. [`GeoScoreCard.tsx`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/GeoScoreCard.tsx)의 점수 명칭을 `"검색 인용 지수"`에서 **"상세페이지 데이터 구조화 완결성 점수"**로 바꾸고, 입력된 `targetUrl` 도메인에 따라 **채널별 AI 봇 접근성 배지**(예: `스마트스토어: Googlebot만 허용 · ChatGPT/Perplexity 봇 차단됨 — 외부 블로그/커뮤니티 확산 필수`)를 상단에 표시한다.
  3. 추출된 스펙 항목(`blocks[].items`)이 원문(`scrapedUrlContent`/`manualProductInfo`)에 부분 문자열로 존재하는지 대조해, 원문 텍스트에 없는 단어(이미지 추론 또는 환각 가능성)에는 `DataEditor`와 프리뷰에서 `[원문 대조 필요]` 배지를 표시한다.
- **최소 실험 설계 (Minimum Viable Experiment)**:
  - **표본**: AI 크롤러 허용 채널(자사몰/무신사/11번가) 상품 10개 + 차단 채널(스마트스토어) 상품 10개.
  - **절차**: 배포 전(통이미지 상태)과 인라인 시맨틱 HTML 배포 2주 후, 상품당 고정 질의 3개(① 브랜드+모델 스펙 확인 질의, ② 브랜드+인증/세탁/실사용 질의, ③ 비브랜드 카테고리 상황 질의)를 ChatGPT Search, Perplexity, Google 검색에 동일하게 입력.
  - **측정 지표**:
    1. `site:<상품URL> "<신규 테이블 내 고유 스펙 구절>"` 구글 색인 반영 여부(물리적 크롤링 검증).
    2. 질의 ①·②에서 정확한 수치 답변율 및 해당 상품 URL 출처 링크 인용률 변화(온페이지 구조화의 직접 효과 검증).
    3. 스마트스토어 대조군에서 ChatGPT/Perplexity 인용이 실제로 0건인지 확인(`robots.txt` 상한 검증).

### 4) 주제 2 우선순위 목록
- **P0**: [`AiSearchSimulator.tsx:130-137`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/AiSearchSimulator.tsx#L130-L137) 허위 `AI 인용 가능성 %` 배지 삭제 + `targetUrl` 도메인 기반 **채널별 AI 봇 허용/차단(`robots.txt`/WAF) 상태 알림 배지** 추가.
- **P1**: 추출 스펙(`blocks[].items`)과 입력 텍스트 간 어휘 매칭 검사로 미세 과장("캥거루형" 등) 항목에 `[팩트 검수 권장]` 하이라이트 표시 + 오픈마켓 도메인일 때 `scorer.ts`의 JSON-LD 배점(9점) 제외 또는 별도 표기.
- **P2**: 허용 채널 10개 vs 스마트스토어 10개 대상 배포 전후 2주 크롤링·인용 실측 실험 진행.

---

## 주제 3. 실무자·MD 관점의 UX 적합성 및 개선안

### 1) 주요 마찰 지점 (코드·화면 기준)
1. **산출물 우선순위 역전 (MD가 매일 쓰는 기능은 스크롤 아래 2·3번째 탭에 숨겨짐)**:
   - 상세페이지 실무자·MD가 이 툴을 여는 제1 목적은 **"스펙 표·FAQ가 정리된 백오피스용 HTML 코드를 복사해 에디터에 붙여넣는 것"**과 **"복사 전 오타·환각 스펙을 빠르게 고치는 것"**이다.
   - 그러나 현재 레이아웃([`GeneratorModePanel.tsx:91-152`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/generator/GeneratorModePanel.tsx#L91-L152))은 상단 우측 절반을 [`GeoScoreCard`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/GeoScoreCard.tsx#L94)(`h-[640px]`)와 [`AiSearchSimulator`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/AiSearchSimulator.tsx#L109)에 할애하고, 하단 [`ResultViewerSection`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/generator/ResultViewerSection.tsx#L60-L117)의 기본 탭도 읽기 전용인 `'preview'`([`useGeoPipeline.ts:250-251`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/hooks/useGeoPipeline.ts#L250-L251))다.
   - 심지어 `추출 데이터 직접 수정`([`DataEditor.tsx`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/DataEditor.tsx))에서 스펙 값을 고치면 프리뷰(`ProductDetailPreview.tsx`)와 동시에 볼 수 없어 탭을 계속 왕복해야 하며, `백오피스 복사용 코드`([`CodeExportPanel.tsx:212-255`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/CodeExportPanel.tsx#L212-L255)) 탭에는 **MD에게 복사하지 말라고 경고하는 `schema.jsonld.example` (420px 코드창)**이 버젓이 노출되어 혼란을 준다.
2. **체감 대기 시간 118초와 2-Pass 직렬 블로킹**:
   - 현재 `/api/extract/*` 라우트는 **Pass 1(팩트·스펙 블록 추출)**이 끝난 뒤 곧바로 서버 안에서 **Pass 2(`runCreativePass`: 가상 시뮬레이션 3건 + 마케팅 훅 + 외부 확산 시딩 초안)**까지 직렬 실행한 뒤에야 응답을 내려준다.
   - 이 118초 동안 사용자는 [`MultiInputPanel.tsx:814-825`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/MultiInputPanel.tsx#L814-L825)의 정적 텍스트만 쳐다봐야 한다(경과 초 표시 없음, 1/2단계 구분 없음). MD가 당장 필요한 **스펙 표·FAQ·백오피스 HTML은 Pass 1만으로 100% 완성**되는데도 부가 산출물(Pass 2) 때문에 대기 시간이 1.5~2배로 늘어난다.
3. **개발자·프롬프트 은어(Jargon) 범람**:
   - [`Header.tsx:180`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/Header.tsx#L180): `"AI 시맨틱 DOM & Schema.org 구조화 솔루션"`
   - [`MultiInputPanel.tsx:558, 916`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/MultiInputPanel.tsx#L558): `"🧩 4. 기존 퍼블리싱 DOM"`, `"배치 참고 DOM"`
   - [`AiSearchSimulator.tsx:27-28, 285, 292`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/AiSearchSimulator.tsx#L27-L28): `"Non-Branded Discovery"`, `"Zero-Fluff Fact Check"`, `"무손실 시맨틱 인덱싱"`, `"Structural Skepticism 적용"`
   - [`ProductDetailPreview.tsx:85, 399`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/ProductDetailPreview.tsx#L85): `"[GEO 인용 표준]"`, `"순수 비주얼 에셋 (Pure Visual Asset)"`
4. **초안(Draft) 강제 삭제 및 중복 UI**:
   - [`useGeoPipeline.ts:298-321`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/hooks/useGeoPipeline.ts#L298-L321): 생성 결과가 나오기 전에는 이미지와 수기 메모를 작성하다가 실수로 새로고침(`F5`)하면 **입력 중인 이미지와 메모를 전부 삭제**해 버린다.
   - AI 엔진 선택기가 [`Header.tsx:198`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/Header.tsx#L198), [`EngineTabBar.tsx:31`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/generator/EngineTabBar.tsx#L31), [`MultiInputPanel.tsx:841`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/MultiInputPanel.tsx#L841) **총 3곳에 중복 배치**되어 있고, `4. 기존 퍼블리싱 DOM` 입력란([`MultiInputPanel.tsx:547-596`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/MultiInputPanel.tsx#L547-L596))은 활용 빈도 대비 높이(`160px` + 설명문)를 항상 차지한다.
   - [`MultiInputPanel.tsx:178, 223, 835`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/MultiInputPanel.tsx#L178) 등 `text-zinc-400`/`text-zinc-500` 사용으로 라이트 모드 가독성(Lighthouse 대비 실패 25건)이 떨어진다.

### 2) 단일 권고안: **「MD 실무 워크플로우 중심 개편 (Pass 1 즉시 응답 + 프리뷰·인라인 편집·원클릭 HTML 복사 통합 + 실무 용어화)」**
1. **산출물 계층 재정렬 (MD 핵심 산출물 최상단 배치)**:
   - 생성 완료 시 가장 먼저 보이는 기본 뷰에서 **[추출 스펙/FAQ 인라인 편집 + 실시간 프리뷰 + 상단 고정 `원클릭 HTML 복사` CTA]**를 한 화면에서 해결하게 한다.
   - 개발자 전용 참고 자료인 `schema.jsonld.example`([`CodeExportPanel.tsx:212-255`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/CodeExportPanel.tsx#L212-L255))은 기본적으로 접어 두는 아코디언(`개발팀 전달용 JSON-LD 구조 보기`)으로 숨긴다.
2. **Pass 1 / Pass 2 분리로 체감 대기 시간 절반 단축**:
   - 1차 Pass(팩트·스펙 블록 추출)가 완료되면 **즉시 결과를 반환**해 MD가 스펙 검수 및 HTML 복사를 바로 시작할 수 있게 하고(체감 대기 118s → 약 50~65s로 단축 **추정**), 2차 Pass(시뮬레이션 질의·외부 확산 콘텐츠)는 백그라운드 후속 요청(또는 탭 클릭 시 온디맨드/자동 후속 호출)으로 채운다. 대기 중에는 경과 시간(초)과 실제 진행 단계(예: `1/3 이미지 슬라이싱 → 2/3 스펙 표 추출 → 3/3 시뮬레이션 생성`)를 표시한다.
3. **실무 친화적 한국어 용어 치환**:
   - `"기존 퍼블리싱 DOM"` → `"기존 상세페이지 HTML (배치 참고용 · 선택)"`(기본 접힘 처리)
   - `"AI 시맨틱 DOM & Schema.org 구조화"` → `"상세페이지 스펙 표 · FAQ 자동 제작 및 AI 검색 최적화"`
   - `"Non-Branded Discovery / Zero-Fluff Fact Check / Use-Case"` → `"1단계: 상황·고민 검색 / 2단계: 스펙·인증 검증 / 3단계: 실사용·관리 질문"`

### 3) 주제 3 우선순위 목록 (P0 / P1 / P2)
- **P0 (즉시 개선 — 적은 수정으로 마찰 대폭 제거)**:
  1. **프리뷰 상단 고정 `원클릭 백오피스 HTML 복사` 버튼 배치** 및 `CodeExportPanel`의 JSON-LD 영역 기본 접기(`details/summary` 아코디언).
  2. **화면 내 개발자 은어(DOM, Non-Branded Discovery, Structural Skepticism, Pure Visual Asset 등) 실무 한국어 전면 치환** 및 Lighthouse `color-contrast` 위반(`text-zinc-400` 등 25건) 일괄 수정(`text-zinc-600 dark:text-zinc-400`).
  3. **대기 화면 개선**: 실시간 경과 타이머(초) 표시 + 입력 패널의 `4. 기존 퍼블리싱 DOM` 기본 접힘(Accordion) 처리 + [`useGeoPipeline.ts:298-321`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/hooks/useGeoPipeline.ts#L298-L321)의 미생성 초안 강제 삭제 로직 제거(새로고침 시 작성 중이던 메모·이미지 유지).
- **P1 (핵심 워크플로우 단축)**:
  1. **Pass 1(스펙·HTML) 선(先)응답 + Pass 2(시뮬레이터·외부 확산) 비동기 후속 로드** 분리로 초기 결과 도달 시간 단축.
  2. **프리뷰(`ProductDetailPreview`)와 편집기(`DataEditor`) 통합**: 프리뷰 표에서 셀 클릭 시 바로 텍스트를 고칠 수 있게 하거나 좌우 분할(편집 ↔ 프리뷰) 제공.
  3. 중복된 3곳의 AI 엔진 선택기 중 [`Header.tsx`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/Header.tsx#L198) 드롭다운을 제거하고 작업 영역 내부로 단일화.
- **P2 (장기 사용성 보강)**:
  1. 동일 입력 재생성 3회 제한([`MAX_REGENERATIONS_PER_INPUT`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/hooks/useGeoPipeline.ts#L81)) 도달 시 전체 재생성 대신 2차 Pass(시뮬레이션·외부 시딩 문구)만 저비용으로 다시 뽑는 버튼 분리.
