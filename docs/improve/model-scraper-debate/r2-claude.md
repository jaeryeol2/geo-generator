# Round 2 (최종) - Claude 입장 (2026-10-23)

R1 주장보다 `verify-r1.md` 실측을 우선함. 새로 확인한 코드는 file:line으로 표기함.

---

## 주제 1 최종 권고: 전 용도 `gemini-3.8-flash` 단일. argon은 지금 도입하지 않음

- **thinkingBudget 리스크 해소.** 세 모델 모두 200 응답(verify A). 따라서 `.env`의 `GEMINI_MODEL=gemini-3.8-flash` 한 줄과 코드 기본값 문자열(`gemini/route.ts:134,150,175,247,265`, `diagnose.ts:44`, `reevaluate/route.ts:94`) 교체로 끝남. thinkingLevel로 바꿀 필요 없음.
- **argon은 지연 편차 때문에 탈락.** 입력 90~180토큰짜리 소형 프롬프트에서도 4.9s~61.4s, thinkingLevel low로 해도 66.6s, urlContext 41.1s가 나옴. 실제 요청은 이미지 여러 장에 긴 시스템 프롬프트, thinkingBudget 16000이 붙고 2-pass가 직렬로 돎. 이 조건에서 클라이언트 310s 예산(`api-fetch.ts:9`)을 넘길 꼬리 위험이 큼. 3.8-flash는 7~9s로 안정적임. R1의 "A/B 통과 시 diagnose 팩트 pass만 argon" 조건부안은 **철회**함. 편차가 줄었다는 실측이 다시 나오면 그때 재검토.
- **Gemini 측 "env 우선순위 역전 수정"안은 반대함. 근거는 코드.** 클라이언트는 `modelName`을 아예 보내지 않음. `VLMProviderConfig`에는 `providerId`만 있음(`types/product.d.ts:204-206`). hooks/providers/components 어디에도 `modelName` 전송이 없음. 우선순위를 뒤집어도 효과는 0이고, "UI에서 argon 선택"을 하려면 새 UI가 필요함. 지금 단계에선 YAGNI.
- 3.8-flash의 urlContext 지연(18.6s, 3.6은 10.6s)은 주제 2와 연결됨. 아래 P1-6 참고.

---

## 주제 2: 제품이 해야 할 일

### 정직한 범위 설정
실측 기준으로 URL 자동 수집이 되는 곳은 **자사몰과 버티컬몰**(무신사·29CM·컬리·11번가 일부, 2~5s 성공)임. **쿠팡·스마트스토어·올리브영·G마켓 4대 채널은 전부 실패**함. Gemini urlContext도 4곳 모두 `URL_RETRIEVAL_STATUS_ERROR`였음. Lightsail 데이터센터 IP에서는 더 나쁠 것으로 추정함. 결론은 이렇게 냄: **"URL 입력 = 보조 경로, 이미지 업로드 = 주 경로"**를 UI 문구와 동작에 그대로 반영함.

### UX
1. **차단 채널은 즉시 안내.** 차단 응답은 이미 0.7~1.4s에 옴. 남은 지연은 diagnose AI 호출임(P1-3에서 제거). 차단 판정이 나면 "이 채널은 자동 수집이 막혀 있습니다. 상세 이미지를 저장해 업로드하거나 본문을 붙여넣어 주세요"를 바로 보여줌. 도메인 하드코딩 차단 목록은 만들지 않음. 판정 결과로 충분하고, 채널 정책이 바뀌면 목록이 오히려 틀린 정보가 됨.
2. **"페이지 소스 붙여넣기" 경로 (권장, 최소 변경).** 사용자 브라우저는 봇 차단을 받지 않음. 사용자가 저장한 HTML이나 요소 검사로 복사한 outerHTML을 붙여넣으면, 서버가 `scrapeProductUrl`의 cheerio 파싱부(메타/JSON-LD/표/본문)를 그대로 돌려 Source B로 씀. 우리 서버가 대상 사이트에 접근하지 않으므로 우회 문제가 없음. 사용자 본인 세션의 열람 결과라는 점도 정당함. 파싱 함수는 이미 `$`를 받는 형태라 재사용 가능함. 기존 Source D(배치 참고 전용)와는 별개로, "Source B 대체 입력"이라는 걸 명시함. CSR 페이지에서 "소스 보기"에 본문이 없을 수 있으니, 안내는 "요소 검사 → 복사"로 함(사이트별 확인 필요).
3. **이미지 경로 (미션 핵심).** 스크래핑이 성공했거나 HTML을 붙여넣은 경우, 노이즈 제거된 본문의 `img`(`src`/`data-src`/`ec-data-src`/`data-original`)에서 세로가 긴 이미지 위주로 상위 N(≈10)개 URL을 수집함. SSRF 가드를 거치는 이미지 프록시(`fetchFollowingSafeRedirects` 재사용, `image/*`만 허용, 크기 상한)로 받아 `File`로 만들고, **기존 `sliceLongImage`→segments 경로를 그대로 탐**. 기본값은 opt-in 체크박스. CDN 이미지 호스트(pstatic 등)가 서버 요청을 허용하는지는 확인 필요. 막히면 업로드 안내로 넘어감.

### Gemini 쟁점 판정
- **P0-1 robot 버그: 합의.** 실측 확인됨(29CM·Apple). 다만 폴백 전용 버그임. headless가 성공하면 증상이 보이지 않으므로 **P1로 조정**함. 수정은 1줄이니 순위와 무관하게 바로 고침.
- **`form` 셀렉터: 양보함.** `button/input/select/textarea`가 이미 개별 셀렉터로 제거되므로 `form` 자체를 지워서 얻는 이득이 없고, 감싼 본문을 잃을 위험만 있음. 표본 검증 전이라도 제거 비용이 0이니 삭제함.
- **`[aria-hidden="true"]`·`.banner`: 보류(P2).** aria-hidden은 숨김 탭 패널뿐 아니라 캐러셀 복제본이나 장식 요소에도 쓰여서, 빼면 중복과 노이즈가 늘 수 있음. 카페24·고도몰 표본 3~4건으로 확인한 뒤 결정. `.banner`는 광고 래퍼가 더 흔할 것으로 추정해 유지. `l.length > 1` 필터는 1글자 값이 표 추출로 이미 잡히므로 P2.
- **P0-3 리소스 차단: P1로 하향하되 범위 수정.** 성공 경로가 이미 2~5s라 P0 근거(타임아웃 유발)가 실측과 맞지 않음. 메모리 목적으로는 유효함. 단 **`stylesheet` 차단은 반대**함. 레이아웃이 없으면 IntersectionObserver 기반 lazy 렌더와 스크롤 트리거가 동작하지 않을 수 있음. `image`/`media`/`font`만 차단함.
- **P0-4 UA/webdriver 은폐: 반대(채택 안 함).** (a) 효과 없음: 실측된 차단은 Akamai 403과 Cloudflare 관리형 챌린지였음. 이건 TLS·행동·IP 평판 기반이라 UA 3줄로 뚫리지 않을 가능성이 높음(추정, verify C 동일 의견). (b) 리스크: `navigator.webdriver` 위조와 `AutomationControlled` 비활성화는 사이트의 기술적 접근 통제를 의도적으로 피하는 행위임. 각 플랫폼 약관의 자동 수집 금지 조항 위반 소지가 있고, 국내법(정보통신망법상 접근 권한, DB제작자 권리 등) 쟁점이 생길 수 있음(구체적 판단은 확인 필요, 법무 검토 사항). B2B 툴이 고객사 계정이나 IP 평판을 걸 일이 아님. 사용자 브라우저 경유(위 UX 2·3)가 정공법임. 다만 기본 `HeadlessChrome` UA를 일반 Chrome UA로 맞추는 정도는 우회라기보다 호환성 문제라 중립이지만, 효과가 없으니 굳이 하지 않음.
- **Gemini P1-1 (apiKey/modelName 미전달): 절반만 맞음.** 스니펫 '없음' 버그는 합의함. 하지만 클라이언트 config에는 `apiKey`·`modelName` 필드 자체가 없고(`types/product.d.ts:204-206`), Gemini 추출 라우트도 env 키만 씀(`gemini/route.ts:222`). "UI 키 사용자 진단 실패"라는 시나리오는 현재 코드에 존재하지 않음. (루트 CLAUDE.md의 "UI 키 우선" 서술이 코드와 어긋나 있음. 문서 쪽 수정 대상.)
- **Gemini 지적 "Source B 있으면 직접 fetch 금지": 유효.** 챌린지 문구가 Source B로 들어가면 모델의 fetch 경로까지 막히는 증폭 버그로 이어짐. 근본 수정은 아래 P0-1(챌린지 판정)임.
- **폴백 생략·타임아웃 단축(Gemini P1-3), 요청별 BrowserContext(P2-1): 합의.**

### 최종 통합 목록

**P0**
1. **챌린지 페이지 거짓 성공** (실측: 올리브영·G마켓 327/447자가 "성공"). `renderWithHeadlessBrowser`가 HTTP 상태를 무시하고(`url-scraper.ts:249-259`), 판정 문구가 영어뿐임(`:759-781`).
   수정: (a) `response.status() >= 400`이면 `{ html: null, reason: 'blocked' }`을 반환하고 차단 메시지로 연결함. (b) 제목·본문 패턴에 `잠시만 기다리십시오`, `cf-chl`, `checking your browser`, `attention required`를 추가함. (c) 회귀 테스트 1개(한국어 챌린지 HTML → 실패)를 추가함.
2. **URL 경로 이미지 미전달** (미션 갭, 실측: 성공 사이트도 큰 이미지 14~25장). 수정 순서: alt 텍스트 치환(즉시) → 위 이미지 프록시 + slicer 재사용(opt-in).

**P1**
1. `fetchWithBypass`의 `robot`/`Captcha` 문자열 검사(`:335-341`)를 `isMeaningfulHtmlDocument`로 교체하고 테스트를 추가함.
2. "페이지 소스 붙여넣기 → Source B" 입력을 추가함(파싱부 재사용).
3. 실패 시 diagnose AI 호출을 제거하고 사유 코드별 정적 메시지로 대체함. 최소한 timeout 15s를 둠(`scrape/route.ts:29-37`). 스니펫 '없음' 버그도 함께 해소됨.
4. headless 개선(한 함수에서 처리): networkidle 타임아웃이 나도 DOM을 읽음, 짧은 스크롤, 자식 iframe `frame.content()` 병합, `image/media/font` 차단, 동시 탭 2개 제한, 최종 URL `assertSafePublicUrl(page.url())` 재검증, `newPage()`를 try 안으로 옮김.
5. 스펙 표 추출을 노이즈 제거 후 DOM에서 수행하고, `find`를 `children('th,td')`로 바꿈(`:645-680`). 푸터 사업자정보가 `[VERIFIED_SPEC]`으로 승격되는 문제를 차단함.
6. 폴백 정리: headless가 HTTP 응답을 받았는데 차단·비HTML이면 fetch를 생략함. fetch timeout 8s→5s. 스크래핑이 성공했고 본문이 충분하면 Gemini `urlContext`를 끄고 `responseMimeType` JSON 강제를 되살림(`gemini/route.ts:70-75`). 3.8-flash 기준 요청당 약 8s 절감 추정(verify A의 18.6s vs 8~9s).
7. `NOISE_SELECTORS`에서 `form`을 제거함.

**P2**
요청별 `createBrowserContext()`, 브라우저 유휴 종료/재시작, `aria-hidden`·`.banner`·`length>1` 표본 검증, 35,000자 컷을 줄 경계에서 자르기 + 서버측 `scrapedUrlContent` 상한, DNS 조회 timeout, `cleanHtmlToText` 재파싱 제거, `td` 홀수 열 처리, CLAUDE.md "UI 키 우선" 서술 정정.

### 이 단계에서 하지 않을 것
프록시 풀·스텔스 플러그인·CAPTCHA 솔버, 도메인별 전용 파서, 채널 공식 API 연동(오픈마켓 판매자 API는 판매자 본인 상품 한정이라 검토 가치는 있으나 별도 과제, 확인 필요).
