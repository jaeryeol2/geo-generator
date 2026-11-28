# [Round 1 - Gemini 측 입장문] Gemini 모델 선택 및 URL 스크래핑 아키텍처·성능 리뷰

---

## 주제 1: Gemini 모델 선택 — `gemini-4-argon` vs `gemini-3.8-flash`

### 1. 단일 권고안
> **권고: 기본 모델(`GEMINI_MODEL`)을 `gemini-3.8-flash`로 전환한다.**
> (단, 코드 내 환경변수 우선순위 버그를 함께 수정하여, 사용자가 UI에서 고난도 진단 건에 한해 `gemini-4-argon`을 수동 선택하거나 용도별로 분리할 수 있는 통로를 열어둔다.)

### 2. 코드 및 비용·지연 근거 (중립 평가)

1. **비용 대비 효용 (Zero-Cost 세대 업그레이드 vs 2.7배 비용 상승)**
   - 현재 기본값인 `gemini-3.6-flash`(`files/gemini-route.ts:134, 150, 175`, `files/diagnose.ts:44`)와 `gemini-3.8-flash`는 입·출력 단가가 완전히 동일하다(입력 $0.75/1M, 출력 $3.75/1M, 2027/1/1 이후 $1.50/$7.50). 즉 `gemini-3.6-flash`에 머물 이유는 전혀 없으며, `gemini-3.8-flash`로의 전환은 비용 증가 0원으로 최신 세대의 한국어 VLM OCR·JSON 스키마 준수율을 얻는 무결점(No-regret) 선택이다.
   - 반면 `gemini-4-argon`은 정가 기준 약 2.7배(12/1 이후 입력 $4.00/1M, 출력 $20.00/1M)다. 특히 이 프로젝트는 **사고(Thinking) 토큰 예산이 크게 설정**되어 있다:
     - 1차 추출 Pass(`callGeminiApi`, `files/gemini-route.ts:87-89`): `thinkingBudget: shouldDiagnose ? 16000 : 8000`
     - 2차 크리에이티브 Pass(`requestGeminiCreativePass`, `files/gemini-route.ts:190`): `thinkingBudget: 8000`
   - Gemini 과금 구조상 사고 토큰은 출력 토큰($10~$20/1M)으로 과금된다. 1회 생성당 최대 24,000 토큰의 사고 예산이 배정된 상태에서 플래그십 모델을 모든 호출에 기본 적용하면 실제 체감 비용 격차는 입력이 아닌 출력(사고) 토큰에서 크게 벌어진다.

2. **직렬 2-Pass 파이프라인의 지연 시간(Latency) 및 타임아웃 리스크**
   - `POST`(`files/gemini-route.ts:245-269`)는 `requestGemini`(1차 팩트 추출 + 다중 이미지 청크 입력 + `urlContext` 외부 URL 방문 + 최대 16,000 사고 토큰)가 끝난 뒤에야 `runCreativePass` → `requestGeminiCreativePass`(2차 시나리오/시딩 생성 + 8,000 사고 토큰)를 **직렬 호출**한다.
   - 라우트 전체 허용 시간은 `maxDuration = 310`(`files/gemini-route.ts:31`), `AI_REQUEST_TIMEOUT_MS = 300s`다.
   - `gemini-4-argon`과 같은 플래그십 추론 모델은 Flash 대비 TTFT(Time-To-First-Token)와 초당 토큰 생성 속도가 느리다. 고해상도 슬라이스 이미지 여러 장과 `urlContext` 도구 호출이 결합된 상태에서 2-Pass 모두 `gemini-4-argon`을 태우면 체감 대기 시간이 크게 늘어나며, 간헐적 503/429 재시도(`GEMINI_RETRY_STRATEGY`, `files/gemini-route.ts:39-48`)까지 겹칠 경우 타임아웃(300s) 근접 위험이 커진다.

3. **용도별 요구 수준 분석 (3개 호출 지점)**
   - **호출 1 — 스크래핑 실패 진단 (`diagnoseWithGemini`, `files/diagnose.ts:37-63`)**:
     - 실패 사유를 판매자 친화적인 한국어 2문장(`friendlyMessage`, `solution`) JSON으로 바꾸는 단순 작업이다. 이미 스크래핑 실패로 20~36초를 기다린 사용자에게 플래그십 모델의 추론 지연을 더할 이유가 전혀 없다. **`gemini-3.8-flash`가 절대적으로 적합**하다.
   - **호출 2 — 1차 팩트 추출 및 AS-IS 진단 (`callGeminiApi`, `files/gemini-route.ts:50-130`)**:
     - 이미지 OCR, 테이블/텍스트 정합성 판별(`isInputConsistent`), JSON 스키마 생성이 핵심이다.
     - 단, 한 가지 중요한 리스크 지점은 `usesUrlTool = Boolean(targetUrl)`일 때 API 행(hang) 버그 회피를 위해 `responseMimeType: 'application/json'`을 제거한다는 점이다(`files/gemini-route.ts:70, 75`). Constrained decoding 없이 순수 프롬프트 지시만으로 복잡한 JSON 스키마를 깨뜨리지 않고 출력해야 하므로, `gemini-3.8-flash`에서 `urlContext` 활성 시 JSON 파싱 실패율이 낮은지 확인이 필요하다(확인 필요).
   - **호출 3 — 2차 크리에이티브 Pass (`requestGeminiCreativePass`, `files/gemini-route.ts:169-212`) & 재평가 (`reevaluate`)**:
     - Tier 1(스펙 용어 절대 금지·원초적 상황 탐색) 규칙 준수와 `groundingFacts` 매핑을 수행한다. `responseMimeType: 'application/json'`이 강제되어 있고 1차 Pass가 정제한 구조화 데이터를 입력받으므로 `gemini-3.8-flash`(`thinkingBudget: 8000`)로 충분하다.

4. **코드상 함께 고쳐야 할 모델 선택/설정 이슈 2가지**
   - **환경변수 우선순위 역전 (`files/gemini-route.ts:150, 175`, `files/diagnose.ts:44`)**:
     - 현재 `process.env.GEMINI_MODEL?.trim() || modelName || 'gemini-3.6-flash'`로 작성되어 있어, `.env`에 `GEMINI_MODEL`이 정의되어 있으면 프론트엔드에서 넘긴 `parsed.modelName`이 무조건 무시된다. 또한 `diagnoseWithGemini`(`files/diagnose.ts:37-44`)는 아예 `params.modelName`을 인자로 받지도 않는다.
     - 기본값은 `gemini-3.8-flash`로 두되, `modelName || process.env.GEMINI_MODEL?.trim() || 'gemini-3.8-flash'` 순으로 바꾸면 평소에는 `gemini-3.8-flash`로 빠르고 저렴하게 운영하면서 까다로운 진단 건에만 UI에서 `gemini-4-argon`을 선택해 비교할 수 있다.
   - **`thinkingConfig` 파라미터 호환성 검증 (`files/gemini-route.ts:87-89, 190`)**:
     - 현재 코드는 `{ thinkingBudget: shouldDiagnose ? 16000 : 8000 }`를 전송한다. `gemini-3.8-flash` 및 `gemini-4-argon`의 REST API(`v1beta`)에서 기존의 정수형 `thinkingBudget`을 그대로 수용하는지, 아니면 문서화된 `thinkingLevel`(`LOW`/`MEDIUM`/`HIGH`)로 교체해야 하는지 실측 확인이 필수다(확인 필요).

---

## 주제 2: URL 스크래핑 범용성·코드 리뷰·성능 분석

### 1. 총평: 한국 커머스 상세페이지에서 "전방위적으로" 작동하는가?

**결론: 작동하지 않는다.** 현재 스크래퍼(`files/url-scraper.ts`)는 "단순 정적 HTML/SSR 페이지의 상단 메타데이터 및 기본 테이블 텍스트 수집기"로는 작동하지만, 프로젝트의 핵심 타깃인 **한국 주요 쇼핑몰(스마트스토어, 쿠팡, 11번가, G마켓, 카페24/고도몰, 올리브영, 무신사)** 및 프로젝트의 핵심 미션(**"통 이미지에 갇힌 상세 정보 구출"**) 관점에서는 구조적 공백이 크다.

1. **제품 미션과의 단절 (URL 경로에서 상세 이미지를 VLM에 전혀 넘기지 않음)**:
   - 한국 커머스 상세페이지의 핵심 스펙·인증·소구점 90% 이상은 본문 영역의 긴 `<img>`("통 이미지") 안에 래스터 픽셀로 들어 있다.
   - 그러나 `scrapeProductUrl`(`files/url-scraper.ts:831-840`)과 `cleanHtmlToText`(`files/html-text.ts:44-77`)는 오직 DOM 텍스트와 `<table>`/`<dl>`/JSON-LD만 추출하며, 본문 `<img>` URL은 단 하나도 수집하지 않는다(`isMeaningfulHtmlDocument`에서도 `img`를 제거함, `files/url-scraper.ts:120`).
   - `/api/scrape`를 호출하는 `scrapeUrlIfNeeded`(`files/pipeline-helpers.ts:42-43`) 역시 `scrapeData.extractedText` 문자열만 반환한다.
   - 더구나 Gemini/Claude의 직접 URL 도구(`urlContext`/`web_fetch`)가 켜져 있어도, `buildSourceBSection`(`files/route-helpers-sources.ts:22-25`)에서 스크래핑된 텍스트(`hasScrapedContent`)가 조금이라도 존재하면(예: 상품명+가격+배송안내 100자) **`"Do NOT fetch merely to double-check an already-complete Source B"`**라고 지시하여 모델의 직접 URL 확인조차 막는다.
   - 결과적으로 사용자가 이미지를 직접 업로드하지 않고 **URL만 입력하면 통 이미지 속 상세 정보는 파이프라인 어디에서도 읽히지 않는다.**

2. **한국 커머스 특화 구조 대응 부재**:
   - **WAF/봇 탐지**: 쿠팡(Akamai), 스마트스토어 등은 Headless Chrome 기본 시그니처(`HeadlessChrome` UA, `navigator.webdriver = true`) 및 AWS Lightsail 데이터센터 IP를 강력히 차단한다.
   - **Iframe 상세 본문**: G마켓, 옥션, 11번가, 레거시 자사몰은 상세설명을 별도 `<iframe>`으로 분리하는데, `renderWithHeadlessBrowser`(`files/url-scraper.ts:254`)는 메인 프레임만 읽고 `cleanHtmlToText`(`files/html-text.ts:8, 53`)는 `iframe` 태그를 아예 삭제한다.
   - **Lazy-load / 더보기 미작동**: 스크롤이나 "상세정보 더보기" 클릭 없이 `page.goto` 직후 DOM을 덤프(`files/url-scraper.ts:240-254`)하므로 IntersectionObserver 기반 지연 렌더링 영역이 비어 있다.

---

### 2. 우선순위별(P0 / P1 / P2) 문제 목록 및 최소 수정안

소수 내부 사용자가 쓰는 4GB/2vCPU 단일 VM 환경에 맞춰, 프록시 풀이나 무거운 분산 큐 같은 과잉 설계를 배제하고 **최소 코드 수정으로 최대 효과를 내는 순서**로 정리했다.

---

#### [P0] 즉각 수정이 필요한 치명적 버그 및 리소스 병목

##### P0-1. `fetchWithBypass`의 `'robot'` 문자열 검사 버그로 인한 정상 페이지 100% 오판 폐기
- **근거**: `files/url-scraper.ts:336-340` (`fetchWithBypass`)
  ```ts
  if (
    result.ok &&
    !result.html.includes('Captcha') &&
    !result.html.includes('robot') &&
    result.html.length > 500
  )
  ```
- **문제**: `result.html`은 `<head>`를 포함한 전체 HTML 원문이다. 정상적인 모든 쇼핑몰 페이지에는 SEO를 위해 `<meta name="robots" content="index, follow">`가 들어 있다. `'robots'.includes('robot')`은 항상 `true`이므로, Headless가 실패해 `fetchWithBypass`로 넘어온 **거의 모든 정상 웹페이지가 봇 차단으로 오판되어 버려진다.** 또한 "로봇청소기", "로봇완구" 상품 페이지도 무조건 실패한다.
- **최소 수정안**: `fetchWithBypass`의 허술한 `includes('Captcha')`/`includes('robot')` 조건을 제거하고, `renderWithHeadlessBrowser`와 동일하게 `isMeaningfulHtmlDocument(result.html)`(`files/url-scraper.ts:117`)로만 1차 통과시킨 뒤, 본문 추출 후 `isBotBlockedOrErrorPage(title, extractedText)`(`files/url-scraper.ts:842`)에서 제목·본문 기준으로 일원화해 판정한다.

##### P0-2. `cleanHtmlToText`의 `NOISE_SELECTORS`가 상품 본문(`form`, `[aria-hidden="true"]`, `.banner`)을 통째로 삭제하는 버그
- **근거**: `files/html-text.ts:3-36, 53` (`NOISE_SELECTORS`, `cleanHtmlToText`)
- **문제**:
  1. `'form'`(`files/html-text.ts:14`): 카페24, 고도몰, 메이크샵 등 한국 자사몰/레거시 쇼핑몰 상당수는 구매/장바구니 전송을 위해 상품 상세 상단(상품명, 판매가, 옵션, 요약 설명) 또는 본문 전체를 `<form name="frmProduct">` 등으로 감싼다. `$clean(NOISE_SELECTORS).remove()`가 실행되면 `<form>` 내부의 모든 텍스트가 증발한다.
  2. `'[aria-hidden="true"]'`(`files/html-text.ts:23`): 상세페이지의 탭 UI(상세정보 / 구매안내 / FAQ 탭)에서 초기 비활성 탭 패널은 `aria-hidden="true"` 속성을 가진다. 이를 일괄 삭제하면 숨겨진 탭의 스펙·FAQ·교환/보관 정보가 모두 날아간다.
  3. `'.banner'`(`files/html-text.ts:33`): 쇼핑몰에서 상품 특장점 섹션 래퍼 클래스로 `.banner`, `.product-banner` 등을 흔히 사용한다.
- **최소 수정안**: `NOISE_SELECTORS`에서 `'form'`, `'[aria-hidden="true"]'`, `'.banner'`를 즉시 제거한다(`button, input, select, textarea`는 이미 개별 셀렉터로 제거되고 있으므로 `form` 태그 자체를 지울 이유가 전혀 없다). 또한 `files/html-text.ts:70`의 `.filter((l) => l.length > 1)`은 표/목록에서 분리된 1글자 값(예: 등급 `1`, 사이즈 `S`)을 지우므로 `l.length > 0`으로 수정한다.

##### P0-3. Headless Browser가 모든 이미지·미디어·폰트를 다운로드하여 4GB VM 메모리 고갈 및 `networkidle2` 타임아웃 유발
- **근거**: `files/url-scraper.ts:227-265` (`renderWithHeadlessBrowser`)
- **문제**:
  - `renderWithHeadlessBrowser`는 최종적으로 `await page.content()`(HTML 문자열)만 사용한다(`files/url-scraper.ts:254`).
  - 그런데 Puppeteer가 페이지 내 수십 장의 대용량 상세 통 이미지(수십~수백 MB), 동영상, 웹폰트, 광고/트래커를 전부 다운로드·디코딩한다.
  - 이로 인해 ① 이미지 로딩이 끝날 때까지 `networkidle2`가 대기하다가 20초 타임아웃(`HEADLESS_NAV_TIMEOUT_MS`)으로 죽고, ② 4GB RAM 단일 VM에서 Chromium 렌더러 메모리가 급증한다.
- **최소 수정안**: `page.setRequestInterception(true)`를 켜고 불필요한 바이너리 리소스(`resourceType`이 `'image' | 'media' | 'font' | 'stylesheet'`이거나 알려진 트래커)를 즉시 `req.abort()` 처리한다. (단, 메인 문서 navigation 요청인 `req.isNavigationRequest() && req.frame() === page.mainFrame()`은 통과시켜야 `response.headers()['content-type']`의 `isBinaryContentType` 검사(`files/url-scraper.ts:249-252`)가 그대로 정상 작동한다.) 이 수정만으로도 렌더링 속도가 2~5배 빨라지고 메모리 사용량이 대폭 감소한다.

##### P0-4. Headless Browser의 기본 `HeadlessChrome` UA 노출 및 `navigator.webdriver` 미은폐
- **근거**: `files/url-scraper.ts:233-239` (`renderWithHeadlessBrowser`), `files/url-scraper.ts:169-184` (`getSharedBrowser`)
- **문제**: `fetchWithBypass`에는 일반 브라우저 헤더(`BROWSER_HEADERS`, `files/url-scraper.ts:28-54`)를 넣었으면서, 정작 주력인 `renderWithHeadlessBrowser`에는 `User-Agent` 설정이 없어 `HeadlessChrome/...` UA가 그대로 나가고 `navigator.webdriver === true`가 노출된다. 한국 커머스 WAF에서 가장 먼저 차단되는 원인이 된다.
- **최소 수정안**:
  - `getSharedBrowser`의 `args`에 `'--disable-blink-features=AutomationControlled'`를 추가한다.
  - `renderWithHeadlessBrowser`에서 `await page.setUserAgent(BROWSER_HEADERS[0]['User-Agent'])` 및 `await page.evaluateOnNewDocument(() => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); })`를 추가한다(외부 패키지 설치 없이 3줄로 가능).

---

#### [P1] 기능 결함, 보안(SSRF) 구멍, 최악 경로 지연 단축

##### P1-1. 스크래핑 실패 시 `diagnoseScrapeFailure`로 `rawHtmlSnippet`과 사용자 `apiKey`/`modelName`이 전달되지 않는 버그
- **근거**:
  1. `files/scrape-route.ts:33`은 `rawHtmlSnippet: result.extractedHtml`을 넘기지만, `files/url-scraper.ts:843-863`의 실패 반환 객체들에는 `extractedHtml` 프로퍼티가 빠져 있어 `files/diagnose.ts:25`의 `params.rawHtmlSnippet`은 **항상 `'없음'`**이 된다.
  2. `files/pipeline-helpers.ts:36-39`(`scrapeUrlIfNeeded`)는 `/api/scrape` 호출 시 `{ url, providerId: config?.providerId }`만 보내고 `apiKey: config?.apiKey`, `modelName: config?.modelName`을 누락한다. 서버 `.env`에 키가 없고 브라우저 UI 키만 입력한 사용자는 스크래핑 실패 AI 진단이 항상 실패한다.
- **최소 수정안**:
  - `files/url-scraper.ts:843, 855`의 실패 반환 객체에 `extractedHtml: extractedHtml.slice(0, 1000)`을 포함한다. (반대로 성공 시에는 클라이언트가 `extractedHtml`을 쓰지 않으므로 제거하거나 생략해 응답 페이로드를 줄일 수 있다.)
  - `files/pipeline-helpers.ts:36-39`에서 `apiKey: config?.apiKey, modelName: config?.modelName`을 함께 전송하고, `files/diagnose.ts:37-44`에서도 `params.modelName`을 반영한다.

##### P1-2. Headless Browser 내부 리다이렉트/서브리소스의 SSRF 방어 우회
- **근거**: `files/url-scraper.ts:220-225, 240` (`renderWithHeadlessBrowser`), `files/ssrf-guard.ts:111` (`assertSafePublicUrl`)
- **문제**: `fetchFollowingSafeRedirects`(`files/url-scraper.ts:288`)는 매 리다이렉트 홉마다 `assertSafePublicUrl`을 재검증하지만, `renderWithHeadlessBrowser`는 최초 `targetUrl`만 검사한다. 외부 공격자 페이지가 `302 Location: http://169.254.169.254/latest/meta-data/` 또는 `http://127.0.0.1:3010/...`으로 리다이렉트하거나 JS `fetch`/이미지로 내부망을 찌르면 SSRF 가드가 우회된다.
- **최소 수정안**: P0-3에서 `page.setRequestInterception(true)`를 켤 때, 요청 URL의 호스트네임이 IP 리터럴이거나 초기 검증된 도메인과 다른 도메인으로 이동(특히 메인 프레임 리다이렉트)할 경우 `assertSafePublicUrl(req.url())`을 거쳐 실패 시 `req.abort('accessdenied')` 처리한다.

##### P1-3. 최악 경로 지연(36~45초+) 및 무의미한 폴백 재시도 제거
- **근거**: `files/url-scraper.ts:10, 291, 746-757` (`obtainPageHtml`), `files/scrape-route.ts:28-37`
- **문제**:
  1. `renderWithHeadlessBrowser`가 `reason: 'non_html_content'`(바이너리 응답이거나 렌더링 후에도 텍스트 80자 미만인 빈 페이지/차단 페이지)로 실패했을 때도 `obtainPageHtml`(`files/url-scraper.ts:750`)이 무조건 `fetchWithBypass`를 또 실행한다. Headless(JS 실행)에서도 텍스트가 없던 페이지가 정적 `fetch`에서 성공할 확률은 사실상 없다.
  2. `HEADLESS_NAV_TIMEOUT_MS = 20000`(20초) + `fetchWithBypass` 2회×8초(16초) + `diagnoseScrapeFailure` AI 호출(3~8초) = 실패 1건당 **40초 내외**가 소요된다.
- **최소 수정안**:
  - `renderWithHeadlessBrowser`가 실제 HTTP 응답을 받았는데 `non_html_content`로 판정된 경우(`response`가 존재했고 바이너리이거나 403/503 차단 등), `fetchWithBypass`를 건너뛴다(`fetchWithBypass`는 브라우저 실행 불가 또는 네트워크/타임아웃 예외 시에만 폴백).
  - P0-3(이미지/폰트 차단) 적용 후 `HEADLESS_NAV_TIMEOUT_MS`를 `20000` → `12000`(12초)으로, `fetchFollowingSafeRedirects` 타임아웃을 `8000` → `5000`(5초)으로 단축한다.
  - `isBotBlockedOrErrorPage`나 `SsrfBlockedError`처럼 원인이 이미 명확하게 한국어 메시지로 확정된 실패(`files/url-scraper.ts:800, 817, 849, 860`)는 굳이 LLM(`diagnoseScrapeFailure`)을 또 호출해 수 초를 낭비하지 않고 즉시 해당 안내문을 반환하도록 분기한다.

##### P1-4. 한국 커머스의 Lazy-Load 및 동적 상세 영역 수집을 위한 경량 스크롤 트리거와 Iframe 텍스트 병합
- **근거**: `files/url-scraper.ts:240-258` (`renderWithHeadlessBrowser`), `files/html-text.ts:8`
- **문제**: 스크롤 전에는 마운트되지 않는 상세 스펙/하단 정보와 동일 오리진/서브프레임 내 상세설명이 전부 누락된다.
- **최소 수정안**:
  - `renderWithHeadlessBrowser`에서 `page.goto` 직후 약 300~500ms 예산으로 페이지를 하단까지 빠르게 스텝 스크롤(`window.scrollBy`)한 뒤 `page.content()`를 가져온다.
  - 메인 프레임 텍스트가 빈약하거나 하위 프레임(`page.frames()`)에 유의미한 HTML이 있는 경우(동일 상품 상세 iframe), 자식 프레임의 `frame.content()` 텍스트를 함께 수집한다.

---

#### [P2] 안정성·메모리·정확도 개선 사항

##### P2-1. 공유 브라우저(`sharedBrowserPromise`) 동시 탭 제한 및 쿠키 격리
- **근거**: `files/url-scraper.ts:156-202, 233` (`getSharedBrowser`, `browser.newPage()`)
- **문제**:
  - `browser.newPage()`는 기본 브라우저 컨텍스트를 공유하므로 이전 스크래핑 사이트의 쿠키/세션/봇 차단 상태가 다음 요청에 남는다.
  - 동시 요청 제한(Semaphore)이 없어 4GB/2vCPU VM에서 동시에 여러 요청이 들어오면 탭이 무제한 열려 OOM 위험이 있다.
- **최소 수정안**:
  - `browser.createBrowserContext()`(구 `createIncognitoBrowserContext`)로 요청별 격리 컨텍스트를 생성하고 `finally`에서 `context.close()`한다.
  - 모듈 레벨에 단순 카운터/큐(동시 실행 탭 최대 2개)와 유휴 타이머(예: 5분간 요청 없으면 `browser.close()` 후 `sharedBrowserPromise = null` 초기화)를 둔다.

##### P2-2. `cleanHtmlToText`의 불필요한 전체 DOM 재파싱 및 미사용 `cleanHtml` 생성 제거
- **근거**: `files/html-text.ts:51, 73-74`
- **문제**: `const $clean = cheerio.load($.html())`로 수 메가바이트짜리 DOM을 직렬화 후 다시 파싱하고, 사용되지도 않는 `cleanHtml`을 만들기 위해 또 `$body.html()`을 직렬화한다.
- **최소 수정안**: `url-scraper.ts:833-840`에서 `extractMetadata`, `extractJsonLdSpecs`, `extractTableSpecs`, `summarizeExistingJsonLd`를 모두 마친 뒤 마지막에 `cleanHtmlToText($)`를 호출하고 있으므로, `cleanHtmlToText`가 굳이 `$.html()`을 복제할 필요 없이 원본 `$`를 직접 변형(in-place)하거나 필요시에만 복제하도록 바꿔 메모리와 CPU를 절약한다.

##### P2-3. 테이블 파싱(`pairSequentialCells`)의 홀수 열 누락 및 `isBotBlockedOrErrorPage` 패턴 보강
- **근거**: `files/url-scraper.ts:627-631` (`pairSequentialCells`), `files/url-scraper.ts:759-781` (`isBotBlockedOrErrorPage`)
- **문제**:
  - `pairSequentialCells`는 `td`-`td` 쌍을 `cells.length % 2 === 0`일 때만 매칭하여 3열 테이블(`항목 | 값 | 비고`)을 놓친다.
  - `isBotBlockedOrErrorPage`에 Cloudflare(`'attention required'`, `'cf-chl'`, `'checking your browser'`) 및 스마트스토어/쿠팡의 대표 차단 문구(`'서비스 접속이 일시적으로 제한'`, `'잠시 후 다시 시도'`)가 일부 빠져 있다.
- **최소 수정안**: `isBotBlockedOrErrorPage`의 차단 타이틀/문구 세트를 보강하고, 2열 `td` 매칭 시 불필요한 빈 셀 필터링 후에도 안전하게 키-값을 추출하도록 다듬는다.

##### P2-4. (중기 아키텍처 제안) URL 전용 입력 시 상세 본문 대표 이미지 자동 추출 또는 `urlContext` 조건 완화
- **근거**: `files/route-helpers-sources.ts:22-25` (`buildSourceBSection`)
- **문제**: 앞서 지적했듯 URL만 입력했을 때 스크래핑 텍스트가 200~300자(상품명+가격+배송비)만 나와도 `hasScrapedContent = true`가 되어 Gemini/Claude의 직접 URL 도구 호출조차 억제되고, 정작 상세 통 이미지 속 스펙은 전혀 추출되지 않는다.
- **최소 수정안**:
  - 단기: `buildSourceBSection`(`files/route-helpers-sources.ts:22`)에서 `scrapedUrlContent`가 충분히 길거나 `[VERIFIED_SPEC]`이 풍부할 때만 직접 fetch를 억제하고, 본문이 빈약할 때는 모델이 `urlContext`/`web_fetch`를 적극 활용하도록 조건을 조정한다.
  - 중기: 사용자가 이미지 업로드 없이 URL만 입력했고 본문 텍스트가 기준치 이하인 경우, 상세 영역(`#prdDetail`, `.se-main-container`, `.product-detail` 등) 내 주요 `<img>` URL 상위 N개를 추출하여 VLM 입력으로 연결하는 방안을 검토할 가치가 있다.
