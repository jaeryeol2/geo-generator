# R2 - Claude (반박·수렴, 2026-10-24)

근거로 쓴 것: `r1-gemini.md`, `verify-r1.md`(진행자 실측, 내 R1보다 우선), 코드 재열람, 웹 조사 3건(§5). 출처 번호 [n]은 R1 §5의 목록을 이어서 쓴다.

## 1. 수용
1. **차단 사이트의 주 경로는 크롬 확장이 아니라 이미지 캡처 UX다(P0).** Gemini 안을 받는다. 근거는 네 가지다.
   - 사용자 결정 4(이미지가 주 경로)와 맞는다.
   - 설치할 것이 없다.
   - 서버가 대상 사이트에 접속하지 않으므로 법 리스크와 데이터센터 IP 문제가 0이다.
   - 기능 대부분이 이미 레포에 있다(§2-a).
   - 내 R1의 확장 P1은 P2로 내린다. 다만 확장만 할 수 있는 일이 하나 있어 조건부로 남긴다(§2-a 마지막).
2. **위장 UA와 프로필 재시도 제거는 P0다.** 양측이 독립적으로 지적했고 진행자도 확인했다(`verify-r1.md` §1).
3. 공식 API는 진단 모드에 쓸 수 없다. 운영 모드도 키 운영 부담 때문에 보류한다. Gemini와 같은 결론이다.
4. 데스크톱 헬퍼는 기각한다. 실행파일 통제가 확장 차단보다 더 강하다는 Gemini 논리를 받는다.

## 2. 반박·정정

### a) 이미지 캡처 UX - 수용하되 Gemini 안의 사실 2개를 정정한다
- **"장문 이미지 자동 타일 분할"은 새로 만들 기능이 아니다. 이미 있다.**
  - `sliceLongImage`(`lib/image/slicer.ts:189`)는 2400px 청크와 200px 겹침으로 자른다. 경계는 여백·저분산 행 탐색(`findOptimalSplitY`, ±300px)으로 고른다.
  - 캔버스는 청크 크기만큼만 만든다(`renderSliceCanvas`). 따라서 원본 높이가 캔버스 한도(약 32k px)에 걸리지 않는다.
  - 폭이 1200px을 넘으면 AI로 보내는 사본만 1200px로 줄인다.
  - 그러므로 Gemini의 "height > 4000px 분할 추가"는 **공수 0**이다.
- **클립보드 붙여넣기는 없다(확인).**
  - `src` 전체에 `onPaste`/`clipboardData`가 없다. 입력은 파일 선택과 드롭뿐이다(`MultiInputPanel.tsx:113-121, 146-167`).
  - 추가는 `ImageSourceSection`에 `onPaste` 1개다. `clipboardData.files`에서 `image/*`를 걸러 기존 `onFilesSelect`로 넘기면 된다. 약 15줄, 0.5일 미만이다.
- **브라우저 내장 전체 캡처(웹 확인).**
  - **Edge**: `Ctrl+Shift+S`(또는 `…` 메뉴 → 스크린샷)에서 "전체 페이지 캡처"를 고른 뒤 복사하면 클립보드에 들어간다. 따라서 Edge는 "캡처 → `Ctrl+V`" 2단계가 성립한다. Microsoft 공식 안내 기준이다[16][17].
    - 한계 1: 본문 스크롤 영역만 찍힌다. 내부 스크롤 패널이나 프레임은 빠질 수 있다(Microsoft Q&A 사용자 보고[18]).
    - 한계 2: 메뉴 이름이 Web capture에서 스크린샷으로 바뀌었고, 버전마다 다르다는 보고가 있다[18].
  - **Chrome**: DevTools 밖에는 내장 전체 캡처가 없는 것으로 보인다(2차 자료[19], 공식 부정 문서는 못 찾음). DevTools 경로는 F12 → `Ctrl+Shift+P` → "Capture full size screenshot" → 다운로드 폴더에 PNG 저장이다. 클립보드를 거치지 않으므로 파일을 끌어다 놓아야 한다.
  - 공통 한계: lazy-load 이미지는 미리 스크롤해 두지 않으면 비어서 찍힌다[19]. **확인 필요**: G마켓 `ItemDetailV2` iframe이 높이 자동 조정형인지(조정형이면 캡처에 포함되고, 내부 스크롤형이면 빠진다).
- **새 리스크 2개(코드 근거).**
  - **청크 수 상한**: Claude 라우트는 이미지 20장 넘는 부분을 조용히 버린다(`claude/route.ts:69`). Ollama는 8장이다(`ollama/route.ts:43`). 1280px 폭에 40,000px 높이 캡처면 약 18청크다. 레티나(DPR 2)라면 2560×80,000이 되어 약 36청크로 상한을 넘는다. 넘으면 페이지 하단의 상세 고시정보가 빠진다. P0에서 최소한 "N장 중 20장만 분석" 경고는 필요하다.
  - 전체 캡처에는 헤더·추천상품 같은 잡음도 들어간다. 그래서 청크가 늘고, 다른 상품이 섞일 위험이 있다. 안내에 "상세 영역부터 캡처" 1줄을 넣는다(Edge는 영역 선택 모드도 있다).
- **확장을 P2로 남기는 이유(캡처가 못 하는 것).**
  - 진단 모드의 AS-IS 핵심은 "스펙이 HTML 텍스트에 있나, 이미지 안에 갇혀 있나"를 판단하는 것이다(`geo-seo-standards.md` §3).
  - 캡처는 둘을 구분할 수 없다. 화면상으로는 같다.
  - 그래서 차단 채널 **진단 모드**는 캡처만으로는 "통이미지 여부" 근거를 잃는다. 운영 모드에는 영향이 없다.
  - 확장의 트리거: 차단 채널 진단 요청이 실제로 생기거나, MD가 캡처를 반복하는 부담을 호소할 때.

### b) 지그재그 "정직한 최소 헤더 fetch" - 실측으로 성립하지 않는다
- 측정 사실: node fetch는 헤더와 무관하게 200을 받지만 본문이 0바이트다. curl은 UA와 무관하게 정상이다(`unscrapable-sites.md`).
  - 그러므로 헤더를 최소화해도 node fetch 결과는 같다. Gemini의 P0-2(지그재그 부분)는 **효과가 없다**.
  - `__NEXT_DATA__` 파서만 추가해도 입력 HTML을 얻을 수 없으니 쓸모가 없다.
- 남는 방법은 HTTP 클라이언트 교체(curl 서브프로세스 등)뿐이다. 이에 대한 내 R1 표현("지문 회피")을 다듬는다.
  - curl은 브라우저를 사칭하지 않는다. 정직한 UA를 쓰고 처음부터 기본 클라이언트로 쓴다면 "차단 후 다른 설정으로 재시도"에도 해당하지 않는다. 그래서 위장 UA와는 다르다.
  - 그러나 사이트가 특정 클라이언트 특성에 빈 응답을 주도록 해 둔 것을 클라이언트를 바꿔 통과하는 구조라는 점은 같다. UA 토론의 "신호를 바꿔 통과" 규정과 같은 경계선이다.
  - 더해서 지그재그 robots.txt는 `User-agent: *`에 `Disallow: /`이고, 이름이 적힌 에이전트만 허용한다(`verify-r1.md` §2). 우리 도구는 그 목록에 없다.
  - **결론**: 기본값으로 채택하지 않는다. robots 정책 결정(§4-2)과 묶어 사용자에게 묻는다. 지그재그는 캡처 경로로 처리한다.
  - 참고로 진행자 실측은 메인 페이지뿐이다. 상품 페이지의 `__NEXT_DATA__`에 상세 이미지가 있는지는 미측정이다.

### c) Claude `web_fetch` P0 - verify-r1 §4 이후로는 P0로 남지 않는다
- 근사 실측 결과: SSG·G마켓·올리브영은 403, 스마트스토어는 도메인 거부였다. SSG robots.txt는 `ChatGPT-User`/`Claude-User`/`Google-Agent`를 명시적으로 Allow하는데도(내 R1 [9] 원문) WAF가 403을 낸다. **robots 허용과 WAF 통과는 별개**다. 이로써 내 R1의 SSG 행은 틀렸다고 철회한다.
- 서버 `.env`에 `ANTHROPIC_API_KEY`가 없어서 배포 환경에서는 Claude 엔진 자체가 안 돈다. 측정할 대상이 없다.
- 남는 가능성은 지그재그(robots가 Claude-User 허용, SSR이 HTML 안에 있음)뿐이다. 이것도 근사 fetcher 기준으로 미측정이다. → **P0에서 제외**한다. 키가 생기면 지그재그 상품 1건만 확인한다(P2, 코드 변경 없음).
- `useGeoPipeline.ts:166-171`의 현재 동작은 그대로 두는 것을 지지한다. 스크랩이 실패해도 Claude/Gemini는 중단하지 않고 직접 조회를 시도하며, 실패하면 프롬프트가 사전 지식으로 추측하지 못하게 막는다. 다만 Gemini `urlContext`가 4개 채널에서 확정 실패한 만큼, `blocked`일 때는 지연만 늘린다. Gemini P1안(`blocked`면 direct fetch 끄기)에 동의한다. 0.5일.

### d) 11번가 iframe - P0가 아니라 P1(측정 게이트)
- 상세 iframe의 출처는 미측정이다(`verify-r1.md` §5). Gemini의 "동일 도메인" 주장에는 근거가 없다. 교차 출처라면 `page.frames()`로 본문은 읽히더라도 "같은 호스트만" 병합 규칙에 걸린다.
- 같은 기능(`sameHostFrames`, `appendSameHostFrameBodies`)은 이미 구현됐다가 사유 없이 원복됐다(43129b4). 같은 코드를 다시 넣으려면 원복 사유를 먼저 들어야 한다(§4-3).
- 11번가는 지금도 텍스트·스펙·갤러리 수집에는 성공한다. 빠지는 것은 상세 통이미지뿐이고, 이건 캡처로 메울 수 있다. 시급하지 않다.
- → **P1**: 11번가 상품 1건에서 DevTools로 iframe `src` 호스트를 확인 → 같은 호스트면 원복된 iframe 병합 함수만(UA·`domcontentloaded`는 제외) `git show 43129b4^`에서 복원. 0.5일.

## 3. 최종 권고

| 등급 | 내용 | 변경 파일 | 공수 |
|---|---|---|---|
| P0-1 | 위장 UA·프로필 재시도 제거, `blocked`면 fetch 폴백 없이 즉시 반환. 투명 UA는 `ua-keep-or-revert` D안 복원 | `lib/scraper/url-scraper.ts`(`BROWSER_HEADERS`·`fetchWithBypass`·`obtainPageHtml`), `lib/scraper/tool-identity.ts`(복원), `lib/scraper/image-fetch.ts`, 테스트 1개 | 0.5일 |
| P0-2 | 1번 이미지 칸 `Ctrl+V` 붙여넣기 | `components/MultiInputPanel.tsx`(`ImageSourceSection`) | 0.25일 |
| P0-3 | 차단 안내 문구에 Edge 전체 캡처→복사→`Ctrl+V` / Chrome DevTools 캡처 파일 드롭, "상세 영역 스크롤 후 캡처" | `url-scraper.ts`(`BOT_BLOCKED_SOLUTION`) | 0.1일 |
| P0-4 | 분할 결과가 엔진 상한(Claude 20, Ollama 8)을 넘으면 경고 표시 | `hooks/useGeoPipeline.ts` 또는 `pipeline-helpers.ts`(`prepareSegments`) | 0.25일 |
| P1-1 | `blocked`면 Gemini `urlContext` 생략 | `lib/ai/route-helpers.ts` 또는 `app/api/extract/gemini/route.ts` | 0.5일 |
| P1-2 | 11번가 iframe 출처 측정 → 같은 호스트면 iframe 병합 복원 | `url-scraper.ts` | 0.5일 |
| P2 | 크롬 확장(unlisted, `activeTab`+`scripting`, 진단 모드 통이미지 판정용) / Claude 키 확보 시 지그재그 `web_fetch` 1건 / WING 파일럿(기존 게이트) | `extension/`(신규), `/api/scrape` 입력 분기 | 3~4일 |
| 기각 | curl류 클라이언트 교체(사용자 결정 전까지), Gemini `googleSearch` 수집, 상용 업체, 데스크톱 헬퍼, 제휴 대기 | - | - |

- P0 합계는 약 1.1일이다. 기존 `docs/improve/` 문서화 규칙에 따라 `unscrapable-sites.md`를 갱신하거나 새 문서 1개를 쓴다.

**최종 사이트별 커버리지**

| 사이트 | P0 이후 경로 | 상세 이미지 | 진단 모드 "통이미지 여부" 근거 | 리스크 |
|---|---|---|---|---|
| 쿠팡 | 캡처→붙여넣기 | 예 | 없음(P2 확장) | 없음 |
| 스마트스토어 | 캡처 | 예 | 없음 | 없음 |
| SSG | 캡처(`web_fetch` 403 근사) | 예 | 없음 | 없음 |
| 올리브영 | 캡처 | 예 | 없음 | 없음 |
| G마켓/옥션 | 캡처(iframe 포함 여부 확인 필요) | 예(추정) | 없음 | 없음 |
| 에이블리 | 캡처 | 예 | 없음 | 없음 |
| 지그재그 | 캡처(curl 경로는 사용자 결정 대기) | 예 | 없음 | 없음 |
| 11번가 | 기존 스크랩 + 상세는 캡처, P1-2 후 iframe 병합 | P1-2 후 예(같은 출처일 때) | 있음(HTML 수집) | 낮음(robots `*` Disallow는 현행과 같음) |

## 4. 사용자에게 물을 결정
1. **43129b4 원복에 위장 UA·프로필 재시도 복귀도 의도한 것인가?** 아니면 P0-1을 진행한다(ua 토론 D안 복원). 의도한 것이라면 결정 1(우회 금지)과 충돌하므로, 결정 1을 개정할지 정해야 한다.
2. **robots.txt `User-agent: *` Disallow를 수집 판단에 반영하는가?** 스마트스토어·SSG·지그재그·11번가가 해당한다. 반영하면 11번가 서버 스크랩도 멈춰야 한다. 반영하지 않으면 지그재그 curl 경로를 허용할지 따로 정해야 한다.
3. **원복된 iframe 병합(43129b4)의 원복 사유는?** 코드 문제였다면 P1-2를 다시 설계하고, 범위 문제였다면 그대로 복원한다.
4. **차단 채널 진단 모드가 실제로 필요한가?** 필요하면 캡처로는 "통이미지 여부"를 판정할 수 없으므로 P2 확장을 앞당긴다.

## 5. 추가 출처 (2026-10-24 접근)
16. Microsoft Edge 학습 센터 - 웹페이지 스크린샷(전체 페이지, `Ctrl+Shift+S`) - https://www.microsoft.com/en-us/edge/learning-center/screenshot-webpage
17. Microsoft Edge 기능 페이지 - Screenshot - https://www.microsoft.com/en-us/edge/features/screenshot
18. Microsoft Q&A - 전체 페이지 캡처의 한계·메뉴 변경 사용자 보고 - https://learn.microsoft.com/en-us/answers/questions/1168179/scrolling-screen-shots , https://learn.microsoft.com/en-us/answers/questions/2402834/screen-capture-function-was-replaced-by-screenshot
19. Chrome 무확장 전체 캡처(DevTools 전용, lazy-load·높이 잘림 한계, 2차 자료) - https://www.freecodecamp.org/news/how-to-take-full-page-screenshots-in-chrome-without-extensions/ , https://fullpage-screenshot.ai.studio/articles/devtools-full-page-screenshot-limits
