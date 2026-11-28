# R2 (최종) - Claude 입장

근거: `r1-gemini.md`, `verify-r1.md`(올리브영·G마켓은 headful에서 상세 이미지 렌더, G마켓 상세는 같은 오리진 iframe `ItemDetailV2`, 서버 이미지 다운로드 12/12 성공, 쿠팡은 자동화 브라우저 403, 스마트스토어 상세 DOM은 확인 필요). R1 코드 주장 5건은 모두 검증됨.

## 양보 (명시)
1. **엔드포인트**: 별도 `/api/scrape/html` 대신 Gemini 안인 `/api/scrape`에 `rawHtml` 추가를 채택. 인증(`requireUserSession`)·응답 모양·클라이언트 실패 처리(`onScrapeErrorTrigger`)가 이미 있어 파일이 하나 줄어듦.
2. **북마클릿은 P0**로 올림(R1에선 P1). 근거: verify-r1에서 G마켓 상세가 iframe 안에 있음. DevTools "Copy outerHTML"은 iframe 문서를 포함하지 않으므로, 북마클릿 없이는 G마켓 상세가 비어서 들어옴.
3. Gemini 신규 지적 수용: `aria-label`을 "AI 인용 핵심 식별값"으로 단정하는 문구(`generator.ts:235-236`, `CodeExportPanel.tsx:297-306`)는 근거 없음. 엔진 선택기가 3곳에 중복됨(Header/EngineTabBar/MultiInputPanel). JSON-LD 예시는 기본 접힘. 편집기와 프리뷰를 한 화면에.

---

## 주제 1 최종
**형태**: `POST /api/scrape { url, rawHtml? }`
- `rawHtml`이 있으면 `obtainPageHtml`을 건너뛰고 `parseProductHtml(rawHtml, url)`(url-scraper.ts:915-962에서 분리한 순수 함수)을 호출. 기존 URL 경로도 같은 함수를 쓰도록 바꿔 동작 동일성을 유지하고 회귀 테스트 1개.
- **크기**: 현재 `req.json()`(route.ts:16)은 파싱 전 길이 검사가 없음. `req.text()`로 받아 **5MB 초과 시 413**, 그다음 `JSON.parse`. G마켓 실측 outerHTML 1.49MB(iframe 병합 전)라 5MB면 여유 있음(추정).
- **실패 시 AI 진단 호출 금지**: `rawHtml` 경로 실패에는 `diagnoseScrapeFailure`를 부르지 않음. 이유는 두 가지. 사용자가 붙여넣은 신뢰 불가 HTML 조각(`rawHtmlSnippet`)이 또 다른 LLM 프롬프트로 흘러가고, 최대 300s를 기다리게 됨. 정적 문구("상품 페이지가 아니거나 내용이 비어 있습니다")로 대체.
- **정적 이미지 수집**: `img`의 `src`/`data-src`/`data-original`/`srcset` 중 `https:`만 받음. `a[href]` 안의 이미지는 제외(기존 규칙). `width`/`height` 속성이 있고 600 미만이면 제외. 중복 제거, 최대 20장 → `detailImageUrls` → 기존 "이미지 가져오기" → `/api/scrape/image`.

**북마클릿 (P0, 약 20줄)**: 사용자가 끝까지 스크롤한 뒤 클릭.
1. `document.documentElement.cloneNode(true)`로 문서 복제.
2. 원본 문서와 각 같은 오리진 iframe에서 `img.currentSrc || img.src`(브라우저가 이미 절대 URL로 계산한 값)를 복제본의 `src`에 기록. iframe 안의 상대 경로가 부모 기준으로 잘못 해석되는 문제를 막기 위함.
3. `iframe.contentDocument`가 읽히면(같은 오리진) `<section data-geo-iframe="원래 src">` + 그 body HTML을 복제본 body 끝에 추가. 다른 오리진이면 예외를 잡고 건너뜀.
4. `<meta name="geo-source-url" content="location.href">`를 넣고 `navigator.clipboard.writeText`. 실패하면 `prompt()`에 문자열을 띄워 수동 복사.
- Chrome에서 `javascript:` 북마클릿에 쇼핑몰 CSP가 적용되는지는 확인 필요. 막히면 안내: "DevTools → `<html>` 우클릭 → Copy outerHTML"(iframe 내용은 빠짐을 함께 고지).

**모달 문구 수정 (P0, 즉시)**: `GeneratorModePanel.tsx:109`의 "루트 `<div>` HTML을 3.메모에" 안내를 아래로 교체.
> "이 쇼핑몰은 자동 수집을 막아 둡니다. ① 상품 페이지를 끝까지 내린 뒤 [상세페이지 복사] 버튼을 눌러 아래 칸에 붙여넣거나, ② 상세 이미지를 캡처해 1번에 올려주세요."

단, 현재 `diagnoseScrapeFailure`가 돌려주는 `errInfo.solution`이 기본 문구보다 우선함(`errInfo.solution || defaultSolution`). 봇 차단으로 판정된 경우에는 AI 진단을 생략하고 정적 문구를 쓰는 것까지 같이 해야 실제 화면이 바뀜(선행 토론 P1과 합침). 메모(Source C)에는 서버 측 길이 상한을 추가.

**프롬프트 인젝션**: 위협 주체는 사용자(로그인한 내부 직원)가 아니라 **붙여넣은 페이지의 작성자**. 즉 URL 스크래핑과 같은 위험도이므로 새 방어층을 만들지 않고 기존 경계를 그대로 적용.
- 텍스트는 `cleanHtmlToText`를 거쳐 Source B 구분자 안에 넣고, 35,000자 상한 유지.
- 2차 creative pass는 원문을 보지 않음(`buildCreativePassPrompt`, route-helpers.ts:1098-1102).
- `isInputConsistent`로 입력 상품 불일치를 감지.
- `isBotBlockedOrErrorPage` 재사용.
- CSS로 숨긴 텍스트는 cheerio가 구분하지 못함(한계로 명시). 이 HTML은 렌더하지 않음(XSS 경계 유지).

**범위 밖**: 쿠팡·스마트스토어는 실사용 Chrome에서 검증한 뒤 지원 채널로 명시. 공식 판매자 API는 P2.

---

## 주제 2 최종
| 항목 | 판정 |
|---|---|
| "AI 인용 가능성 %" 배지 | **P0 삭제** (양측 합의) |
| 시뮬레이터 | **P0** 제목에 "가상 예시(실제 AI 검색 결과 아님)" 표기, "SearchGPT / Perplexity" 실명 제거, "인용되는 과정입니다" → "이런 질문에 답할 근거가 페이지에 있는지 보여주는 예시" |
| 등급 라벨 | **P0** "최우선 인용/인용률" 삭제 → "구조화 완결성" 계열(Gemini 명칭 수용) |
| 폴백값 92/'S'(GeoScoreCard:57), 28/94(route-helpers:757,767) | **P0 제거**. 값이 없으면 카드를 숨김 |
| `aria-label` 단정 문구 | **P0 완화** ("접근성·구조 표시용") |
| **AS-IS 점수** | **수치 삭제, 진단 문구·이슈만 유지.** 프롬프트가 25-50점·C/D를 강제하는 한(route-helpers:138) 측정이 아니라 연출임. 같은 scorer로 AS-IS를 재려면 기존 페이지를 별도로 추출해야 하므로 지금은 과잉. |
| 채널 안내 | **P0** 도메인→문구 표 1개. 스마트스토어: "ChatGPT·Claude·Perplexity 수집 차단, Google 검색 경로만". 쿠팡·올리브영·G마켓: "AI 검색 수집 가능성 낮음(추정)". "WAF" 같은 용어는 MD 화면에 쓰지 않음. "외부 확산 필수" 같은 단정도 피함(효과가 미검증이므로) |
| JSON-LD 9점 | Gemini 지적보다 문제가 큼. 클라이언트가 `jsonLd`를 **항상 재계산**하므로(ExternalVLMProvider) 이 9점은 거의 모든 결과에 부여되는 상수항(추정). 채널 조건부 처리가 아니라 **배점에서 제거**(P1, scorer 테스트 갱신). 오픈마켓에선 어차피 주입 불가. |
| "[원문 대조 필요]" 부분 문자열 검사 | **원안 기각, 축소판만 P1.** 주 경로는 이미지 입력이라 텍스트 원문이 없거나 짧음 → 부분 문자열 검사는 이미지에서 읽은 사실을 거의 전부 오탐으로 표시해 배지가 무의미해짐. 표현 바꾸기·띄어쓰기·단위 차이도 오탐. 축소판: **텍스트 소스(B/C)가 있을 때만**, 값 안의 **숫자+단위 토큰**이 텍스트 소스에 없으면 "수치 확인" 표시. 표시광고 위험이 큰 건 수치이기 때문. "캥거루형" 같은 형용 과장은 못 잡음(한계 명시). |

**실험 (P2, 양측 설계 병합)**: 허용 채널 10 + 스마트스토어 10. 질의는 적용 전에 동결(툴 생성 3 + 사람 작성 3). 측정 순서:
1. 서버 로그의 AI 크롤러 방문(자사몰).
2. Google에서 테이블 고유 구절 검색으로 색인 확인(Gemini 안).
3. 엔진별 3회 반복 인용 기록, 2~6주.
4. 스마트스토어 대조군에서 ChatGPT·Perplexity 인용이 0인지 확인.
5. 팩트 정밀도 20건.
표본이 작아 큰 효과만 검출 가능하다는 점을 명시.

---

## 주제 3 최종 (병합)
**미생성 초안 폐기 규칙 판정**: `.claude/rules/tech-stack.md`(Client-Side Session Persistence)와 `useGeoPipeline.ts:292-321`의 의도된 규칙임. 근거는 두 가지. (a) 새로고침이 진행 중 요청을 어차피 끊음. (b) 결과 없는 초안의 이미지 blob이 IndexedDB에 쌓이는 것을 막음. Gemini가 말한 "실수로 F5 눌러 메모·이미지 소실"은 실제 마찰이지만, 규칙을 뒤집으면 복원/폐기 경계·`SESSION_PAYLOAD_VERSION`·restore gate를 다시 설계해야 함. **결론: 규칙 유지, 대신 입력이 있고 결과가 없는 상태에서 `beforeunload` 확인창(P0, 브라우저 기본 기능 수 줄)**. 실제 복원은 사용자 불만이 반복될 때 규칙 문서를 고친 뒤에 진행.

**P0** (문구·배치 위주, 로직 변경 적음)
1. 차단 모달 문구 교체 + 봇 차단 시 AI 진단 생략 + `rawHtml` 붙여넣기 + 북마클릿 (주제 1)
2. 주제 2 P0 일괄(가짜 %·AS-IS 수치·폴백값·등급 라벨·시뮬레이터 표기·채널 안내)
3. 프리뷰 상단에 고정 "HTML 복사" 버튼, JSON-LD 예시는 기본 접힘, 오른쪽 칸의 점수·시뮬레이터는 접이식으로 내림
4. 용어 교체: "기존 퍼블리싱 DOM"→"기존 상세페이지 HTML(선택, 배치 참고)"(기본 접힘), 헤더 문구, Non-Branded/Zero-Fluff/Structural Skepticism/Pure Visual Asset → "1단계 상황 검색/2단계 스펙·인증 확인/3단계 실사용 질문" 등
5. 대기 화면에 경과 초 표시, `beforeunload` 확인창

**P1**
1. 1차 패스 결과 먼저 응답(백오피스 HTML은 1차 결과만으로 결정됨), 2차는 후속 요청
2. 편집기와 프리뷰를 좌우 분할로 통합
3. 엔진 선택기 3곳 → 1곳(작업 영역)
4. JSON-LD 9점 배점 제거, 숫자 토큰 "수치 확인" 표시
5. color-contrast 25건 (Gemini는 P0 주장. 기능 마찰보다는 낮다고 보지만, 다른 수정과 같은 파일이면 함께 처리)
6. 생성 실패 시 재생성 횟수 미차감 여부 확인 후 수정

**P2**
1. 2차 패스만 다시 생성하는 버튼(Gemini 안)
2. 효과 실험
3. 채널별 붙여넣기 호환성 가이드(SmartEditor ONE의 인라인 HTML 지원 여부부터 실측, 확인 필요)
4. 공식 판매자 API
