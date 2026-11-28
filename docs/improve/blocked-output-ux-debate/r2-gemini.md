# 라운드 2 최종 합의안 (Gemini 측): 차단 채널 대응 · 결과물 실효성 · 실무자/MD UX

---

## 주제 1. 차단 채널 대응 최종안

### 1) 입장 정리 (수용 vs 고수)
- **[Claude 수용] 기존 모달 안내문 즉시 수정(P0) 및 북마클릿 P1 배치**:
  - 현재 [`GeneratorModePanel.tsx:108-110`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/generator/GeneratorModePanel.tsx#L108-L110)이 *"본문 루트 `<div>` HTML을 3. 메모란에 붙여넣으라"*고 안내하는 것은 [`buildSourceCSection`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/ai/route-helpers.ts#L471-L482)에 정제·길이 상한이 없어 수십만 자 원시 HTML이 프롬프트로 직행하는 버그성 유도다. Claude 지적대로 **모달 안내문 교체와 `manualProductInfo` 길이 상한 적용을 최우선 P0**로 수용한다.
  - 북마클릿 또한 쿠팡·스마트스토어의 실제 사용자 브라우저 렌더 DOM 구조를 먼저 수동 확인한 뒤 `parseProductHtml`과 함께 **P1**로 묶는 Claude 안을 수용한다.
- **[Gemini 고수] 엔드포인트 형태 — 별도 라우트 신설 대신 기존 `POST /api/scrape`에 `rawHtml?: string` 확장**:
  - `/api/scrape/html` 별도 라우트를 만들면 인증·에러 포맷·클라이언트 호출 함수를 중복 작성해야 한다.
  - [`src/app/api/scrape/route.ts`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/app/api/scrape/route.ts#L10-L39)에서 요청 바디를 `{ url?: string; rawHtml?: string }`로 받고, `rawHtml`이 존재하면 [`obtainPageHtml`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/scraper/url-scraper.ts#L816-L829)과 [`diagnoseScrapeFailure`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/app/api/scrape/route.ts#L29-L37)만 건너뛰고 `parseProductHtml(rawHtml, url)`을 반환하는 것이 라우트·타입(`ScrapeResult`) 재사용 측면에서 가장 단순하다.

### 2) 세부 확정 사양
1. **엔드포인트 및 파서 (`POST /api/scrape` 확장 + `parseProductHtml`)**:
   - [`url-scraper.ts:915-963`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/scraper/url-scraper.ts#L915-L963)의 cheerio 파싱 구간을 `parseProductHtml(html: string, sourceUrl?: string): ScrapeResult`로 분리한다.
   - 정적 HTML 이미지 수집(`extractStaticDetailImageUrls`): `img[src|data-src|data-original|data-lazy-src]` 중 `https:` 스킴만 추출하되, `a[href]` 하위 배너 제외 및 명시된 `width/height < 600` 속성 필터링 후 최대 20장을 `detailImageUrls`로 반환한다. 진행자 실측(`verify-r1.md` A)에서 확인된 대로 이미지 URL만 확보되면 올리브영(7/7)·G마켓(5/5) 모두 기존 `/api/scrape/image`([`fetchPublicImage`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/scraper/image-fetch.ts#L31-L77))로 즉시 다운로드된다.
2. **동일 출처(Same-Origin) iframe 병합 (G마켓 대응)**:
   - 실측(`verify-r1.md` A)에서 G마켓 상세설명은 동일 출처 iframe(`item.gmarket.co.kr/Item/ItemDetailV2?...`) 내부에 존재한다.
   - 북마클릿 실행 시 `document.querySelectorAll('iframe')`을 순회하며 `try { const doc = f.contentDocument; if (doc?.body?.innerHTML) ... } catch {}`로 동일 출처 iframe의 `body.innerHTML`을 메인 DOM의 `<div data-inlined-iframe="true">`로 병합한 뒤 전체 `outerHTML`을 클립보드에 복사한다(교차 출처 iframe은 `catch`로 조용히 무시).
3. **크기 제한 (Size Limit)**:
   - 실측된 G마켓 전체 `outerHTML`(iframe 포함)이 **1.49MB**이므로, 서버(`/api/scrape`)의 `rawHtml` 허용 상한은 여유를 두어 **5MB (`5_000_000`자, 초과 시 `413 Payload Too Large`)**로 확정한다.
   - 아울러 `3. 수기 메모`(`manualProductInfo`)는 원시 HTML 오입력을 막기 위해 클라이언트·서버 양측([`parseExtractRequestBody`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/ai/route-helpers.ts#L622))에 **20,000자 상한**(Source D [`MAX_PUBLISHING_DOM_CHARS`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/ai/route-helpers.ts#L485)와 동일)을 추가한다.
4. **기존 스크래핑 실패 모달 문구 수정**:
   - [`GeneratorModePanel.tsx:108-110`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/generator/GeneratorModePanel.tsx#L108-L110)에서 *"루트 `<div>` HTML을 3. 메모에 붙여넣기"* 안내를 **즉시 삭제**한다.
   - P0에서는 *"① 상품 상세 캡처 이미지를 '1. 상세 이미지'에 업로드하고 핵심 스펙 텍스트만 '3. 메모'에 붙여넣기"*로 교체하고, P1 배포 시 *"② [차단 쇼핑몰 페이지 붙여넣기] 칸에 복사한 페이지 붙여넣기"*로 연결한다.

---

## 주제 2. AI 결과 데이터 실효성 최종안

### 1) 입장 정리 (수용 vs 고수)
- **[Claude 수용] AS-IS 수치 점수 전면 삭제 및 폴백 기본값 제거**:
  - R1에서 본인은 점수 명칭 변경만 제안했으나, Claude가 짚은 [`route-helpers.ts:138`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/ai/route-helpers.ts#L138)(프롬프트가 `asIsScore`를 25~50점, C/D등급으로 강제)과 [`route-helpers.ts:757, 767`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/ai/route-helpers.ts#L757)(파싱 실패 시 28점→94점 하드코딩), [`GeoScoreCard.tsx:57-58`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/GeoScoreCard.tsx#L57-L58)(폴백 92점/'S')은 명백한 측정 왜곡이다.
  - LLM이 임의 채점한 AS-IS 점수와 결정론적 규칙인 TO-BE 점수를 나란히 비교하는 것 자체가 무의미하므로 **AS-IS 수치 점수(`asIsScore`, `asIsGrade`)는 삭제**하고 정성 진단 텍스트(`asIsAnalysis`, `missingPoints`)만 남긴다.
- **[Claude 수용] 최소 실험에 서버 봇 접근 로그(Access Log) 및 사람 작성 질의 3개 포함**:
  - Google `site:` 색인 확인뿐 아니라 자사몰 서버 로그에서 `OAI-SearchBot`·`PerplexityBot`·`Claude-SearchBot`·`Googlebot` 실제 크롤링 여부를 전제 조건으로 확인하고, 툴 편향 방지를 위해 **상품당 질의 6개(3-Tier 생성 3개 + 사람 작성 3개) × 3회 반복**하는 실험 설계를 채택한다.
- **[Gemini 고수] 오픈마켓 도메인에서 `scorer.ts`의 JSON-LD 배점(9점) 제외 및 `aria-label` 과장 문구 삭제**:
  - 스마트스토어·쿠팡 등 판매자가 `<script type="application/ld+json">`을 삽입할 수 없는 도메인에서 [`getMachineReadabilityScore`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/geo/scorer.ts#L168-L173)가 JSON-LD 존재만으로 +9점을 주는 현행 로직은 교정해야 한다.
  - 또한 [`generator.ts:235-236`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/geo/generator.ts#L235-L236)과 [`CodeExportPanel.tsx:297-306`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/CodeExportPanel.tsx#L297-L306)의 *"aria-label이 생성형 AI 인용의 핵심 식별값"*이라는 미검증 단정 문구도 함께 제거한다.

### 2) 즉시 제거·라벨 변경할 오도 요소 (P0 확정)
1. **가공의 `AI 인용 가능성 %` 배지 삭제**: [`AiSearchSimulator.tsx:130-137`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/AiSearchSimulator.tsx#L130-L137)의 `Math.min(98, Math.max(75, totalScore + 8))` 계산식 및 상단 `%` 배지 완전 삭제.
2. **AS-IS 수치·등급 삭제 및 하드코딩 폴백 제거**:
   - [`route-helpers.ts:138`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/ai/route-helpers.ts#L138) 프롬프트의 `asIsScore (25-50)` 강제 지시 삭제.
   - [`route-helpers.ts:757, 767`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/ai/route-helpers.ts#L757) 기본값 `28`/`94` 및 [`GeoScoreCard.tsx:57-58`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/GeoScoreCard.tsx#L57-L58) `92`/`'S'` 폴백 제거.
   - 카드는 단일 **"상세페이지 구조화 체크리스트 점수"**로만 표시하고, 등급 라벨([`GeoScoreCard.tsx:19-30, 64-73`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/GeoScoreCard.tsx#L19-L30))에서 `"생성형 AI 최우선 인용"`·`"인용률"` 표현을 `"스펙·FAQ 구조화 충실도"`로 전면 교체.
3. **시뮬레이터 가상 예시 명시**: [`AiSearchSimulator.tsx:125-126, 226`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/AiSearchSimulator.tsx#L125-L126)에서 `"SearchGPT / Perplexity"` 실명 및 현재형 단정 서술을 제거하고 **`[가상 답변 예시 — 실제 AI 검색 호출 결과가 아닙니다]`** 고지 고정.
4. **`aria-label` 과장 문구 제거**: [`CodeExportPanel.tsx:297-306`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/CodeExportPanel.tsx#L297-L306) 및 [`generator.ts:235`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/geo/generator.ts#L235) 주석·UI에서 `aria-label` 인용 가중치 주장 삭제.
5. **채널별 크롤러 정책 고지 배지 (P0 포함)**:
   - `targetUrl` 도메인 매칭 정적 룩업 테이블 1개를 두어 결과 상단에 1줄 배지 노출:
     - **스마트스토어**: *"⚠️ 스마트스토어는 Googlebot만 허용하고 ChatGPT·Perplexity·Claude 봇을 차단합니다(robots.txt). 온페이지 효과는 구글·네이버 검색에 한정되며 AI 답변 인용에는 외부 콘텐츠 확산이 필수입니다."*
     - **쿠팡·올리브영·G마켓**: *"⚠️ 이 채널은 보안 정책(WAF)으로 외부 AI 검색봇 직접 접근이 제한됩니다. 상세페이지 가독성 및 마켓 내부 검색 개선 용도로 활용하세요."*
     - **자사몰·무신사·29CM·컬리·11번가**: *"✅ 주요 AI 검색 크롤러(OAI-SearchBot·PerplexityBot·Googlebot) 수집이 허용된 채널입니다."*

### 3) 최소 실험 설계 (최종)
- **사전 게이트 (에디터 호환성 실측)**: 스마트스토어(SmartEditor ONE)·쿠팡·카페24 에디터에 생성된 인라인 HTML을 붙여넣어 `<table>`·`<dl>`·인라인 스타일 보존 여부부터 즉시 검증.
- **본 실험**: 크롤 허용 채널(자사몰 우선, 무신사/11번가 포함) 상품 10~20개(적용군/대조군 절반) + 스마트스토어 5개(차단 대조군).
- **측정 프로토콜**: 배포 전 동결한 상품당 질의 6개(툴 생성 3 + 인간 작성 3)로 배포 전 1회 및 배포 후 4주간 주 1회(회당 3번 반복) ChatGPT Search·Perplexity·Google 검색 결과 기록.
- **4대 지표**: ① 서버 로그 AI 봇 크롤링 유무 + Google `site:` 신규 스펙 문구 색인 여부, ② 질의별 URL 인용·정확한 스펙 답변 빈도, ③ 생성물 20건의 원문 대비 팩트 정밀도(과장 건수 비율), ④ MD 1인당 상세페이지 제작 소요 시간 단축분.

---

## 주제 3. 실무자·MD UX 최종 통합 우선순위 (P0 / P1 / P2)

### 1) 입장 정리 (수용 vs 고수)
- **[Claude 수용 (`tech-stack.md` 규칙 유지)] 미생성 초안(Draft)의 새로고침 시 폐기 규칙 유지**:
  - R1에서 본인은 [`useGeoPipeline.ts:298-321`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/hooks/useGeoPipeline.ts#L298-L321)의 초안 삭제 로직 제거를 제안했으나, `.claude/rules/tech-stack.md`(Client-Side Session Persistence)에 명시된 설계 의도(*"생성 완료 전 새로고침 시 이미 중단된 인플라이트 요청의 불완전 초안을 남기지 않고 IndexedDB 이미지 블롭 고아 데이터를 정리해 초기 빈 화면으로 복귀시킨다"*)가 타당하므로 **기존 규칙을 유지**한다(R1 제안 철회).
- **[코드 확인 완료] 재생성 3회 제한 차감 시점**:
  - Claude R1에서 확인 필요로 남긴 재생성 횟수 차감 로직을 [`useGeoPipeline.ts:538-558`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/hooks/useGeoPipeline.ts#L538-L558)에서 검증한 결과, `setRegenCounts`는 `await provider.extract()`가 **성공한 직후에만 호출**되며 `catch` 블록(실패·타임아웃)에서는 차감되지 않는다. 따라서 로직 변경 없이 UI 안내 문구만 *"성공 기준 3회"*로 명확히 표기한다.
- **[상호 합의] 결과 화면 최상단에 '미리보기 + HTML 복사' 배치 & Pass 1 / Pass 2 분리(P1)**:
  - [`generator.ts`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/lib/geo/generator.ts)는 1차 팩트 추출 결과만으로 100% 생성되므로, 1차 완료 즉시 미리보기와 HTML 복사를 열어 체감 대기 시간(118s)을 반감시키는 데 완전 합의한다.

### 2) 통합 P0 / P1 / P2 로드맵

#### **P0: 코드 구조 변경 없이 오도 방지·용어 평이화·산출물 전면 배치 (즉시 배포)**
1. **결과 레이아웃 우선순위 역전 해소 (`GeneratorModePanel.tsx`, `ResultViewerSection.tsx`, `CodeExportPanel.tsx`)**:
   - 생성 완료 시 최상단에 **[결과 미리보기 + 상단 고정 `원클릭 백오피스 HTML 복사` CTA]**를 배치하고, `GeoScoreCard`·`AiSearchSimulator`는 하단 접이식(Accordion) 참고 섹션으로 이동.
   - `CodeExportPanel`의 `schema.jsonld.example` 코드창(420px)은 기본 접힘(`개발팀 전달용 JSON-LD 구조 보기`)으로 숨김.
2. **오도 지표 제거 및 채널 알림 적용 (주제 2 P0 결합)**:
   - `AI 인용 가능성 %` 배지 삭제, AS-IS 점수·등급 삭제(진단 텍스트만 유지), 92/94/'S' 폴백 제거, 시뮬레이터 `[가상 답변 예시]` 명시, 도메인별 크롤러 허용/차단 1줄 배지 표시.
3. **차단 모달 문구 교정 및 메모 길이 제한 (주제 1 P0 결합)**:
   - [`GeneratorModePanel.tsx:108-110`](file:///Users/user/Desktop/dev-tool/vscode/repository/geo-generator/src/components/generator/GeneratorModePanel.tsx#L108-L110)의 "루트 `<div>`를 3. 메모에 붙여넣기" 안내를 "전체 캡처 이미지 업로드 + 핵심 스펙만 메모 입력"으로 수정하고 `manualProductInfo` 20,000자 상한 적용.
4. **MD 친화적 한국어 용어 치환 및 입력 UI 정돈**:
   - 모드 탭(`ModeTabBar.tsx`): `"신규프로젝트 (진단하기) / 운영용 (최적화하기)"` → **`"기존 페이지 진단 + 제작" / "새 상세페이지 제작"`**.
   - 화면 용어: `"기존 퍼블리싱 DOM"` → `"기존 상세페이지 HTML (배치 참고용 · 선택)"`(기본 접힘), `"AI 시맨틱 DOM & Schema.org 구조화 솔루션"` → `"상세페이지 스펙 표 · FAQ 자동 생성기"`, 영어 배지(`Non-Branded Discovery`, `Zero-Fluff Fact Check`, `Structural Skepticism`, `Pure Visual Asset`)를 한국어 3단계 설명으로 교체.
   - 대기 화면에 **실시간 경과 초 타이머 + 예상 소요 안내(약 1~2분)** 추가.

#### **P1: 차단몰 오프라인 파싱 + 1차 결과 조기 표시 + 팩트 검수 워크플로우**
1. **차단 채널 HTML 붙여넣기 & 북마클릿 (주제 1 핵심)**:
   - `parseProductHtml` 분리 + `POST /api/scrape`의 `rawHtml`(5MB 상한) 지원 + 정적 이미지 URL 추출(`detailImageUrls`) + G마켓 동일 출처 iframe 병합 북마클릿 제공.
2. **Pass 1(스펙·HTML) 선응답 / Pass 2(시뮬레이션·외부 시딩) 후속 비동기 로드**:
   - Pass 1 완료 즉시 미리보기·데이터 편집·HTML 복사를 활성화해 체감 대기 시간을 ~50~60초대로 단축하고, Pass 2는 백그라운드 완료 시 채움.
3. **팩트 과장 검수 하이라이트 및 에디터 호환성 검증**:
   - 추출된 `blocks[].items` 중 원문 텍스트(`scrapedUrlContent`/`manualProductInfo`)에 없는 어휘(이미지 추론 또는 "캥거루형" 같은 과장 후보)에 `[원문 대조 권장]` 표시.
   - 스마트스토어·쿠팡·카페24 에디터 붙여넣기 호환성 실측 및 오픈마켓 도메인 JSON-LD 점수(9점) 제외.
4. **엔진 선택기 단순화**: 기본 Gemini 고정 및 헤더/패널에 중복된 4개 엔진 선택 UI를 `'고급 설정'` 내부 1곳으로 통합.

#### **P2: 접근성 완결 · 실측 실험 · 정밀 검수 고도화**
1. **Lighthouse `color-contrast` 실패 25건(`text-zinc-400` 등) 일괄 수정**(`text-zinc-600 dark:text-zinc-400`).
2. **생성 문구별 근거 출처(URL 텍스트 / 이미지 청크 번호 / 메모) 매핑 표시** 및 2차 Pass(시뮬레이션·시딩 문구) 단독 재생성 버튼 분리.
3. **자사몰·허용 채널 10~20개 대상 4주 크롤 로그·인용 실측 실험(주제 2 실험) 수행**.
