# [Round 2 - Gemini 최종 입장문] 실측 데이터 기반 최종 권고 및 수정 우선순위 합의

---

## 주제 1: Gemini 모델 선택 최종 권고

### 1. 최종 권고안
> **전 용도(`callGeminiApi` 팩트 추출, `requestGeminiCreativePass` 크리에이티브, `diagnose`, `reevaluate`) 모두 `gemini-3.8-flash` 단일 모델로 통일한다.**
> Round 1에서 가능성을 열어두었던 `gemini-4-argon`의 수동 선택 및 Claude가 제안했던 `diagnose` 모드 팩트 Pass 한정 도입안은 **현시점에서 전면 보류(도입하지 않음)**한다.

### 2. 실측(`verify-r1.md`) 기반 근거 및 `gemini-4-argon` 지연 편차 분석
1. **`gemini-4-argon`의 극심한 Tail Latency 편차 (4.9s ~ 66.6s)**:
   - 실측 결과 입력 90~180 토큰에 불과한 초소형 프롬프트에서도 `gemini-4-argon`은 `thinkingBudget: 8000` 기준 **4.9s / 12.9s / 61.4s / 4.9s**(최대 12.5배 편차), `thinkingLevel: low`에서도 **66.6s**, `urlContext` 사용 시 **41.1s**를 기록했다.
   - 반면 `gemini-3.8-flash`는 동일 조건에서 **7.4s ~ 9.3s**로 편차가 거의 없고, `thinkingLevel: low`에서는 **3.0s**로 수렴했다.
   - 실제 프로덕션 파이프라인(`files/gemini-route.ts:245-269`)은 다중 슬라이스 이미지 + 최대 35,000자 텍스트 + `urlContext`가 결합된 1차 Pass(`thinkingBudget: 16000`)와 2차 크리에이티브 Pass(`thinkingBudget: 8000`)를 **직렬 실행**하며, 두 Pass의 합산 시간이 클라이언트 `internalApiFetch` 타임아웃(**310s**)과 서버 `AI_REQUEST_TIMEOUT_MS`(**300s**) 안에 들어와야 한다.
   - 소형 프롬프트에서조차 60초 이상 튀는 `gemini-4-argon`의 추론 지연 스파이크가 대용량 멀티모달 입력이나 429/503 재시도(`GEMINI_RETRY_STRATEGY`, `files/gemini-route.ts:39-48`)와 겹치면 300s 타임아웃 실패로 직결된다.
2. **`thinkingBudget` 호환성 확인 완료 및 추가 최적화**:
   - 실측에서 세 모델 모두 기존 코드의 정수형 `thinkingBudget`을 400 에러 없이 정상 수용하고 JSON 파싱도 100% 성공함이 확인되었다.
   - 따라서 `.env`와 기본 폴백(`files/gemini-route.ts:134, 150, 175`, `files/diagnose.ts:44`)을 `gemini-3.8-flash`로 즉시 교체하되, `process.env.GEMINI_MODEL`이 요청 파라미터 `modelName`을 무조건 덮어쓰는 순서만 `modelName || process.env.GEMINI_MODEL?.trim() || 'gemini-3.8-flash'`로 바로잡는다.

---

## 주제 2: 한국 주요 커머스 4곳 차단 실측에 따른 제품 전략 및 최종 P0/P1/P2

### 1. 쿠팡·스마트스토어·올리브영·G마켓 전면 실패에 대한 제품 해법
가정용 회선에서조차 **쿠팡(403), 스마트스토어(429), 올리브영(403 챌린지), G마켓(403 챌린지)** 4대 채널이 모두 막혔고, Gemini `urlContext` 직접 호출 역시 4곳 모두 `URL_RETRIEVAL_STATUS_ERROR`로 실패했다. 데이터센터 IP(AWS Lightsail)에서는 차단율이 더 높다. 소수 내부 사용자용 단일 VM에서 유료 레지덴셜 프록시나 스텔스 우회를 구축하는 것은 과잉 설계이자 약관 리스크가 크므로, 제품은 다음 **2가지 원칙**으로 대응해야 한다.

1. **차단된 메이저 몰: "1~2초 내 즉각 실패 판정(Fail-Fast) + 오탐(False Positive) 원천 차단 + 이미지/텍스트 입력 유도"**
   - 가장 치명적인 문제는 못 긁어오는 것 자체가 아니라, **올리브영·G마켓처럼 Cloudflare 403 챌린지 문구(327~447자)를 정상 본문으로 오판해 AI에 넘기고(`hasScrapedContent = true`), 그 결과 모델의 직접 확인조차 막으며 엉터리 결과를 생성하는 것**이다.
   - 403/429/503 응답과 한국어 챌린지 페이지를 1~2초 안에 즉시 `success: false`로 판정하고, 느린 `fetchWithBypass` 폴백이나 `diagnoseScrapeFailure` AI 호출 없이 **"해당 쇼핑몰(스마트스토어·쿠팡·올리브영·G마켓 등)은 보안 정책상 URL 자동 수집이 차단됩니다. 상세페이지 캡처 이미지 업로드 또는 텍스트 붙여넣기를 이용해 주세요"**라고 즉시 안내해야 한다.
2. **열려 있는 쇼핑몰(무신사·29CM·컬리·11번가·자사몰): "본문 상세 이미지(`<img>`) 구출"**
   - 실측에서 무신사(4.6s), 29CM(4.7s), 컬리(3.6s), 11번가 B(2.5s)는 빠르게 성공했지만, 정작 핵심 정보는 본문의 큰 상세 이미지(7~25장) 안에 들어 있다. 스크래핑이 성공하는 사이트에서는 본문 `<img>`를 추출해 기존 이미지 슬라이싱→VLM 파이프라인에 태워야 제품 미션("통 이미지 텍스트 구조화")이 달성된다.

---

### 2. Round 1 Gemini 항목에 대한 명시적 양보(Concede) 및 방어(Defend), Claude 항목 대조

- **[철회 (Concede)] Gemini R1 P0-4 (Headless UA 및 `navigator.webdriver` 은폐)**:
  - `verify-r1.md`의 지적을 전폭 수용해 **철회**한다. Akamai(쿠팡), 네이버(429), Cloudflare Turnstile(올리브영·G마켓)은 TLS 핑거프린트·IP 평판·JS 챌린지 기반이므로 UA/webdriver 3줄 수정으로 뚫리지 않는다.
- **[양보/하향 (Concede)] Gemini R1 P0-3 (이미지·폰트·미디어 리소스 차단)**:
  - 실측에서 정상 사이트 5곳이 리소스 차단 없이도 **2.2~4.7s** 만에 완료되었다. 속도 병목은 정상 사이트의 리소스 로딩이 아니라 **실패 경로(11번가 A의 20.6s 타임아웃 + 폴백 + AI 진단)**에 있었다. 따라서 **P0에서 P2(4GB VM 메모리 절약용 보조 수단)로 하향**한다.
- **[등급 하향 수용 + 기술적 방어 (Defend as P2)] Gemini R1 P0-2 (`NOISE_SELECTORS`의 `'form'`, `'[aria-hidden="true"]'`, `'.banner'`)**:
  - 실측된 사이트들에서 본문 추출이 잘 되었으므로 **P0에서 P2로 하향**하는 데 동의한다.
  - 단, **제거해야 한다는 기술적 근거는 유지(방어)**한다. 첫째, `files/html-text.ts:15-18`에서 이미 `button, input, select, textarea`를 개별 삭제하므로 `<form>` 래퍼 자체를 지울 실익이 전혀 없고 카페24/고도몰 레거시 스킨에서 본문 증발 위험만 만든다. 둘째, 아래 **Claude의 P1-3(`extractTableSpecs` 실행 전 노이즈 셀렉터 선적용)**을 도입할 때 `NOISE_SELECTORS`에 `'form'`과 `'[aria-hidden="true"]'`가 그대로 남아 있으면, **비활성 탭 패널(`aria-hidden="true"`)이나 `<form>` 안에 위치한 상품정보제공고시 `<table>`/`<dl>`까지 스펙 추출 전에 통째로 삭제되는 부작용**이 발생한다. 따라서 스펙 추출 전 노이즈 제거를 공유할 때 이 두 셀렉터는 반드시 제외해야 한다.
- **[Claude R1 항목에 대한 동의 및 이견]**:
  - **전폭 동의**:
    - **Claude P1-3 (`extractTableSpecs`가 노이즈 제거 전 원본 DOM 전체와 중첩 `find('th, td')`를 읽어 푸터/추천상품 표가 `[VERIFIED_SPEC]`을 오염)**: 실측(11번가 B 스펙 86개 추출)과 정확히 부합하는 핵심 결함이다.
    - **Claude P1-1 (`networkidle2` 타임아웃 시 렌더된 DOM 폐기)** 및 **P1-4 (`diagnoseScrapeFailure` AI 호출 제거 및 정적 메시지 대체)**: 실패 경로 지연을 줄이는 가장 확실한 방법이다. AI 진단 호출을 걷어내면 내 R1 P1-1(`rawHtmlSnippet`/`apiKey` 누락 버그)도 별도 수정 없이 함께 해소된다.
    - **Claude P0-2 (URL 상세 이미지 추출 → 기존 `sliceLongImage` 파이프라인 재사용)**: 내 R1 총평/P2-4와 동일한 문제의식이며, Claude의 2단계 수정안(`img[alt]` 즉시 치환 + SSRF 프록시를 통한 `sliceLongImage` 재사용)이 최소 수정 원칙에 가장 부합한다.
  - **부분 조정**:
    - 양측 모두 R1에서 P0-1로 꼽았던 `fetchWithBypass`의 `!result.html.includes('robot')` 버그는 실측(29CM, Apple)에서 실재가 입증되었으나, Headless가 먼저 성공하면 드러나지 않는 **폴백 전용 버그**임이 확인되었다(1줄 수정이므로 P0에 포함하되, 실측에서 드러난 **403 한국어 챌린지 성공 오탐**을 최우선 P0-1로 배치).

---

### 3. 최종 병합 우선순위 (P0 / P1 / P2) 및 최소 수정안

#### [P0] 오탐 차단 및 핵심 미션 갭 해소 (즉시 수정)

1. **P0-1. [신규/최우선] HTTP 403/429/503 상태코드 미검사 및 한국어 Cloudflare 챌린지 성공 오탐 수정**
   - **근거**: `files/url-scraper.ts:240-258` (`renderWithHeadlessBrowser`), `files/url-scraper.ts:759-781` (`isBotBlockedOrErrorPage`)
   - **문제**: 올리브영(327자)·G마켓(447자)이 HTTP 403과 함께 반환한 한국어 Cloudflare 챌린지(`"잠시만 기다리십시오…"`)를 Headless가 정상 HTML로 통과시키고, `isBotBlockedOrErrorPage`도 영문 `'just a moment'`만 검사해 **성공(`success: true`)으로 둔갑**시킨다.
   - **최소 수정**:
     - `renderWithHeadlessBrowser`에서 `response.status() >= 400`이면 즉시 `{ html: null, reason: 'bot_blocked' }`(또는 상태코드 전달)로 반환하고, 이 경우 `obtainPageHtml`(`files/url-scraper.ts:747-750`)에서 **무의미한 `fetchWithBypass` 폴백을 건너뛴다.**
     - `isBotBlockedOrErrorPage`에 `'잠시만 기다리십시오'`, `'잠시만 기다려'`, `'cf-browser-verification'`, `'cf-chl'`, `'attention required'`, `'접근이 제한'`, `'보안 확인'`을 추가한다.
2. **P0-2. `fetchWithBypass`의 `'robot'`/`'Captcha'` 원문 문자열 검사 제거**
   - **근거**: `files/url-scraper.ts:336-340`
   - **문제**: 실측된 29CM·Apple처럼 `<meta name="robots">` 등이 포함된 정상 HTML이 폴백 경로에서 100% 폐기된다.
   - **최소 수정**: `includes('Captcha')`/`includes('robot')` 조건을 삭제하고 `result.ok && isMeaningfulHtmlDocument(result.html)`로 통일(봇 차단 판정은 파싱 후 `isBotBlockedOrErrorPage`에 일임).
3. **P0-3. URL 경로에서 본문 상세 이미지(`<img>`)가 VLM에 전달되지 않는 미션 갭 해소**
   - **근거**: `files/html-text.ts:53-65`, `files/url-scraper.ts:831-840`, `files/pipeline-helpers.ts:42-77`
   - **최소 수정 (Claude 2단계 안 채택)**:
     - **1단계(즉시)**: `cleanHtmlToText`에서 `img` 제거 전 의미 있는 `alt` 텍스트를 본문에 보존.
     - **2단계(단기)**: 노이즈가 제거된 상세 영역에서 주요 `<img>` URL(`src`/`data-src`/`data-original`/`ec-data-src`) 상위 N개를 `detailImageUrls`로 반환하고, 클라이언트에서 SSRF 가드가 적용된 이미지 fetch를 거쳐 기존 `sliceLongImage` → VLM `segments` 파이프라인에 연결(Opt-in 토글 제공).

#### [P1] 스펙 오염 방지, 실패 경로 지연 단축, 동시성 보호

1. **P1-1. `extractTableSpecs` 노이즈 선제거 및 직계 셀(`children`) 한정 (Claude P1-3)**
   - **근거**: `files/url-scraper.ts:645-680, 835`, `files/html-text.ts:3-36`
   - **최소 수정**: `cleanHtmlToText`의 노이즈 제거(단, `'form'`과 `'[aria-hidden="true"]'`는 제외)를 `extractTableSpecs($)` 실행 **전**에 먼저 수행하고, `$(tr).find('th, td')`를 `$(tr).children('th, td')`로 변경하며, 추출 스펙 수 상한(예: 60~80개)을 둔다.
2. **P1-2. 실패 경로 지연 단축 (`networkidle2` 타임아웃 완화 + `diagnoseScrapeFailure` 정적 메시지 전환)**
   - **근거**: `files/url-scraper.ts:240-243`, `files/scrape-route.ts:28-37`, `files/diagnose.ts:46`
   - **최소 수정**:
     - `page.goto`를 `waitUntil: 'domcontentloaded'`(timeout 10s) + 짧은 `waitForNetworkIdle({ timeout: 5000 }).catch(() => {})`로 바꾼 뒤 타임아웃이 나도 이미 렌더링된 `page.content()`를 읽도록 수정(실측 11번가 A 같은 20.6s 블로킹 해소).
     - 실패 사유(`bot_blocked`, `non_html_content`, `ssrf`, `empty_body`)가 이미 코드로 명확히 분류되므로 최대 300s 예산을 쓰는 `diagnoseScrapeFailure` AI 호출을 제거(또는 5s 타임아웃 제한)하고 즉각적인 정적 한국어 가이드 문구를 반환.
3. **P1-3. 자식 `iframe` 상세 본문 병합 및 경량 스크롤 (양측 공통)**
   - **근거**: `files/url-scraper.ts:254`, `files/html-text.ts:8`
   - **최소 수정**: `page.goto` 후 짧은 스크롤(`window.scrollBy`)을 1회 수행하고, `page.frames()` 중 광고/빈 프레임이 아닌 자식 프레임(11번가 등 상세 iframe)의 `frame.content()`를 본문에 병합.
4. **P1-4. 4GB VM 보호를 위한 공유 브라우저 동시 탭 제한(Semaphore = 2) 및 `newPage()` 예외 처리**
   - **근거**: `files/url-scraper.ts:233`
   - **최소 수정**: `browser.newPage()`를 `try` 블록 안으로 옮겨 브라우저 크래시 시에도 `fetchWithBypass` 폴백이 동작하게 하고, 모듈 레벨 세마포어로 동시 실행 탭을 최대 2개로 제한.

#### [P2] 코드 위생 및 보안 잔여 리스크 정리

1. **P2-1. Headless 최종 URL SSRF 재검증**: `page.content()` 직전에 `await assertSafePublicUrl(page.url())` 1줄을 추가해 JS/메타 리프레시를 통한 내부망(IMDS 등) 접근 차단(`files/url-scraper.ts:254`).
2. **P2-2. `NOISE_SELECTORS` 정밀화 및 DOM 이중 파싱 제거**: `files/html-text.ts:14, 23, 33, 51`에서 `'form'`, `'[aria-hidden="true"]'`, `'.banner'`를 제거하고, `cheerio.load($.html())` 재파싱 대신 원본 `$`를 재활용.
3. **P2-3. 35,000자 텍스트 컷 개선 및 서버 상한 검증**: `files/html-text.ts:72`에서 줄 중간이 아닌 개행 단위로 자르고, `files/route-helpers.ts:391`에서 서버 측 `scrapedUrlContent` 길이 상한 적용.
4. **P2-4. 불필요한 미디어/폰트 요청 차단**: 메모리 압박이 확인될 경우 `page.setRequestInterception(true)`로 `media`/`font` 요청만 가볍게 차단(이미지는 P0-3 상세 이미지 URL 수집과 충돌하지 않도록 DOM 속성만 읽거나 선택적 차단).
