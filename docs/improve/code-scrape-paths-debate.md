# 토론 결론: URL만으로 서버 코드가 수집할 수 있는 경로 (2026-10-24)

참가: Gemini 4 Argon High(agy, 내장 `search_web`로 웹 조사) × Claude Opus 5.5(서브에이전트, 웹 조사 + 정직한 단발 실측). 진행·재현·인용 검증·판정: Claude 메인 세션. 3라운드(R1 가설/실측 → R1b 문서 조사 → R2 최종). 원문: `code-scrape-paths-debate/`.
배경: `blocked-channel-collect-debate.md`의 결론("서버 경로 없음 → 캡처 붙여넣기")에 사용자가 "결국 수작업이냐"고 반문 → MD가 URL만 넣는 서버 경로를 다시 조사.

## 결론
- **새로 열리는 곳 2개(A등급, 우회 없음):** 지그재그 전체, 11번가 상세 이미지.
- **조건부 1개(B등급, 사용자 결정):** G마켓은 해외 스토어 호스트로만 열린다.
- **여전히 막힌 곳 6개:** 쿠팡·스마트스토어·SSG·올리브영·에이블리·옥션. 정직한 단발 요청으로 열리는 공개 문이 없다. 서버 수집은 불가로 확정이고, 대체 경로는 캡처 붙여넣기다.
- **이전 결론 정정:** `blocked-channel-collect-debate.md`의 "지그재그는 서버 수집 불가"는 틀렸다. 그때는 메인 페이지와 현행 코드 경로만 측정했다.

## 실측 (가정용 IP, 정직한 UA `GeoGenerator-research/1.0`, URL당 1회, 진행자 재현 포함)
| 사이트 | 경로 | 결과 | 얻는 것 |
|---|---|---|---|
| 지그재그 | 상품 URL 그대로, node fetch | 200 116KB (진행자 재현) | `__NEXT_DATA__` → 상품명·가격·고시정보 13·갤러리 5·상세 HTML(이미지 23) |
| 11번가 | 본문 + `/products/{id}/view-desc` | 200 3.2KB, `<img>` 16 (진행자 재현) | 판매자 상세 이미지. 11번가 자체 JS(`productInfo.js:131`)가 iframe src로 넣는 같은 출처 URL |
| 11번가 판매중지 | 본문 | 200 256B, `alert("판매가 중지된 상품…")` 스텁 | 현재의 20초 타임아웃은 이 alert가 headless를 붙잡아서 생기는 것으로 추정 |
| G마켓 | `item.`·`mitem.`·`ItemDetailV2` | 403 (Cloudflare) | - |
| G마켓 | `global.gmarket.co.kr/item?goodscode=` | 200 190KB (진행자 재현) | 상세 HTML·가격·고시정보 값(한국어), 상품명만 영문. 표본 1건에서 할인가가 다나와 국내 최저가와 같음 |
| 쿠팡 | `www`·`m`·`link` | 403 | 파트너스 API는 HMAC 401(인증 필요) |
| 스마트스토어 | `smartstore`·`m`·`brand` | 실제 상품 429 | - |
| SSG | `www`·`m`·`emart` | 403 | 사이트맵 200(URL 45,000개만, 필드 없음) |
| 올리브영·에이블리·옥션 | `www`·`m` | 403 챌린지 | 에이블리 내부 API는 401(인증 필요) → 중단 |

- 지그재그 node fetch 200은 이전 기록("200인데 0바이트")과 다르다. 현행 fetch 경로의 위장 헤더(`url-scraper.ts:35-61`)가 원인이었을 가능성이 있지만 **미검증(추정)**이다. 검증하려면 위장 헤더를 보내야 해서 하지 않았다.
- Lightsail(데이터센터 IP)에서는 **미측정**이다.

## 경로 등급
- **A 원래 공개된 문**: 브라우저가 그 상품을 볼 때 실제로 요청하는 URL(본 페이지, 그 페이지가 넣는 iframe src, 이미지 CDN). 지그재그, 11번가 `view-desc`.
- **B 공개된 다른 문**: 원 호스트가 우리를 막는 상황에서 같은 운영사의 다른 공개 호스트로 가는 경우. 위장은 없지만 회피 성격이 중간이다. G마켓 global.
- **C 내부 XHR**: 기각. 인증이 필요하면 즉시 중단한다.
- **D 공식 API**: 자사 상품 전용(네이버 커머스API·쿠팡 WING).

## 공식·제3자 API (기각 또는 보류)
- **네이버쇼핑 검색 API**: 기각.
  - 검색어로만 조회되고 스마트스토어 상품번호로 조회할 수 없다(공식 문서).
  - 약관상 결과의 저장·AI 입력이 금지된다(2차 보도).
  - 검색 API 3종은 2026-07-31부터 신규 신청이 막혔다(2차 보도, 쇼핑 포함 여부는 확인 필요).
- **쿠팡 파트너스 API**: 기각. 키워드 검색만 되고 URL로 상품을 조회할 수 없으며, 제휴 홍보 외 용도는 약관 리스크가 있다(확인 필요).
- **네이버 커머스API(솔루션 위임)·쿠팡 WING**: 자사 셀러 상품만 조회된다 → P2. 커머스API 조회 응답에 `detailContent`가 들어 있는지는 **확인 필요**다.
- **ESM·SSG·올리브영·에이블리·지그재그**: 제3자가 쓸 공개 상품 API가 없다(Gemini 문서 조사). oEmbed 엔드포인트도 전 채널에 없다.

## 진행자 판정 (남은 쟁점)
| 쟁점 | 결과 |
|---|---|
| 지그재그 직접 수집 | 합의: A등급 P0. Gemini는 "Claude-User 경유만 정당" 입장을 철회했다 |
| G마켓 global | 합의: B등급, 기본값 아님, 승인 시 P1. "G마켓 해외 스토어 기준" 표시 + 가격은 참고값 |
| robots.txt `*` Disallow (지그재그·11번가·global) | 양측 "차단 사유로 삼지 않음" 권고, 최종은 사용자 결정. 근거: 2021도1533은 "기술적 보호조치 등 객관적 사정"으로 판단. 잡코리아-사람인에서 법원이 문제 삼은 건 IP 분산·VPN·UA 은폐(2차). 우리는 사용자 요청 1건·정직한 UA·재시도 없음이고, WAF 차단은 즉시 존중한다. 반영하면 현재 되는 11번가 수집도 멈춰야 한다 |
| 운영 모드 공식 API 순위 | Claude P1(커머스API 실호출 게이트) vs Gemini P2 → **P2**. 주 시나리오(타사 진단 / 자사 셀러)가 정해지지 않았고, 커머스API 스키마가 미확인이다 |

## 권고
| 등급 | 내용 | 변경 위치 | 공수 |
|---|---|---|---|
| P0-1 | 위장 헤더·프로필 재시도 제거, 정직한 도구 UA 단발, `blocked`면 즉시 종료 (`ua-keep-or-revert` D안 복원) | `lib/scraper/url-scraper.ts` (`BROWSER_HEADERS` 35, `fetchWithBypass` 399, `obtainPageHtml` 819), `tool-identity.ts`(git 복원), `image-fetch.ts` | 0.5일 |
| P0-2 | 지그재그: `obtainPageHtml`에서 이 호스트는 headless 생략 → fetch 1회. `__NEXT_DATA__` 추출을 `parseProductHtml`(880) 앞에 두고 스펙·`detailImageUrls`로 넣음. 호스트 전용(범용 SSR 파서 아님) | `url-scraper.ts` + 신규 호스트별 모듈 1개, 픽스처 테스트 | 0.5일 |
| P0-3 | 11번가: headless에 dialog 처리(판매중지 alert → 즉시 실패). 본문 성공 시 `scrapeProductUrl`(938)에서 `view-desc` 1회 → `<img>` 병합. 스마트옵션 상품은 범위 밖 | `url-scraper.ts`, 테스트 | 0.5일 |
| P0-4 | 막힌 6개 채널: `Ctrl+V` 붙여넣기 + 차단 안내 문구 + 엔진 이미지 상한(Claude 20·Ollama 8) 경고 (`blocked-channel-collect-debate.md` P0-2~4) | `MultiInputPanel.tsx`, `BOT_BLOCKED_SOLUTION`, `useGeoPipeline.ts` | 0.6일 |
| P1-1 | Lightsail에서 지그재그·11번가 `view-desc`·G마켓 global 각 1회 재측정 | - | 0.1일 |
| P1-2 | (승인 시) G마켓 global 파서 + 해외 스토어 배지. 고시 항목명(`VIP_ITEM_TEXT_*`)은 매핑이 없어 값만 쓰거나 제외 | `url-scraper.ts`, UI 배지 | 1일 |
| P2 | 자사 셀러 공식 API(커머스API → WING) / 차단 채널 진단용 크롬 확장 | - | 각 1.5~4일 |

## 사용자 결정 필요
1. **P0-1 진행**: 43129b4 원복 때 같이 되돌아온 위장 헤더를 제거한다. 우회 금지 원칙에 맞추는 작업이고, 지그재그 경로를 안정적으로 쓰기 위한 전제다.
2. **robots.txt `*` Disallow**: "WAF가 열어 둔 페이지에 사용자 요청 1건씩, 정직한 UA로"를 허용할까요(권고)? 아니면 일괄 중단할까요(중단하면 현행 11번가 수집도 멈춤)?
3. **G마켓 global(B등급) 채택 여부.**
4. **주 사용 시나리오**: 타사 상품 진단인지, 자사 셀러 상품인지. 자사 셀러라면 공식 API를 앞당긴다.

## 사용자 결정 (2026-10-24)
1. P0-1 **진행 → 적용 완료.**
   - `tool-identity.ts`를 복원했다. 대상: headless는 Chromium 실제 UA에 `GeoGenerator/1.0`을 붙여 보내고, fetch·이미지 경로는 `Mozilla/5.0 (compatible; GeoGenerator/1.0)`로 보낸다.
   - `BROWSER_HEADERS`와 `fetchWithBypass`는 `FETCH_HEADERS`와 `fetchStaticHtml`(1회)로 바꿨다.
   - `obtainPageHtml`은 headless가 `blocked`면 fetch 없이 종료하고, fetch가 401/403/429/503이어도 `blocked`로 종료한다.
   - 확인 결과: 11번가 상품은 성공(상세 이미지 8장). 쿠팡은 `blocked`로 1.1초 만에 종료했다.
2. robots `*` Disallow: **보류.** 그래서 이 문서의 robots 근거에 기대는 P0-2(지그재그)와 P0-3(11번가 `view-desc`)도 보류한다. 현행 11번가 본문 수집은 그대로 둔다.
3. G마켓 global: **보류**(P1-2 보류).
5. P0-4 **진행 → 적용 완료.**
   - `MultiInputPanel` 이미지 칸: `document` paste 리스너가 클립보드 이미지 파일을 기존 `onFilesSelect`로 넘긴다. 텍스트 붙여넣기는 건드리지 않는다. `<Activity>`가 숨김 시 cleanup을 실행하므로 보이는 모드만 받는다.
   - `BOT_BLOCKED_SOLUTION` 문구를 바꿨다: 끝까지 스크롤 → Edge `Ctrl+Shift+S` 전체 페이지 → 복사 → 1번 칸 `Ctrl+V`.
   - `getImageLimitWarning`(`pipeline-helpers.ts`)를 추가했다. 분할 후 장수가 Claude 20장·Ollama 8장을 넘으면 생성 전에 confirm을 띄운다. 그대로 두면 뒤쪽 장이 조용히 버려지기 때문이다.
   - 같은 칸의 기존 대비 미달 문구 2곳(전체 비우기, 파일 크기)도 고쳤다. Lighthouse 접근성 100.
6. 커머스API `detailContent` 확인 (공식 스펙 기준, 실호출 아님. 키가 없다):
   - 대상: 커머스API 2.90.1 문서의 `(v2) 채널 상품 조회` `GET /v2/products/channel-products/{channelProductNo}`.
   - 200 응답의 `originProduct`(원상품 정보 구조체)는 `required: ["detailAttribute","detailContent","images","name","salePrice","statusType"]`이다.
   - `detailContent: {title:"상품 상세 정보", type:"string"}`이다.
   - 같은 응답에 `images.representativeImage.url`·`optionalImages`, 상품정보제공고시(`productInfoProvidedNotice`, 상품군별 구조)도 있다.
   - 확인 방법: 문서 페이지 JS 번들(`b4260b07.45d5995d.js`)에 들어 있는 OpenAPI 스키마.
   - 남은 확인: `detailContent`의 실제 형식(SmartEditor HTML에 `<img>` 포함 여부 추정)과 위임 권한 범위. 둘 다 실호출로만 확인할 수 있다.
4. 주 시나리오: **자사 셀러 상품.** 스크래핑은 편의 기능이다. 따라서 수집 범위를 넓히는 일보다 공식 API(커머스API·WING)와 붙여넣기(P0-4)가 우선 후보다.

## 과정 기록
- 브리프는 처음에 Gemini를 "웹 없음"으로 적었다. 이전 문서의 기록을 그대로 따른 것으로, 사용자 지적 후 확인해 보니 `search_web`이 동작했다. 그래서 R1b(문서 조사)를 추가했다.
- Gemini R1b의 출처 URL 2건(네이버 약관, 법률신문)은 404였다. "확정"·"확인 필요 없음"으로 적은 주장 2건(커머스API `detailContent`, 잡코리아 사건번호)은 확인되지 않았다. Gemini가 R2에서 모두 철회했다(`verify-r1.md`).
- 원자료(응답 본문 52건, `log.tsv`)는 세션 스크래치패드에 있어 레포에는 없다. 핵심 수치는 `r1-claude.md` 부록 A에 있다.
