# 토론 브리프: Gemini 모델 선택 + URL 스크래핑 범용성/성능 리뷰 (2026-10-23)

## 프로젝트 요약
Next.js 16 B2B 내부 툴. 상품 상세 "통 이미지"/상품 URL/수기 메모 → VLM(Gemini/OpenAI/Claude/Ollama) 2-pass 추출(팩트 pass temp 0.2 → 크리에이티브 pass temp 0.9) → 인라인 HTML + JSON-LD. 사용자 한국, 소수, 한국 커머스(네이버 스마트스토어, 쿠팡, 11번가, G마켓, 카페24/고도몰 자사몰, 올리브영, 무신사 등) 상세페이지가 주 대상. 배포: AWS Lightsail 서울 4GB/2vCPU 단일 VM, Docker(시스템 Chromium).

## 주제 1: Gemini 모델 - `gemini-4-argon` vs `gemini-3.8-flash`
현재: 기본값 `gemini-3.6-flash` (`.env` `GEMINI_MODEL=gemini-3.6-flash`). 코드상 `process.env.GEMINI_MODEL`이 UI에서 넘어온 `modelName`보다 우선.
사용처 3곳: 추출 팩트 pass(`callGeminiApi`, 이미지 + 선택적 `urlContext` 도구), 크리에이티브 pass(`responseMimeType: application/json`, `thinkingConfig: { thinkingBudget: 8000 }`), `diagnose.ts`(스크래핑 실패 안내문), `reevaluate`. 요청 타임아웃 300s.

Claude가 공식 문서(ai.google.dev, 2026-10-23 조회)에서 확인한 사실:
| 모델 | 상태 | 입력 $/1M | 출력(사고 포함) $/1M |
|---|---|---|---|
| gemini-4-argon | Stable, 플래그십 추론 | $2.00 (~11/30), $4.00 (12/1~) | $10 → $20 |
| gemini-3.8-flash | Stable, 최상위 Flash | $0.75 (~12/31), $1.50 (2027/1/1~) | $3.75 → $7.50 |
| gemini-3.6-flash (현재) | Stable, 이전 세대 Flash | 3.8-flash와 동일 | 동일 |
- 세 모델 모두 `urlContext` 지원(요청당 URL 20개, URL당 34MB, 이미지/PDF/HTML).
- 사고(thinking) 문서는 `thinking_level`(low/medium/high, 기본 medium)만 설명. 코드가 쓰는 `thinkingBudget`이 Gemini 4/3.8에서 받아지는지 문서상 불명 → Claude가 실측 예정.
- 정가 기준 gemini-4-argon은 3.8-flash 대비 약 2.7배(12/1부터 입력·출력 모두 정가 비교).

## 주제 2: URL 스크래핑이 "전방위적으로" 적용되는가 + 코드 리뷰 + 성능
파일(토론 당시 `files/`에 둔 src 사본, 토론 후 삭제 - 원본은 `src/lib/scraper/`, `src/app/api/scrape/`, `src/lib/ai/`): `files/url-scraper.ts`(892줄), `files/html-text.ts`, `files/ssrf-guard.ts`, `files/scrape-route.ts`, `files/pipeline-helpers.ts`, `files/route-helpers-sources.ts`(프롬프트 Source B 섹션), `files/diagnose.ts`, `files/gemini-route.ts`.
흐름: `/api/scrape` → `scrapeProductUrl` → SSRF 검사 → `renderWithHeadlessBrowser`(공유 puppeteer 브라우저, 새 탭, `networkidle2`, 20s) 실패 시 → `fetchWithBypass`(UA 2종 × 수동 리다이렉트, hop마다 SSRF 재검사, 8s) → cheerio: 메타/JSON-LD/table 스펙 추출 + `cleanHtmlToText`(노이즈 셀렉터 제거, 35,000자 컷) → 봇 차단 판정 → 실패 시 `diagnoseScrapeFailure`(AI 호출) 후 422.
Claude/Gemini 추출 라우트는 스크래핑 실패 시에도 모델 자체 URL fetch(web_fetch/urlContext)로 보완, OpenAI/Ollama는 중단.

검토 관점:
- 한국 주요 커머스 상세페이지에서 실제로 상품 정보가 들어오는가 (iframe 상세, lazy-load, 봇 방어, 상세 이미지 속 텍스트, SPA).
- 제품 미션은 "이미지에 갇힌 텍스트"인데 URL 경로가 그 이미지를 VLM에 넘기는가.
- 버그/오판 가능성 (봇 차단 판정, 폴백 조건, 텍스트 컷 위치 등).
- 성능: 지연(최악 경로), 메모리, 동시성, 리소스 로딩.

## 공통 규칙
- 코드는 `files/`를 직접 읽고 근거에 파일명:줄 또는 함수명을 단다. 추측은 "추정"으로 표시.
- 불확실한 외부 사실은 "확인 필요". 지어내지 말 것.
- 주제 1은 하나로 권고(필요하면 용도별 분리 권고 가능). 주제 2는 우선순위(P0/P1/P2) 붙인 문제 목록 + 최소 수정안.
- 이 단계(소수 내부 사용자)에 맞게 과잉 설계 지양.
- Gemini 측 참가자는 자기 모델 계열을 평가하게 되므로 근거 중심으로 중립 유지.
- 한국어로 작성.
