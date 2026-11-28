# 토론 결론: Gemini 모델 선택 + URL 스크래핑 범용성/성능 (2026-10-23)

참가: Gemini 4 Argon(agy) × Claude Opus 5.5(서브에이전트), 진행·실측 검증: Claude 메인 세션. 원문: `model-scraper-debate/` (`brief.md`, `r1-*.md`, `verify-r1.md`, `r2-*.md`).

## 주제 1: Gemini 모델 → `gemini-3.8-flash` 단일 (양측 합의)
- 3.6-flash와 단가 동일(입력 $0.75/출력 $3.75, 2027-01-01부터 $1.50/$7.50) → 비용 0 세대 업그레이드.
- `gemini-4-argon` 미도입. 정가 2.7배보다 **지연 편차**가 결정 근거: 소형 프롬프트 실측 4.9~66.6s(3.8-flash 7.4~9.3s). 2-pass 직렬 + 310s 클라이언트 한도에서 tail latency가 타임아웃으로 직결.
- 실측으로 `thinkingBudget`을 세 모델 모두 수용 확인 → 교체는 `.env` `GEMINI_MODEL`과 코드 기본값 문자열(`gemini/route.ts` 4곳, `diagnose.ts`, `reevaluate/route.ts`)만.
- 기각: Gemini의 "`GEMINI_MODEL` env > UI `modelName` 우선순위 뒤집기". 클라이언트 `VLMProviderConfig`(`src/types/product.d.ts`)에 `providerId`만 있어 `modelName`·`apiKey`를 보내지 않음 → 뒤집어도 효과 0. 같은 이유로 루트 `CLAUDE.md`의 "UI-entered browser key takes priority over `.env`" 서술은 현재 코드와 불일치.

## 주제 2: URL 스크래핑은 "전방위" 아님
실측(가정용 회선, `verify-r1.md`):
- 성공: 무신사·29CM·컬리·11번가·Apple KR, 2.2~4.7s.
- **실패: 쿠팡(Akamai 403)·네이버 스마트스토어(429)·올리브영·G마켓(Cloudflare 챌린지)** - 한국 4대 채널 전부. Gemini `urlContext`도 4곳 모두 `URL_RETRIEVAL_STATUS_ERROR`. Lightsail 데이터센터 IP에선 더 나쁠 것으로 추정.
- 성공 사이트도 상세 정보는 큰 이미지 7~25장에 있는데 URL 경로는 이미지를 VLM에 넘기지 않음.

**제품 방향(합의)**: 이미지 업로드가 주 경로, URL은 자사몰·버티컬몰용 보조 경로. 차단 사이트는 1~2초 안에 정직하게 실패시키고 이미지/텍스트 입력으로 유도. UA·`navigator.webdriver` 은폐·프록시 풀·CAPTCHA 솔버는 채택 안 함(실측 차단은 UA 수준으로 안 뚫림 + 기술적 접근통제 우회의 약관·법적 리스크, 법적 판단은 확인 필요). Claude 추가 제안: 사용자가 브라우저에서 복사한 페이지 소스를 Source B로 받는 입력(서버가 대상 사이트에 접근하지 않음) - 차단 채널 대안으로 검토 가치.

### P0
1. **챌린지 페이지 성공 오탐** (실측으로 발견): headless 경로가 HTTP 상태를 안 보고, `isBotBlockedOrErrorPage`가 한국어 Cloudflare 제목 `잠시만 기다리십시오…`를 못 잡음 → 올리브영/G마켓 챌린지 문구가 `success: true`로 Source B가 되고, 프롬프트는 "Source B 있으면 직접 fetch 하지 말라"고 지시. 수정: `response.status() >= 400`이면 차단 처리 + 폴백 생략, 한국어/Cloudflare 패턴 추가, 회귀 테스트 1개.
2. **URL 경로 상세 이미지 미전달**(미션 갭): 1단계 `img[alt]` 텍스트 보존, 2단계 상세 영역 `<img>` URL 수집 → SSRF 가드 프록시 → 기존 slicer → `segments` 재사용(opt-in).
3. **`fetchWithBypass`의 `includes('robot')`** (실재 확인: 29CM·Apple raw HTML이 해당): `<meta name="robots">` 있는 정상 페이지를 폴백에서 폐기. 폴백 전용이라 Claude는 P1 주장, 1줄 수정이라 P0에 같이 처리. `isMeaningfulHtmlDocument`로 교체.

### P1
- 실패 경로 지연: `diagnoseScrapeFailure` AI 호출(최대 300s 대기) 제거 → 분류된 실패 사유별 정적 안내. `networkidle2` 20s 타임아웃 시 렌더된 DOM 버리지 말 것(`domcontentloaded` + 짧은 network idle).
- headless 개선 묶음: 경량 스크롤, 상세 iframe 텍스트 병합, `newPage()`를 try 안으로, 동시 탭 2개 세마포어(배포 토론 P1과 동일), 최종 URL SSRF 재검증.
- 스펙 표 오염: `extractTableSpecs`가 노이즈 제거 전 전체 DOM·중첩 `find`로 읽어 푸터/추천상품 표가 `[VERIFIED_SPEC]`에 섞임 → 노이즈 선제거 + `children('th, td')` + 개수 상한.
- 스크래핑 성공 시 Gemini `urlContext` 끄기(요청당 지연 절감, 추정).

### P2
- `NOISE_SELECTORS`의 `form`·`[aria-hidden="true"]`·`.banner`: 카페24/고도몰 본문 삭제 가능성(Gemini) - 표본 미확인. 최소 `form`은 이미 개별 입력 요소가 지워지므로 제거해도 무해. 스펙 선제거와 공유할 땐 `form`/`aria-hidden` 제외 필수.
- 35,000자 컷을 줄 단위로, 서버 측 길이 상한.
- 리소스 차단(media/font): 정상 사이트 성능이 이미 양호해 메모리 압박 확인 시에만. stylesheet 차단은 레이아웃 의존 lazy-load를 깨뜨릴 수 있어 반대(Claude).

## 구현 (2026-10-23, 토론 직후)
- **모델**: `.env` `GEMINI_MODEL=gemini-3.8-flash`(dotenvx 암호화 유지), 코드 기본값(`extract/gemini/route.ts`, `reevaluate/route.ts`, `lib/ai/diagnose.ts`)과 README 갱신.
- **P0-1 챌린지 오탐**: `renderWithHeadlessBrowser`가 응답 401/403/429/503이면 `reason: 'blocked'`(폴백 fetch는 그대로 시도 - HeadlessChrome UA만 막는 사이트 대비, 403은 즉시 끝남). `isBotBlockedOrErrorPage` 제목 패턴에 `잠시만 기다리십시오`·`attention required` 추가. 실패 사유별 문구는 `RENDER_FAILURE_MESSAGES` 표로.
- **P0-3 `robot` 버그**: `fetchWithBypass` 통과 조건을 `isMeaningfulHtmlDocument`로 교체.
- **P0-2 상세 이미지**: headless 렌더 후 최대 15스텝(~2s) 스크롤로 lazy 이미지 로드 → 가로·세로 600px 이상이면서 다른 페이지로 가는 링크(`a[href]`)에 감싸이지 않은 이미지 최대 20장을 `ScrapeResult.detailImageUrls`로 반환. 링크 제외는 무신사 실측 근거(링크된 큰 이미지 = 추천상품·이벤트 배너 전부). 클라이언트는 스크래핑 성공 시 "이미지 가져오기" 버튼(opt-in) → 새 `/api/scrape/image`(로그인 필수, hop마다 SSRF 재검사, `image/*`만·SVG 제외, 15MB 상한, 상품 페이지를 Referer로) → `File`로 만들어 기존 업로드 목록에 추가 → 기존 slicer → VLM 경로 그대로.

검증:
- tsc 0, lint 0, 테스트 182/182(신규 3: 한국어 Cloudflare 제목, robots meta 페이지, 이미지 content-type 화이트리스트).
- 실사이트: 올리브영·G마켓·쿠팡 → 모두 봇 방어 실패로 정확히 판정(이전엔 올리브영·G마켓이 성공으로 둔갑). 무신사 8장(본 상품 이미지만), 29CM 20장, 컬리 2장, 11번가 8장 수집, 프록시 다운로드 전부 성공.
- 브라우저 E2E(로컬 dev, 임시 USER 계정 생성 후 삭제): 무신사 스크래핑 → 이미지 8장 가져오기 → gemini-3.8-flash 생성 성공(118s). 사이즈표 이미지의 실측값(총장 66/어깨 65/가슴 68/소매 59cm)이 결과에 반영 - 이미지가 실제로 VLM에 전달됨. 올리브영은 차단 안내 모달. 콘솔 에러/경고 0. 신규 UI 요소는 Lighthouse color-contrast 실패 목록에 없음(기존 요소의 대비 실패 25건은 그대로).

한계:
- 스크래핑이 스크롤 때문에 사이트당 약 1.5~3s 느려짐(측정 4.6→6.1s 무신사, 4.7→8.2s 29CM).
- 11번가처럼 상세가 iframe 안에 있으면 상세 이미지는 못 잡고 갤러리 이미지(같은 이미지 600/1000px 중복 포함)만 잡힘 → P1 iframe 병합에서 처리.
- 생성 버튼의 자동 스크래핑 경로(`resolveScrapeStep`)는 이미지를 가져오지 않음 - 이미지는 사용자가 "URL 스크래핑" → "이미지 가져오기"를 눌렀을 때만(의도적 opt-in).
