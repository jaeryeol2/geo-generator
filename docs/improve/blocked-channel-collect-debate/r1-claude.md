# R1 - Claude 입장 (2026-10-24)

조사 방법: 공식 문서 WebFetch/WebSearch, 각 사이트 `robots.txt` 1회 일반 요청(curl 기본 UA, 재시도 없음), 레포 코드 열람. 차단 사이트 본문에는 접근하지 않았다. 출처 번호는 §5.

## 0. 먼저 짚을 코드 사실 (현재 main, 43129b4 원복 이후)
- **우회 금지 결정과 현재 코드가 어긋난다.** `url-scraper.ts:35-61`의 `BROWSER_HEADERS`는 Windows Chrome 124 UA와 위조한 `Sec-Ch-Ua`/`Sec-Fetch-*` 값을 보내고, 실패하면 iPhone Safari 프로필로 한 번 더 시도한다(`fetchWithBypass` `:399-419`). 또 headless 렌더가 403이어도 `obtainPageHtml`(`:819-830`)이 fetch로 다시 시도한다. 사용자 결정 1의 "위장 UA"와 "차단 후 다른 설정으로 재시도"에 그대로 해당한다. 43129b4가 `ua-keep-or-revert-debate` 구현 D(`tool-identity.ts`)까지 되돌려서 이렇게 된 것으로 보인다. **새 수집 경로를 정하기 전에 이 상태가 의도된 것인지 사용자 확인이 필요하다.**
- **Claude `web_fetch`는 이미 켜져 있다.** 스크랩이 실패해도 Claude·Gemini는 중단하지 않는다(`useGeoPipeline.ts:166-171`). Claude는 그 경우 `web_fetch` 도구를 받고(`claude/route.ts:86-98`, `allowed_domains`는 대상 도메인만), 프롬프트도 "Direct Fetch Required"로 바뀐다(`route-helpers.ts:455-459`). 따라서 아래 3-B는 구현 과제가 아니라 **측정 과제**다.

## 1. 후보별 평가 (브리프의 5개 축)

### A. 크롬 확장 (사용자 브라우저에서 수집, 웹스토어 unlisted 배포)
1. **여는 사이트**: MD 브라우저에서 정상적으로 열리는 페이지는 모두 연다. 같은 출처 iframe(G마켓 `ItemDetailV2`, 11번가 상세 추정)은 `scripting.executeScript`의 `allFrames`로 읽을 수 있다(교차 출처 iframe은 host 권한이 필요하다). 상세 이미지 URL은 DOM에서 얻고, 이미지 CDN은 서버가 직접 받을 수 있었다(`blocked-output-ux-debate.md:8`, 올리브영 7/7, G마켓 5/5 실측). 쿠팡·스마트스토어도 일반 브라우저에서는 열린다고 문서에 적혀 있지만, 북마클릿 단계에서도 실사용 Chrome으로는 **미검증**이었다(같은 문서 `:18`).
2. **법·약관**: 사람이 직접 연 탭에서 1클릭으로 1건을 읽고, UA·지문·IP를 조작하지 않는다. 우회 금지 결정과 충돌하지 않는다. 정보통신망법 제48조 판단 기준은 "보호조치나 이용약관 등 객관적으로 드러난 사정"[8]이다. 정상 이용자 화면을 그 이용자가 가져오는 것은 침입으로 보기 어렵다(추정). 각 사의 "자동화 수단 금지" 약관 조항은 **확인 필요**다.
3. **MD UX**: 북마클릿이 실패한 이유는 두 가지였다. ① 북마크바로 끌어다 놓는 동작 ② 클립보드를 거쳐 붙여넣는 2단계. 확장은 둘 다 없앤다. unlisted 등록 URL에서 "Chrome에 추가"를 1번 누르면 설치되고[1], 이후에는 툴바 아이콘 1클릭 후 우리 탭으로 전송된다. `activeTab`은 설치 시 경고가 없다[4]. 회사 PC 제약은 남는다. IT가 `ExtensionInstallBlocklist`로 확장을 막아 두었다면 허용 목록에 넣어 줘야 하고, 강제 설치 정책을 쓸 수도 있다[2]. 웹스토어 밖에서 자체 배포한 확장을 Windows에 강제 설치하려면 AD 도메인 가입이 필요하다[3]. 그래서 웹스토어 unlisted 배포가 맞다. 진단 모드(타사 상품)와 운영 모드(자사 상품) 모두 쓸 수 있다.
4. **공수**: 3~4일로 본다. 확장 본체(MV3, `activeTab`+`scripting`) 1.5일, `/api/scrape`에 "브라우저 수집 JSON" 입력 분기 0.5일(삭제된 `page-capture.ts`의 검증 로직을 git에서 되살림), 받는 쪽 UI 0.5일, 스토어 등록·심사 0.5~1일. 운영 비용은 거의 없다(개발자 등록비 1회). 서버 키도 없다.
5. **데이터센터 IP**: 무관하다. 수집은 MD의 PC와 IP에서 일어난다.
- "**왜 이번엔 다른가**": 원리는 북마클릿과 같다. 바뀌는 것은 사용자가 거부한 UX 단계 2개를 없앤다는 점이다. 새로 생기는 비용은 설치 1회와 회사 IT 정책 확인이다. 북마클릿 거부 사유가 UX였으므로 이번에는 **실제 MD 1명이 설치부터 전송까지 해 보는 시연을 게이트로 둔다**.

### B. 이미지 경로 강화 (전체 페이지 캡처 → 1번에 업로드)
1. 사람이 보는 화면을 그대로 캡처하므로 모든 사이트에 쓸 수 있고, 상세 이미지가 핵심 대상이다. iframe 안 상세도 화면에 그려지므로 포함된다. 다만 lazy-load 이미지는 스크롤해 둬야 찍힌다(추정).
2. 리스크가 가장 낮다. 사람이 자기 화면을 캡처하는 것이고, 기존 "이미지 업로드 주 경로" 합의와도 맞는다.
3. Chrome DevTools의 "Capture full size screenshot" 명령은 MD에게 낯설어 4~5단계가 걸린다. 확장 A에 캡처 기능을 붙이면 1클릭이 된다. `captureVisibleTab`은 보이는 영역만 찍고 초당 2회 제한이 있어, 스크롤하며 이어 붙여야 한다[5].
4. 안내 문구만이면 0.5일이다. 슬라이서(`lib/image/slicer.ts`)가 아주 긴 PNG(예: 1280×20000)를 감당하는지는 **측정**이 필요하다(§6-4).
5. 데이터센터 IP와 무관하다.

### C. 공식 API
- **쿠팡 WING**: 판매자 본인 상품만 조회되고, 상세 HTML(`contentDetails`)을 준다. 키 구조(연동업체 vs 자체개발), 180일 유효기간, IP 등록, ID 매핑 장벽은 이전 토론에서 확인됐다(`coupang-wing-adapter-debate.md`). 운영 모드 전용이고 진단 모드에는 쓸 수 없다. 이번 조사에서 문서 도메인 `developers.coupang.com`은 DNS 오류로 재확인하지 못했다.
- **쿠팡 파트너스 API**: 키워드 검색 결과로 상품명·가격·대표 이미지·제휴 링크를 준다(추정, 공식 문서 미접근). 상세 이미지·상세 HTML은 주지 않는 것으로 추정한다. 제휴 링크 생성이 목적인 API라 GEO 진단용 사용이 약관에 맞는지 **확인 필요**다.
- **네이버 커머스API**: 상품 등록 요청에서는 `originProduct.detailContent`(HTML 문자열)를 쓴다는 것을 확인했다[6]. 조회 응답에 이 필드가 들어 있는지, 솔루션사 권한 위임 구조가 어떤지는 공식 문서(apicenter) 접근 실패로 여전히 **확인 필요**다.
- **네이버쇼핑 검색 API**: 응답은 title·link·image·lprice·mallName·productId·brand·category 수준이다(2차 자료[7], 공식 문서 접근 실패). 상세는 없다. 쓸 곳은 "허용 채널 후보 찾기"뿐이다(이전 판정 P1 유지).
- **11번가·ESM(G마켓/옥션)·SSG·올리브영·에이블리·지그재그**: 판매자용 연동 API는 존재하는 것으로 보인다(ESM은 판매자 ID·시크릿·IP 화이트리스트 구조, 솔루션 가이드 기준[13]). 공개된 상품 조회 API로 상세를 받을 수 있는지는 전부 **확인 필요**다. 공통 결론: 진단 모드(타사 상품)에는 쓸 수 있는 공식 API가 없고, 운영 모드도 채널마다 키 운영 부담이 WING 수준이다. 소수 MD 단계에는 과하다.

### D. 비회피성 파서·요청 개선
- 같은 출처 iframe 병합과 `domcontentloaded` + DOM 보존은 회피가 아니다(`ua-keep-or-revert-debate` 합의 3). 다만 원복된 상태이고, 원복 사유는 기록되지 않았다. 효과가 확실한 대상은 **11번가 상세**(현재 성공하는 사이트)뿐이다. G마켓은 headless UA 상태에서 Cloudflare에 막혀 iframe 단계까지 가지 못한다.
- 지그재그 `__NEXT_DATA__` 파싱은 그 자체로는 무해하다. 문제는 HTML을 얻는 방법이다. headless는 빈 문서, node fetch는 0바이트를 받고, curl만 열린다. **curl과 비슷한 HTTP 클라이언트로 바꿔 통과시키는 것은 클라이언트 지문 기반 필터를 피하는 것**이라 결정 1의 취지와 충돌한다고 본다. 아래 3-B(Claude `web_fetch`)가 정당한 경로다.
- **새 근거 - robots.txt**(2026-10-24 직접 확인, §5 [9]): 스마트스토어·SSG·지그재그·11번가는 모두 `User-agent: *`에 `Disallow: /`를 둔다. 우리 스크래퍼처럼 이름 없는 클라이언트는 이 네 곳에서 일반 규칙상 금지 대상이다. 지금 "되는 사이트"인 11번가도 마찬가지다. robots 준수를 구현하지 않기로 한 결정은 존중한다. 다만 법 리스크 축의 사실로는 기록해야 한다(robots.txt가 제48조 "보호조치"에 해당하는지는 판례상 **확인 필요**, [8]에는 언급이 없다).

### E. 제3자 경유 (AI 제공자 fetch, 검색 색인)
- **Claude `web_fetch`**: 공식 문서상 robots.txt를 지키고(위반 시 `url_not_allowed`), JS 렌더는 지원하지 않는다[10]. Anthropic은 사용자 요청형 조회 에이전트를 `Claude-User`로 공개한다[11](API `web_fetch`가 이 UA를 쓰는지는 문서에 명시되지 않음, **확인 필요**).
  - SSG·지그재그·11번가는 robots.txt에 `Claude-User`를 **명시적으로 Allow**한다. 사이트가 "사용자 요청형 AI 조회"를 허락한 것이므로 위탁 우회가 아니라 **허락된 경로**다.
  - 스마트스토어는 `Claude-User`를 적지 않았고 `*`가 `Disallow: /`이므로 거부될 것으로 예상한다.
  - G마켓·옥션은 `*`가 Allow라 robots상 허용되지만, Cloudflare 챌린지 통과 여부는 미측정이다.
  - 쿠팡·올리브영·에이블리는 robots.txt 자체가 WAF에 막혀(403) 판단할 수 없다.
- **위탁 우회 판단 기준**: 아래 네 가지를 모두 만족하면 정당한 경로로 본다.
  - ① 조회 주체가 자신을 정직하게 밝힌다(공개된 봇 UA).
  - ② 그 주체가 robots.txt를 지킨다.
  - ③ 우리가 헤더·프록시·재시도로 조건을 바꾸지 않는다.
  - ④ 실패하면 최종 실패로 받아들인다.
  - 반대로 상용 언블로커, 그리고 "막힌 걸 아는 상태에서 다른 제공자로 돌려 막기"는 위탁 우회다.
- **Gemini `urlContext`**: 내부 색인 캐시를 먼저 보고, 없으면 실시간 조회한다[12]. 4개 채널 모두 실패 실측됐다.
- **Gemini `googleSearch` 그라운딩**: 검색 결과 수준의 요약 근거다. 특정 URL의 상세 스펙을 보장하지 않고, 검색어당 과금된다(월 5천 건 무료 후 1천 건당 $14)[12b]. 진단 모드에서는 "다른 페이지를 진단"하는 오류가 날 수 있어 비추천한다.
- 모두 데이터센터 IP 문제는 없다(제공자 인프라에서 조회).

### F. 제휴·허가 요청
- 공수는 0이지만 결과를 통제할 수 없다. 소수 사내 툴이 받을 제휴 우선순위는 낮다(추정). 쿠팡 서면 문의는 WING 파일럿 조건으로만 유지한다.

## 2. 사이트별 커버리지 표

| 사이트 | 최선 경로 | 상세 이미지까지? | 리스크 | 공수 |
|---|---|---|---|---|
| 쿠팡 | 확장 A (운영 모드는 WING 조건부) | A: 예(실 Chrome 미검증) / WING: 예 | A 낮음, WING 키 운영 부담 | A 3~4일(공통) |
| 스마트스토어 | 확장 A | 예(추정, 로그인 리다이렉트 여부 확인 필요) | 낮음. `web_fetch`는 robots상 불가 | 공통 |
| SSG | **Claude `web_fetch`**(Claude-User 허용) → 실패 시 A | `web_fetch`: 텍스트 위주, 이미지 URL은 본문 마크업에 따라 다름(확인 필요) / A: 예 | 낮음(사이트 명시 허용) | 측정 0.5일 |
| 올리브영 | A | 예(북마클릿 실측 7장) | 낮음 | 공통 |
| G마켓/옥션 | A (iframe은 `allFrames`) | 예(북마클릿 실측 6장, iframe 병합) | 낮음 | 공통 |
| 에이블리 | A | 예(추정) | 낮음 | 공통 |
| 지그재그 | **Claude `web_fetch`**(Claude-User 허용, SSR JSON이 HTML에 있음) → A | 텍스트·이미지 URL은 `__NEXT_DATA__`에 들어 있을 가능성(확인 필요) | 낮음 | 측정 0.5일 |
| 11번가 상세 iframe | 같은 출처 iframe 병합(D) 또는 A | 예(iframe이 같은 출처일 때, **확인 필요**) | D: 낮음(robots `*` Disallow는 기존과 같음) | D 0.5~1일 |
| 전부(공통 대안) | 이미지 경로 B | 예 | 최저 | 0.5일 |

## 3. P0 / P1 / P2

- **P0 (≤1일)**
  1. 0번 코드 상태(위장 UA + 프로필 재시도)를 사용자에게 확인한다. 의도한 상태가 아니면 `ua-keep-or-revert-debate` D를 다시 적용한다(`git show 43129b4^:src/lib/scraper/tool-identity.ts`에서 복원, 0.5일). 다른 모든 경로의 "우회 아님" 주장이 이 정리에 기대고 있다.
  2. **Claude `web_fetch` 실측**: SSG·지그재그·G마켓·스마트스토어 각 1건(§6-1). 코드 변경은 없다. 성공하면 `BOT_BLOCKED_SOLUTION`(`url-scraper.ts:837`)에 "Claude 엔진을 선택하면 일부 채널은 직접 조회될 수 있음" 1줄을 넣을지 검토한다.
  3. **이미지 경로 안내 1줄**: 차단 안내에 "페이지 전체 캡처(크롬 개발자도구 → 전체 크기 스크린샷)를 1번에" 추가한다. 긴 캡처를 슬라이서가 처리하는지 측정(§6-4)한 뒤 넣는다.
- **P1 (3~4일, 게이트: MD 1명 설치 시연 통과)**: 크롬 확장 A. 범위는 아래로 최소화한다.
  - `activeTab`+`scripting`, 아이콘 클릭 → 자동 스크롤 → `allFrames`로 본문 텍스트·600px 이상 이미지 URL(최대 20개) 수집 → 우리 오리진 탭으로 전송(`externally_connectable`, 또는 사용자 확인 후 `/api/scrape` POST).
  - 서버는 삭제된 `page-capture.ts`의 JSON 검증(http(s) 이미지만)을 git에서 되살려 `parseProductHtml` 입력으로 쓴다.
  - 전체 페이지 캡처 버튼은 2차로 미룬다(스크롤 후 이어 붙이기 비용이 있음).
  - 확장 소스는 레포 `extension/` 한 폴더에 둔다. 빌드 도구 없이 순수 JS로 작성한다.
- **P2**
  - 11번가 같은 출처 iframe 병합(D). 원복 사유를 사용자에게 들은 뒤 진행한다.
  - 네이버쇼핑 검색 API로 허용 채널 후보 찾기(이전 판정 유지).
  - WING 파일럿(기존 게이트 그대로).
- **기각**
  - 지그재그를 curl과 비슷한 클라이언트로 통과시키는 것(지문 회피).
  - Gemini `googleSearch`를 상세 수집 용도로 쓰는 것(정확도).
  - 상용 데이터 업체(제3자 경유 + 비용, 이전 기각 유지).

## 4. 이전 결정 재론 (새 근거 명시)
1. **북마클릿 제외(결정 2)**: 원리는 다시 꺼내되 형태를 바꾼다. 새 근거는 웹스토어 unlisted가 URL 1클릭 설치를 지원한다는 점[1], `activeTab`이 설치 경고 없이 동작한다는 점[4], 강제 설치 정책 경로가 있다는 점[2]이다. 이로써 거부 사유 2개(드래그, 숨은 북마크바)는 사라진다. 회사 PC 확장 차단 정책은 새로 생기는 리스크이므로 시연 게이트로 확인한다.
2. **원복된 붙여넣기 HTML 경로(결정 3)**: 다시 제안하지 않는다. 확장이 같은 데이터를 MD 손을 거치지 않고 보낸다.
3. **우회 금지(결정 1)**: 재론하지 않는다. 오히려 현재 코드가 이 결정을 어기고 있다는 점(§0)을 새 사실로 제기한다.

## 5. 출처 (모두 2026-10-24 접근)
1. Chrome Web Store 배포 설정(Public/Unlisted/Private) - https://developer.chrome.com/docs/webstore/cws-dashboard-distribution
2. Chrome Enterprise 정책 목록(`ExtensionInstallForcelist`/`Blocklist`) - https://chromeenterprise.google/policies/ (페이지 본문 추출 실패, 정책 이름만 확인) / 보조: Chromium 계열 동일 정책 설명 https://developer.samsung.com/browser/policy/extension-install-forcelist.html
3. Google Chrome Enterprise 도움말: 웹스토어 외부 확장 강제 설치는 AD 도메인 가입 필요 - https://support.google.com/chrome/a/answer/7532015
4. activeTab 권한 - https://developer.chrome.com/docs/extensions/develop/concepts/activeTab
5. `tabs.captureVisibleTab`(보이는 영역만, 초당 2회) - https://developer.chrome.com/docs/extensions/reference/api/tabs#method-captureVisibleTab
6. 네이버 커머스API 등록 요청 `detailContent` 예시 - https://github.com/commerce-api-naver/commerce-api/discussions/1922 , /241
7. 네이버쇼핑 검색 API 필드(2차 자료) - https://glama.ai/mcp/servers/isnow890/naver-search-mcp/tools/search_shop (공식 https://developers.naver.com/docs/serviceapi/search/shopping/shopping.md 접근 실패)
8. 대법원 2022. 5. 12. 선고 2021도1533 해설(제48조 판단 기준, DB 상당한 부분, 업무방해) - https://www.shinkim.com/kor/media/newsletter/1843 / 판결 검토 https://www.scourt.go.kr/sjudge/1652779958317_183238.pdf (원문 미열람)
9. robots.txt 직접 확인: https://smartstore.naver.com/robots.txt , https://www.ssg.com/robots.txt , https://zigzag.kr/robots.txt , https://www.11st.co.kr/robots.txt , https://www.gmarket.co.kr/robots.txt (옥션과 동일 파일, Cloudflare Content-Signal `search=yes,ai-train=no,use=reference`) / 쿠팡(Akamai 403), 올리브영·에이블리(403 챌린지)는 읽기 실패
10. Claude web fetch tool(JS 미지원, robots.txt로 `url_not_allowed`) - https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-fetch-tool
11. Anthropic 크롤러 설명(ClaudeBot/Claude-User/Claude-SearchBot) - https://support.claude.com/en/articles/8896518
12. Gemini URL context(색인 캐시 → 실시간 조회) - https://ai.google.dev/gemini-api/docs/url-context ; 12b. Grounding with Google Search(과금) - https://ai.google.dev/gemini-api/docs/google-search
13. ESM 연동 구조(판매자 ID·시크릿·IP 화이트리스트, 솔루션 가이드) - https://help.useresponse.com/knowledge-base/article/gmarket-gmarket-user-guide
14. 잡코리아-사람인(1심 부정경쟁방지법, 2심 DB제작자 권리 침해·2.5억 원, 2차 자료라 사건번호 **확인 필요**) - https://www.lawtalk.co.kr/posts/171714
15. 부정경쟁방지법 제2조 제1호 카목(데이터 부정사용, 2021. 12. 7. 개정 신설)·파목(성과 등 무단사용) - https://www.lawtalk.co.kr/posts/45326 , https://www.shinkim.com/kor/media/newsletter/1667
- 법 요약:
  - 제48조 제1항은 정당한 접근권한 없는 침입을 금지한다(조문 원문 law.go.kr 추출 실패, 내용은 [8] 기준).
  - DB제작자 권리(저작권법 제93조)는 "상당한 부분"의 복제가 요건이다. 반복 복제는 결과적으로 상당한 부분을 복제한 것과 같을 때만 침해로 본다[8]. 상품 1건 단위 조회는 이 요건에 해당할 가능성이 낮다(추정).
  - 카목의 데이터는 "특정인·특정 다수에게 제공되는" 한정제공데이터라서, 공개 상품 페이지에 적용될지는 **확인 필요**다. 실제 쟁점은 파목(성과 무단사용)일 가능성이 높다(추정).

## 6. 메인 세션 실측 제안 (6개)
1. **Claude 엔진 + URL 단독 입력**으로 SSG·지그재그·G마켓·스마트스토어 각 1건을 돌려, `web_fetch_tool_result`의 error_code(`url_not_allowed`/`url_not_accessible`)나 본문 길이를 기록한다. 3-B 경로의 실효성이 이걸로 결정된다.
2. `url-scraper.ts` 위장 UA와 프로필 재시도가 현재 의도된 상태인지 사용자에게 확인한다(측정이 아니라 결정).
3. 11번가 상품 1건에서 상세 iframe `src`의 호스트가 상위 페이지와 같은 출처인지 DevTools로 확인한다(D의 성립 여부).
4. 1280×20000 PNG 1장을 1번에 올렸을 때 슬라이서 처리 시간과 오류 여부(이미지 경로 B).
5. 실사용 Chrome(로그인 안 한 상태)에서 쿠팡·스마트스토어 상품 상세가 상세 이미지까지 렌더되는지 사람이 눈으로 확인한다(확장 A 커버리지).
6. 대상 MD PC 1대에서 `chrome://policy`를 열어 `ExtensionInstallBlocklist`/`Allowlist` 설정 여부를 확인한다(확장 A 게이트).
