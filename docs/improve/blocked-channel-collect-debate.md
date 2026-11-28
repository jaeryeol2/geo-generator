# 토론 결론: 수집 불가 사이트의 상품 정보를 가져올 방법 (2026-10-24)

참가: Gemini 4 Argon High(agy, 웹 접근 없음) × Claude Opus 5.5(서브에이전트, 웹 조사). 진행·실측·판정: Claude 메인 세션. 2라운드. 원문: `blocked-channel-collect-debate/`(`brief.md`, `r1-*.md`, `verify-r1.md`, `r2-*.md`, `robots/`).
선행: `unscrapable-sites.md`. 이전 사용자 결정(우회 금지, 북마클릿 제외, 붙여넣기 HTML·WING·iframe 병합 원복)은 전제로 유지했다.

## 결론 한 줄
우회 없이 **서버가 차단 사이트를 여는 방법은 없다.** 차단 7개 채널의 실제 해법은 **MD가 화면을 캡처해 붙여넣는 이미지 경로를 쉽게 만드는 것**(P0, 약 1일)이고, 크롬 확장은 진단 모드 수요가 확인될 때만(P2).

## 핵심 발견
1. **현재 코드가 "우회 금지" 원칙을 어기고 있다** (양측 독립 지적, 진행자 확인).
   - `url-scraper.ts` `obtainPageHtml`(819)은 headless가 403/429여도 `fetchWithBypass`(399)로 넘어간다.
   - `fetchWithBypass`는 `BROWSER_HEADERS`(35-61)의 위장 Windows Chrome 124 UA + `Sec-Ch-Ua` → iPhone Safari 순으로 재시도한다.
   - 원인: 원복 커밋 43129b4가 `ua-keep-or-revert` D안(투명 UA, `tool-identity.ts`)까지 되돌렸다. `unscrapable-sites.md`의 "우회 안 함" 서술과 불일치.
2. **robots.txt 실측** (`verify-r1.md` §2): 스마트스토어·SSG·지그재그·11번가는 `User-agent: *` → `Disallow: /`. 이름이 적힌 봇(Googlebot, 일부는 `Claude-User`)만 허용. 지금 "되는" 11번가도 일반 규칙상 금지 대상. 쿠팡·올리브영·에이블리는 robots.txt 자체가 403.
3. **robots 허용 ≠ WAF 통과**: SSG는 `Claude-User`를 허용하지만 Anthropic 측 fetcher(근사 측정)에 403. G마켓·올리브영도 403, 스마트스토어는 도구가 도메인 거부.
4. **AI 제공자 fetch 경로는 지금 쓸 수 없다**: 서버 `.env`에 `ANTHROPIC_API_KEY`가 없어 Claude `web_fetch`는 배포 환경에서 동작 자체를 안 한다. Gemini `urlContext`는 4대 채널 실패(기존 실측).
5. **공식 API는 진단 모드(타사 상품)에 쓸 수 있는 게 없다.** 운영 모드도 쿠팡 WING 수준의 키 운영 부담(기존 토론). 네이버 커머스API 조회 응답의 `detailContent` 포함 여부는 여전히 확인 필요.
6. **이미지 경로는 대부분 이미 있다**: `sliceLongImage`(`lib/image/slicer.ts:189`)가 2400px 청크·200px 겹침으로 긴 이미지를 자른다. 없는 건 클립보드 붙여넣기(`onPaste` 0건)뿐.
7. **새 리스크**: Claude는 이미지 20장(`claude/route.ts:69`), Ollama는 8장 초과분을 조용히 버린다. 레티나 장문 캡처(예: 2560×80,000)는 약 36청크 → 페이지 하단(고시정보)이 빠진다.

## 쟁점별 진행자 판정
| 쟁점 | Gemini | Claude | 판정 |
|---|---|---|---|
| 차단 채널 주 경로 | 이미지 캡처 + `Ctrl+V` (P0) | R1 확장 P1 → R2에서 캡처 P0 수용 | **합의: 캡처 P0.** 확장은 P2 |
| 확장이 북마클릿 UX 거부 사유를 해결하나 | 해결 | 해결(웹스토어 unlisted 1클릭 설치, `activeTab` 무경고) | 합의. 단 회사 PC 확장 정책은 새 리스크 → 시연 게이트 |
| 지그재그 | R1 "정직한 최소 헤더 fetch" → R2 철회 | node fetch는 헤더 무관 0바이트 → 효과 없음. curl류 클라이언트 교체는 경계선 | **기각(기본값).** 사이트의 클라이언트 필터를 클라이언트 교체로 통과하는 구조 + robots `*` Disallow. 캡처로 처리 |
| Claude `web_fetch` | "실측으로 실효성 없음 확정" | P0에서 제외, 키 생기면 지그재그 1건만 확인 | Claude 안 채택. **보정**: 진행자 측정은 Claude Code WebFetch 근사였으므로 "부정적 신호"이지 확정 아님 |
| 11번가 상세 iframe | P0 | P1(iframe 출처 측정 + 원복 사유 확인 후) | **P1.** 출처 미측정, 같은 코드가 사유 미기록으로 원복된 이력. 상세 이미지는 그사이 캡처로 메울 수 있음 |
| 블록 시 Gemini `urlContext` 생략 | P1 | 동의 | P1 |

## 권고안
| 등급 | 내용 | 변경 파일 | 공수 |
|---|---|---|---|
| P0-1 | 위장 UA·프로필 재시도 제거, `blocked`면 fetch 폴백 없이 즉시 실패. 투명 UA(D안) 복원 | `lib/scraper/url-scraper.ts`, `lib/scraper/tool-identity.ts`(git 복원), `lib/scraper/image-fetch.ts`, 테스트 1 | 0.5일 |
| P0-2 | 1번 이미지 칸 `Ctrl+V` 붙여넣기 (`clipboardData.files` → 기존 `onFilesSelect`) | `components/MultiInputPanel.tsx` | 0.25일 |
| P0-3 | 차단 안내: Edge `Ctrl+Shift+S` → 전체 페이지 → 복사 → `Ctrl+V` / Chrome은 DevTools "Capture full size screenshot" 파일 드롭 / "상세 영역까지 스크롤 후 캡처" | `url-scraper.ts` `BOT_BLOCKED_SOLUTION` | 0.1일 |
| P0-4 | 분할 청크가 엔진 상한(Claude 20, Ollama 8) 초과 시 경고 | `hooks/useGeoPipeline.ts` 또는 `lib/generator/pipeline-helpers.ts` | 0.25일 |
| P1-1 | `blocked`면 Gemini `urlContext` 생략(지연 절감) | `lib/ai/route-helpers.ts` | 0.5일 |
| P1-2 | 11번가 iframe 출처 측정 → 같은 호스트면 iframe 병합만 복원 | `url-scraper.ts` | 0.5일 |
| P2 | 크롬 확장(unlisted, `activeTab`+`scripting` `allFrames`) - 트리거: 차단 채널 **진단 모드** 수요 또는 캡처 반복 부담. 캡처는 "스펙이 HTML 텍스트인가 통이미지인가"를 구분 못 해 진단 근거를 잃음 | `extension/`(신규), `/api/scrape` 입력 분기 | 3~4일 |
| P2 | Claude 키 확보 시 지그재그 `web_fetch` 1건 확인 / WING 파일럿(기존 게이트) | - | - |
| 기각 | curl류 클라이언트 교체, Gemini `googleSearch`로 상세 수집(다른 페이지 혼입), 상용 데이터·언블로커, 데스크톱 헬퍼, 제휴 대기 | - | - |

## 사이트별 커버리지 (P0 이후)
| 사이트 | 경로 | 상세 이미지 | 진단 모드 "통이미지 여부" 근거 |
|---|---|---|---|
| 쿠팡·스마트스토어·SSG·올리브영·에이블리 | 캡처 → 붙여넣기 | 예 | 없음(P2 확장) |
| G마켓/옥션 | 캡처 | 예(상세 iframe이 높이 자동형일 때 - 확인 필요) | 없음 |
| 지그재그 | 캡처 | 예 | 없음 |
| 11번가 | 기존 스크랩 + 상세는 캡처, P1-2 후 iframe 병합 | P1-2 후 예(같은 출처일 때) | 있음 |

## 법·약관 (2차 자료 기준, 원문 확인 필요)
- 대법원 2022. 5. 12. 선고 2021도1533(여기어때-야놀자): 정보통신망법 제48조 침입 여부를 "보호조치·이용약관 등 객관적으로 드러난 사정"으로 판단. 저작권법 DB제작자 권리는 "상당한 부분" 복제가 요건.
- 부정경쟁방지법 카목(데이터)은 한정제공데이터 대상 → 공개 상품 페이지에 적용될지 확인 필요, 실제 쟁점은 파목(성과 무단사용) 가능성(추정).
- 캡처 경로는 서버가 대상 사이트에 접속하지 않으므로 이 쟁점 밖. 각 사 약관의 "자동화 수단" 조항이 사용자 브라우저 확장까지 금지하는지는 확인 필요(P2 착수 전).

## 사용자 결정 필요
1. 43129b4가 위장 UA·재시도까지 되돌린 것이 의도인가? 아니면 P0-1 진행. 의도라면 "우회 금지" 원칙을 개정해야 한다.
2. robots.txt `User-agent: *` Disallow를 수집 판단에 반영하는가? 반영하면 11번가 서버 스크랩도 멈춰야 한다.
3. 원복된 iframe 병합의 원복 사유(코드 문제 / 범위 문제)? → P1-2 설계가 갈린다.
4. 차단 채널에서 **진단 모드**가 실제로 필요한가? 필요하면 P2 확장을 앞당긴다.

## 남은 실측
- 1280×20,000 / 2560×80,000 PNG 붙여넣기 시 슬라이서 처리 시간·브라우저 디코딩 한도(미측정 - 아주 큰 이미지는 브라우저가 디코딩을 거부할 수 있음, 추정).
- G마켓 `ItemDetailV2`가 Edge 전체 캡처에 포함되는지.
- 11번가 상세 iframe `src` 호스트.
- Lightsail(데이터센터 IP)에서 11번가·무신사 등 현재 되는 사이트 재측정(기존 미완 과제).

> **정정 (2026-10-24)**: 이 문서의 "지그재그는 서버 수집 불가 → 캡처"와 "11번가 iframe 출처 미측정"은 `code-scrape-paths-debate.md` 실측으로 대체됨(지그재그·11번가 상세 모두 정직한 단발 요청으로 열림).
