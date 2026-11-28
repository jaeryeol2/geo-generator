# Round 1 - Claude 입장 (2026-10-23)

근거는 live 소스 기준 (`files/` 사본과 줄 번호 동일). 실측 안 한 외부 사실은 "확인 필요", 코드 근거 없는 판단은 "추정".

---

## 주제 1: Gemini 모델 선택

### 권고: 전 용도 `gemini-3.8-flash` 단일. `gemini-4-argon`은 A/B 통과 시에만 "diagnose 모드 팩트 pass" 한 곳에 한정 도입.

근거:
1. **3.6-flash → 3.8-flash는 같은 가격대 drop-in 업그레이드** (브리프 표: 단가 동일). 비용 변화 0, 같은 Flash 계열이라 지연 특성도 유사할 것(추정). 바꾸지 않을 이유가 없음.
2. **비용은 이 규모에서 결정 요인 아님 - 솔직히 인정.** 요청당 입력 ~30k 토큰(Source B 최대 35,000자 + 이미지 + 시스템 프롬프트), 출력+사고 ~10-20k 토큰 가정(추정)하면 12/1 이후 정가 기준 argon ≈ $0.5/요청, 3.8-flash ≈ $0.2/요청 수준. 소수 내부 사용자 하루 수십 건이면 월 수십 달러 차이. 그래서 argon 반대 근거는 비용이 아니라 아래 3·4번.
3. **지연/타임아웃 여유.** 팩트 pass는 `thinkingBudget: shouldDiagnose ? 16000 : 8000` (`gemini/route.ts:87-89`)에 `urlContext` 도구 호출까지 붙고, 그 뒤 크리에이티브 pass가 직렬로 이어짐 (`route.ts:245-269`). 둘 다 `AI_REQUEST_TIMEOUT_MS` 300s (`route-helpers` timeouts:6) 안에 들어와야 하고, 클라이언트 `internalApiFetch` 310s (`lib/http/api-fetch.ts:9`)는 **두 pass 합산**을 감싼다. 플래그십 추론 모델이 Flash보다 느리다면(확인 필요 - 실측 필요) 팩트 pass 하나가 수십~백수십 초를 쓰고 크리에이티브 pass가 남은 예산에서 잘릴 위험이 커짐.
4. **작업 성격.** 팩트 pass의 본질은 한국어 상세 이미지 OCR + 리터럴 추출 + 스키마 채우기. 추론 깊이가 품질을 좌우하는 구간은 diagnose 모드의 AS-IS/TO-BE 판단 정도. 크리에이티브 pass(temp 0.9 카피), `diagnose.ts`(실패 안내문 1-2문장), `reevaluate`에 argon은 명백한 과잉.

### 전환 전 반드시 확인할 것 (코드가 깨질 수 있는 지점)
- **`thinkingBudget` 수용 여부 (확인 필요, 최우선).** 코드 3곳이 `thinkingConfig.thinkingBudget` 사용 (`route.ts:88`, `route.ts:190`). 문서가 `thinking_level`만 설명한다면, 4/3.8에서 400으로 거부되면 **fail-fast 정책상 모든 Gemini 추출이 즉시 실패**. 받아지더라도 무시/근사 처리일 수 있음. 실측으로 (a) 200 응답 여부 (b) `usageMetadata`의 thoughts 토큰이 budget을 따르는지 확인. 거부되면 `thinkingLevel: 'medium'|'high'`로 교체하는 2줄 수정.
- **temperature 0.2 (확인 필요).** 이전 세대(Gemini 3) 문서는 기본 temperature 1.0 유지를 권하고 낮은 값에서 반복/품질 저하 가능성을 경고했던 것으로 기억 - 4/3.8 문서에 같은 경고가 있는지 확인 필요. 있다면 `FACT_EXTRACTION_TEMPERATURE` 0.2는 재검토 대상.
- **`GEMINI_MODEL` env가 UI `modelName`보다 우선** (`route.ts:149-150`, `:174-175`, `diagnose.ts:44`, `reevaluate/route.ts:94`). env 하나가 4개 용도를 전부 결정 → argon을 env에 넣는 순간 실패 안내문·재평가까지 argon. 용도별 분리를 하려면 코드 변경 필요(아래).

### argon 도입 조건 (선택)
- 한국 커머스 상세 10건 내외(이미지 위주 5 + URL 위주 5)로 3.8-flash vs argon diagnose 팩트 pass 비교: 스펙 누락/환각 수, `geoAudit` 근거 정확도, 총 지연 p95.
- 유의미한 차이가 있을 때만 `GEMINI_DIAGNOSE_MODEL` 같은 env 하나 추가해 `shouldDiagnose === true`인 팩트 pass에만 적용. 그 외 경로는 3.8-flash 고정. 차이 없으면 도입 안 함.

---

## 주제 2: URL 스크래핑 범용성 / 버그 / 성능

### 결론 요약
"전방위 적용"은 **아님**. (1) 폴백 경로는 흔한 HTML에서 사실상 항상 거부되는 버그가 있고, (2) 1차 경로(headless)는 `networkidle2` 타임아웃 시 렌더된 DOM을 버리며, (3) iframe 상세·lazy-load 상세를 못 가져오고, (4) 무엇보다 **URL 경로는 상세 이미지를 VLM에 전혀 넘기지 않아** 제품 미션("이미지에 갇힌 텍스트")과 정면으로 어긋남. Claude/Gemini는 모델 자체 fetch로 일부 보완되지만 그 fetch도 이미지 속 텍스트를 읽는다는 보장은 없음(확인 필요).

### P0

**P0-1. `fetchWithBypass` 수용 조건이 정상 페이지를 거부** (`url-scraper.ts:335-341`)
```ts
result.ok && !result.html.includes('Captcha') && !result.html.includes('robot') && result.html.length > 500
```
- raw HTML 전체에 대한 대소문자 구분 부분 문자열 검사. `<meta name="robots" content="index,follow">`, `robots.txt` 언급, 인라인 JS 번들의 `robot` 문자열이 있으면 **정상 상품 페이지도 탈락**. robots 메타는 SEO 신경 쓰는 커머스/자사몰에 매우 흔함(사이트별 비율은 확인 필요, 하지만 매칭 자체는 결정적).
- 두 UA 프로필이 같은 HTML을 받으면 둘 다 탈락 → `obtainPageHtml`이 `html: null` (`:750-756`) → "렌더링 실패" 422.
- 반대로 `'Captcha'`는 대문자 C만 잡아 소문자 `captcha` 챌린지 페이지는 통과. 오탐·미탐 동시.
- 복합 효과: 무거운 한국 커머스 페이지에서 headless가 `networkidle2` 20s를 못 채우면(P1-1) 폴백으로 오는데, 폴백이 이 버그로 거의 다 떨어짐. Chromium이 없는 로컬 환경에선 모든 스크래핑이 이 경로.
- 테스트 없음 (`url-scraper.test.ts`에 `fetchWithBypass`/`robot` 케이스 0건).
- **최소 수정**: 문자열 검사 삭제, `result.ok && isMeaningfulHtmlDocument(result.html)`로 교체. 봇 차단 판정은 이미 파싱 후 `isBotBlockedOrErrorPage` (`:842`)가 담당하므로 중복 제거가 곧 수정. `<meta name="robots">` 포함 HTML이 통과하는 테스트 1개 추가 (`fetchWithBypass` export 또는 `obtainPageHtml` 경유 mock).

**P0-2. URL 모드에서 상세 이미지가 VLM에 도달하지 않음 (미션 갭)**
- `cleanHtmlToText`는 `img`를 텍스트로 바꾸지 않고 버림 (alt 포함) (`html-text.ts:53-65`). `ScrapeResult`에 이미지 목록 필드 자체가 없음 (`url-scraper.ts:17-26`).
- 클라이언트는 `extractedText`만 사용 (`pipeline-helpers.ts:42-43`), `extractedHtml`은 버려짐. 추출 요청 `segments`는 업로드 이미지에서만 생성 (`prepareSegments`, `pipeline-helpers.ts:60-77`).
- 한국 커머스 상세(스마트스토어/쿠팡/카페24 등)는 본문 대부분이 통 이미지라는 게 이 프로젝트 전제 → URL만 넣으면 **제목/가격/고시정보 표 정도만 남고 핵심 스펙은 손실**. diagnose 모드의 AS-IS 진단 근거도 빈약해짐.
- Gemini `urlContext`/Claude `web_fetch`가 페이지 내 이미지를 따라가 OCR하는지는 확인 필요 (추정: HTML 텍스트만 가져옴). 이걸 근거로 "보완된다"고 가정하면 안 됨.
- **최소 수정 (2단계, 과잉 설계 회피)**:
  1. 즉시: `cleanHtmlToText`에서 `img[alt]`의 alt를 텍스트로 치환(1-2줄). 효과는 작지만 비용 0.
  2. 다음: 스크래퍼가 노이즈 제거된 본문의 `img`에서 `src`/`data-src`/`ec-data-src`/`data-original` 수집 → 절대 URL·중복 제거·상위 N(예: 10)개를 `detailImageUrls`로 반환. 클라이언트는 SSRF 가드를 거치는 프록시 라우트(`/api/scrape/image`, `fetchFollowingSafeRedirects` 재사용, content-type `image/*` 및 크기 상한 검사)로 받아 `File`로 만들고 **기존 `sliceLongImage` → segments 경로를 그대로 재사용**. 새 파이프라인 불필요. 기본은 opt-in 체크박스("URL 상세 이미지 N장 포함")로 비용/지연 통제.
  - 대안: Gemini `fileData.fileUri`에 외부 http URL 직접 전달 가능 여부 확인 필요 - 된다면 Gemini 한정으로 더 간단하지만 엔진별 분기가 생김.

### P1

**P1-1. `networkidle2` 타임아웃 시 렌더된 DOM을 통째로 버림** (`url-scraper.ts:240-243`, `:260-261`)
- `page.goto`가 20s 안에 networkidle2를 못 채우면 throw → catch → `navigation_failed`. 이미 상품 정보가 다 그려졌어도 `page.content()`를 안 읽음. 주석(`:211-218`)이 networkidle0 문제를 언급했지만 networkidle2도 폴링·광고·채팅 위젯 많은 국내 커머스에서 못 채울 수 있음(추정).
- **최소 수정**: `waitUntil: 'domcontentloaded'`로 이동 후 `page.waitForNetworkIdle({ idleTime: 500, timeout: 8000 }).catch(() => {})`, 이어서 `page.content()`. 또는 기존 goto 유지하되 `TimeoutError`면 content를 읽고 계속.

**P1-2. lazy-load / iframe 상세 미수집**
- 스크롤 없음, 뷰포트 1280x1600 고정 (`:238`). 스크롤 시 API로 불러오는 상세 블록은 DOM에 없음. (단 `data-src` 속성만 있는 lazy 이미지는 DOM에 존재하므로 P0-2의 URL 수집에는 스크롤 없이도 대부분 충분할 것 - 추정.)
- `page.content()`는 메인 프레임만 직렬화. 상세를 iframe에 넣는 몰(11번가·G마켓/옥션 계열로 알려짐 - 확인 필요)은 본문이 통째로 빠짐. 게다가 `iframe`은 노이즈 셀렉터로 제거(`html-text.ts:8`)되고 `isMeaningfulHtmlDocument`에서도 제외(`url-scraper.ts:120`) → 상세가 없어도 주변 텍스트 80자만 넘으면 "성공"으로 통과, 실패가 드러나지 않음.
- **최소 수정**: `page.content()` 후 `page.frames()`의 자식 프레임 중 `about:blank`/광고 도메인이 아닌 것의 `frame.content()`(CDP라 cross-origin도 읽힘)를 `<section data-frame-src>`로 이어 붙여 cheerio에 넘김. 짧은 자동 스크롤(최대 ~3s, `window.scrollBy` 루프) 1회 추가. P1-1과 합쳐 렌더 함수 하나 수정.

**P1-3. 스펙 표 추출이 노이즈 제거 전 DOM 전체에서 실행 → 푸터/추천상품 데이터가 `[VERIFIED_SPEC]`로 승격** (`url-scraper.ts:835`, `extractTableSpecs` `:645-680`)
- `cleanHtmlToText`는 복제 DOM에서 노이즈를 지우지만, `extractTableSpecs($)`는 원본 `$`의 모든 `tr`/`dl`을 읽음. 국내 몰 푸터의 사업자정보 표(상호/대표자/사업자등록번호/고객센터), 추천상품 가격 표, 리뷰 표가 "VERIFIED_GROUND_TRUTH_SPECS (DO NOT CLAIM MISSING)" (`:738`) 블록으로 들어감 → 모델에 강한 오염 신호.
- `$(tr).find('th, td')`는 중첩 테이블의 하위 셀까지 수집 → 레이아웃용 table을 쓰는 레거시 몰에서 키/값이 어긋난 쌍 생성 (`:651-653`).
- `mergeUniqueSpecs`는 키 기준 first-wins (`:711-714`) → 추천상품의 "용량" 같은 키가 먼저 나오면 본 상품 값을 가림.
- **최소 수정**: `NOISE_SELECTORS`를 export해 스펙 추출 전에 같은 제거 적용(또는 `cleanHtmlToText`가 정리된 `$clean`을 반환하도록 해 재사용), `find` → `children('th, td')`. 스펙 개수 상한(예: 80) 추가.

**P1-4. 실패 진단 AI 호출이 크리티컬 패스에 최대 300s** (`scrape/route.ts:29-37`, `diagnose.ts:46`)
- `diagnoseScrapeFailure`는 `aiProviderFetch`(timeout 300s, retry 0)를 씀. 실패 안내문 1-2문장에 300s 예산은 과함.
- Claude/Gemini는 스크래핑 실패해도 생성이 계속되는데 (`useGeoPipeline.ts:165-167`), 그 앞에서 이 AI 호출을 **동기 대기** → 순수 낭비 지연. 안내문은 `newUrlScrapeError`로 배너에만 쓰임.
- `GEMINI_MODEL`을 argon으로 바꾸면 이 호출도 argon (주제 1 연결).
- **최소 수정**: diagnose 호출에 짧은 timeout(예: 10-15s) 지정. 더 단순하게는 실패 사유가 이미 코드로 분류돼 있으므로(`non_html_content`/봇 차단/본문 없음/SSRF) 정적 메시지 맵으로 대체하고 AI 호출 삭제도 검토 가치 있음.

**P1-5. 동시성·메모리 무제한** (`getSharedBrowser` `:164-202`, `renderWithHeadlessBrowser` `:233`)
- 탭 동시 수 제한 없음. 두 모드 패널 × 사용자 수만큼 탭이 동시에 열림. 무거운 커머스 페이지 탭 하나가 수백 MB일 수 있어(추정) 4GB VM에서 Next 서버와 함께 OOM 위험.
- 이미지/폰트/미디어를 전부 다운로드 (request interception 없음) → 대역폭·메모리·networkidle 도달 시간 모두 악화. 텍스트 추출엔 불필요(이미지 URL은 DOM 속성으로 남음).
- 브라우저 재시작 정책 없음 → 장기 가동 시 Chromium 메모리 누적 가능(추정). (docker-compose `init: true`라 좀비 프로세스는 해결됨.)
- **최소 수정**: 모듈 레벨 카운터+대기열로 동시 탭 2개 제한(10줄 내외). `page.setRequestInterception(true)` 후 `image`/`media`/`font` 요청 abort. 재시작은 P2(N회 사용 후 close).

### P2

- **P2-1. headless 경로 최종 URL 미검증 (SSRF)** (`:220-225` 주석이 인정한 잔여 위험). 공격 페이지가 JS/메타 리프레시로 `http://169.254.169.254/...`나 내부 서비스로 이동하면 그 내용이 `page.content()`로 스크래핑 결과에 실려 반환됨. 로그인 사용자 한정이라 P2지만 수정은 2줄: `page.content()` 전에 `await assertSafePublicUrl(page.url())`. (Lightsail IMDSv1 허용 여부 확인 필요.) DNS 조회 시점과 실제 연결 시점이 분리된 rebinding TOCTOU도 남아 있음(현 단계에선 수용 가능).
- **P2-2. `browser.newPage()`가 try 밖** (`:233`). 브라우저가 connected 체크 직후 죽으면 예외가 `scrapeProductUrl` 최상위 catch(`:880`)로 가서 **폴백 fetch를 건너뜀**. try 안으로 이동.
- **P2-3. 오해 유발 에러 메시지.** Cloudflare 등 챌린지 페이지는 본문이 80자 미만이라 `isMeaningfulHtmlDocument`에서 `non_html_content`로 분류 (`:255-256`) → 사용자에겐 "이미지·파일 형태의 응답" (`:817-818`). 실제 원인(봇 차단)과 다름. 판정 순서를 바꾸거나 메시지 일반화.
- **P2-4. 진단 스니펫 항상 '없음'.** 실패 반환(`:843-862`)에 `extractedHtml`이 없는데 라우트는 `result.extractedHtml`을 스니펫으로 전달 (`scrape/route.ts:33`) → `diagnose.ts:25`에서 항상 '없음'. P1-4에서 AI 호출을 없애면 자연 해소.
- **P2-5. 35,000자 컷.** `slice(0, 35000)`이 줄 중간을 자름 (`html-text.ts:72`), 스펙 블록은 컷 밖이라 실제 Source B 길이는 상한 없음, 표 텍스트가 스펙 블록과 본문에 중복 → 토큰 낭비. 서버도 클라이언트가 보낸 `scrapedUrlContent` 길이를 검증 안 함 (`route-helpers.ts:391`). 마지막 개행 위치에서 자르기 + 서버측 상한 1줄.
- **P2-6. 노이즈 셀렉터 과삭제 가능성 (확인 필요).** `form`/`select`/`button` 제거 (`html-text.ts:14-18`) → 레거시 PHP 몰(고도몰 등)이 상품정보 영역을 `<form>`으로 감싸는 경우 상품명·가격·옵션 블록 소실 가능(추정). `[aria-hidden="true"]` 제거로 숨김 탭 패널(상품정보제공고시 탭 등) 소실 가능. `<article><header><h1>` 구조면 상품명 제거(og:title로 일부 보완). 실제 몰 3-4곳 샘플로 확인 후 조정.
- **P2-7. 봇 차단 판정 목록이 좁음** (`isBotBlockedOrErrorPage` `:759-781`). 네이버/쿠팡 실제 차단 페이지 문구 반영 여부 확인 필요. 실측 샘플이 생길 때마다 문구 추가하는 정도로 충분.
- **P2-8. DNS 조회 timeout 없음** (`ssrf-guard.ts:149`). OS resolver 지연이 그대로 전파. 낮은 우선순위.

### 지연 최악 경로 계산 (코드 상수 기준)
| 단계 | 상한 |
|---|---|
| SSRF DNS 조회 | 무제한 (P2-8) |
| headless `goto` networkidle2 | 20s (+ newPage/content는 timeout 없음) |
| `fetchWithBypass` | UA 2종 × (최대 6 hop × 8s) = **96s** |
| `diagnoseScrapeFailure` | **300s** |
| 합계 | ~416s |

- 클라이언트 `internalApiFetch` 310s가 먼저 끊음 → 사용자는 5분 대기 후 일반 타임아웃 에러. `maxDuration = 120` (`scrape/route.ts:9`)은 Vercel 등 플랫폼용이며 Docker `next start`에선 강제되지 않을 것(추정, 확인 필요).
- 현실적 실패 경로(무거운 페이지 + 봇 차단): 20s + 8s×2 + diagnose 수 초 ≈ 40s, 그 뒤 Claude/Gemini는 추출로 계속 진행 → 추출 300s 예산이 별도로 시작.
- P1-1 + P1-4 + P0-1 수정 시 최악 경로 ≈ 8s(DOM) + 8s(idle) + 16s + 15s ≈ 50s 이내로 수렴.

### 부수 관찰 (주제 1·2 교차)
- Gemini 라우트는 스크래핑 성공 여부와 무관하게 URL이 있으면 항상 `urlContext`를 켜고 그 결과 `responseMimeType`을 항상 끔 (`gemini/route.ts:70-75`, `:99-101`). 프롬프트는 "Source B가 불완전할 때만 fetch"라고 지시(`route-helpers` sources:22-25)하지만 JSON 강제가 빠지는 비용은 매 URL 요청에 발생. P0-2로 Source B 품질이 오르면 "스크래핑 성공 시 도구 끄기"로 JSON 강제를 되살리는 선택지가 생김 - 모델 교체 실측 때 같이 비교 권장.

### 수정 우선순위 요약
1. P0-1 (1줄 + 테스트) - 즉시.
2. P1-1/P1-2/P1-5 - `renderWithHeadlessBrowser` 한 함수 수정으로 묶어서.
3. P1-3, P1-4 - 각각 소규모.
4. P0-2 - alt 치환은 즉시, 이미지 URL→segments는 별도 작업으로 (가장 큰 효과, 가장 큰 변경).
5. P2 - 기회 될 때.
