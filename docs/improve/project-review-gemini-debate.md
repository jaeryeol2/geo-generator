# 프로젝트 전반 리뷰 & 실용 가치 토론 (Claude × Gemini, 2026-10-17)

## 배경
프로젝트 개요·코드 리뷰·실사용 가치에 대해 Claude(Opus 5.5)와 Gemini(`agy`, `gemini-4-argon-high`)가 3라운드 토론.
진행: Gemini 독립 리뷰(r1) → Claude가 원본 레포 코드·외부 사실 직접 검증 후 반박(r2) → 수렴(r3).
원문: `project-review-gemini-debate/r1.md`, `r2.md`, `r3.md` (Gemini 출력 그대로, 링크만 레포 상대경로로 치환).

검증 시점 상태: `pnpm exec tsc --noEmit` 0 에러, `pnpm test` 179/179 통과, `pnpm lint` 이상 없음.

## 1. 프로젝트 개요
통 이미지 + 상품 URL + 메모 → VLM 2-pass(팩트 추출 temp 0.2 → creative pass temp 0.9) → 인라인 스타일 HTML / JSON-LD / GeoScore 생성.
별도로 Prisma 7 + SQLite 기반 로그인·관리자 서브시스템.

## 2. 코드 리뷰 (양측 합의, 코드로 검증된 것만)

| 심각도 | 위치 | 문제 |
|---|---|---|
| Critical | `src/proxy.ts:5`, `src/app/api/{extract/**,scrape,reevaluate,providers/status}` | 세션 검사 없음. `proxy.ts` matcher가 `/api` 제외 → 비로그인 사용자가 서버 `.env` 키로 유료 LLM 무제한 호출 가능. 세션 검사하는 API는 `admin/users` 2개, `auth/change-password`뿐. |
| Critical | `src/lib/scraper/url-scraper.ts` `renderWithHeadlessBrowser` | headless Chrome은 최초 URL만 `assertSafePublicUrl` 검사. 브라우저 내부 리다이렉트·iframe/fetch 서브리소스·DNS rebinding(TOCTOU) 미방어 (코드 주석도 인정). |
| High | `url-scraper.ts` `getSharedBrowser`, `src/app/api/scrape/route.ts:24-34` | 탭 동시성 제한 없음 → 동시 요청 시 OOM. `SsrfBlockedError` 같은 결정론적 에러에도 `diagnoseScrapeFailure`(LLM) 호출 → 비용 소모. |
| High | `src/lib/auth/jwt.ts:47`, `src/app/api/admin/users/[id]/route.ts:24-41` | `accessExpiresAt`은 로그인 시에만 확인, 만료일 변경 시 `tokenVersion` 미증가 → 만료 후에도 최대 7일 세션 유지. 문서상 "hard cutoff" 정의와 모순. 로그인 rate limit도 없음. |
| High | `src/app/api/reevaluate/route.ts:288`, `src/components/DataEditor.tsx:130-138`, `src/lib/ai/route-helpers.ts` `normalizeGeoScore` | 재평가 시 AI 자기채점 점수를 그대로 채택(서버·클라 모두, `recalcScore: false`). 세부 점수 누락 시 기본값 25/23/19/13/14 = 94점(S). "geoScore는 항상 클라이언트 재계산" 불변식 위반. |
| Medium | `src/lib/geo/scorer.ts` | `hasEvidence`가 단위별 `indexOf` 첫 등장만 검사 → 위음성. `h`/`w`/`v`/`g` 1글자 단위 → 위양성. jsonLd 항상 생성되므로 machineReadability 9점 사실상 무조건 지급. 결정론 루브릭 최고점 94(카테고리 Max 25와 불일치). |
| Medium | `src/lib/geo/jsonld.ts:107-129` | `price ?? 0`, `'Original Brand'`, `InStock` 하드코딩. 검증 전략 문서가 Rich Results Test 통과를 제3자 지표로 쓰려 하므로 날조 기본값이 지표 오염. (`buildArticleNode` 주석이 스스로 비판하는 "misleading structured data"를 `buildProductNode`가 범함.) |
| Medium | `src/lib/geo/generator.ts` | `segmentedImages`/`originalImages`/`recommendedPlacement`/`<img>` 전혀 렌더링 안 함. AGENTS.md의 "비주얼 + 시맨틱 표 하이브리드" 약속과 괴리. |
| Medium | `route-helpers.ts` `runCreativePass`, `src/lib/http/api-fetch.ts` | 2-pass 직렬, 각 300s 타임아웃. Docker/EC2 셀프호스팅에선 `maxDuration` 무효 → 클라이언트 310s가 먼저 끊고 서버는 2차 패스 비용 계속 소모(고아 요청). (Gemini 최초 "504" 기술은 Claude 반박으로 정정.) |
| Low~Medium | `route-helpers.ts` `buildDomainSchemaSection`, `useGeoPipeline.ts` | 스크랩 본문·캐시된 `domainBlockSchema`가 이스케이프 없이 프롬프트 삽입 → 같은 도메인 후속 진단에 오염 재주입. |
| PLAUSIBLE | `src/app/api/extract/route.ts:9-18` | `req.url`이 Host 헤더로 조립된다면 Host 조작으로 내부망 JSON POST + 응답 그대로 반환(full-response 프록시). 재현 테스트 필요. `providerId` 화이트리스트로 즉시 차단 가능. (`../admin/users` 경로 순회 주장은 철회: 오리진 고정 + 쿠키 미전달 → 403.) |

미검증: Gemini 주장 "`assembleConsistentData`(`route-helpers.ts:996-999`)가 `parsed.specifications`를 block items로 덮어씀" — Claude 미확인.

## 3. 실용 가치 토론

### 직접 확인한 외부 사실 (2026-10-17, curl)
- `smartstore.naver.com/robots.txt`, `brand.naver.com/robots.txt`: GPTBot, OAI-SearchBot, PerplexityBot, Google-Extended, ClaudeBot, Claude-SearchBot, meta-externalagent, Applebot-Extended, CCBot, DaumRAGBot 전부 `Disallow: /`, `User-agent: * Disallow: /`. Googlebot / Googlebot-Image / StoreBot-Google만 Allow.
- `www.coupang.com/robots.txt`: 일반 UA curl에도 Akamai 403.

→ 오픈마켓(스마트스토어·쿠팡)에서 본문 구조화의 GEO 효과는 최대 "구글 한 곳" 수준. ChatGPT Search / Perplexity / Claude는 직접 크롤링 불가.
→ 진단모드가 `Disallow: /`인 타사 스토어를 puppeteer로 긁는 것(검증 전략 문서의 "자사든 타사든" 데모)은 robots/약관·법적 리스크.

### 쟁점별 결론
1. **가치 프레임**: Claude — "GEO 도구"보다 "이미지에 갇힌 사실의 텍스트화"(웹 접근성, 상품정보제공고시 입력 보조, 일반 검색 색인)가 측정 가능한 가치. Gemini 반박 — 현재 출력에 이미지가 없어 접근성 효과 0이고, 기존 통이미지 아래 표를 붙이면 화면 중복, `display:none`이면 스크린리더도 못 읽음. 원본 디자인 파일(PSD/Figma) 보유 브랜드는 역추출 불필요.
   → **합의**: 산출물을 "이미지 + `segmentedImages[].alt` + 시맨틱 블록 조립 HTML"로 바꿔야 접근성 명분 성립. 타겟은 "원본 파일 유실된 레거시 SKU 대량 보유 대행사·중견 자사몰". 병목은 VLM 비용(Flash급 건당 수십~수백 원)이 아니라 4~5분 지연과 추출 신뢰도.
2. **자사몰 피벗**: 합의. MVP = 레거시 통이미지 일괄 추출 → 자사몰 상품 DB·상품정보제공고시용 CSV/JSON export + 카페24 ScriptTag 기반 동적 JSON-LD. 읽기전용 일괄 진단 단독은 리드 마그넷일 뿐 수요 검증 안 됨.
3. **오프페이지 시딩**: Gemini가 "시딩 자동 발행" 제안 철회(공정위 추천·보증 심사지침/뒷광고, 아스트로터핑 리스크). `externalSeedingContent`는 경제적 이해관계 표시문구 강제 삽입된 공식 블로그·보도자료 초안으로 한정.
4. **독립 지표**: Live Prompt Probing(실제 Perplexity/ChatGPT/Gemini에 타겟 질의 주기 실행, 자사·경쟁사 인용 실측)을 메인급 기능으로. 현재 유일한 독립 지표.
5. **GeoScore**: 총점·S~D 등급 폐지, 항목별 Pass/Fail 구조화 체크리스트로 대체. reevaluate LLM 자기채점 즉시 제거.
6. **파이프라인 경량화**: creative pass(시뮬레이션·시딩 카피)를 기본 추출에서 분리, 요청 시에만 실행.
7. **파일럿 `display:none`**: 문서상 사이트 소유자 결정 + 리스크 고지였으나, 파일럿 측정 자체가 숨김 텍스트로 오염됨 → 지침 폐기 합의.

### 미검증 가설 (출처 없음, 실측 필요)
- 네이버 쇼핑은 상세 본문 텍스트를 랭킹에 거의 반영 안 함
- 한국 쇼핑 검색에서 구글 비중 한 자릿수
- 스마트스토어 상품의 Google AI Overviews 참조는 본문 표가 아닌 메타데이터/Merchant 피드 위주
- 카페24 Edibot 무료 제공

## 4. 우선순위 로드맵
1. **[P0 보안]** `/api/extract/**`·`scrape`·`reevaluate`·`providers/status` 세션 검사 + rate limit, `verifyAuthToken`에서 `accessExpiresAt` 확인, 만료일 변경 시 `tokenVersion` 증가, 로그인 rate limit, `providerId` 화이트리스트 — `src/proxy.ts`, `src/lib/auth/jwt.ts`, `src/app/api/admin/users/[id]/route.ts`, `src/app/api/auth/login/route.ts`, `src/app/api/extract/route.ts`
2. **[P0 보안/안정성]** headless 요청 인터셉트로 리다이렉트·서브리소스 SSRF 차단, 탭 세마포어, 결정론적 에러 시 LLM 진단 중단, robots.txt 준수 — `src/lib/scraper/url-scraper.ts`, `ssrf-guard.ts`, `src/app/api/scrape/route.ts`, `src/lib/ai/diagnose.ts`
3. **[P1 정확성]** reevaluate 자기채점 제거, GeoScore → Pass/Fail — `src/lib/geo/scorer.ts`, `src/app/api/reevaluate/route.ts`, `src/components/DataEditor.tsx`, `route-helpers.ts`
4. **[P1 정확성]** JSON-LD 날조 기본값 제거 → 생략 + 경고, 검증 문서 `display:none` 지침 폐기 — `src/lib/geo/jsonld.ts`, `src/components/CodeExportPanel.tsx`, `docs/executive-validation/validation-and-reporting-strategy.md`
5. **[P2 아키텍처]** creative pass on-demand 분리, 프롬프트 외부 텍스트 이스케이프 — `route-helpers.ts`, `src/app/api/extract/*/route.ts`, `src/hooks/useGeoPipeline.ts`
6. **[P2 피벗]** 이미지+alt 조립 HTML, 상품 DB·고시용 CSV/JSON export, ScriptTag JSON-LD — `src/lib/geo/generator.ts`, `CodeExportPanel.tsx`, `src/types/product.d.ts`
7. **[P3 피벗]** Live Prompt Probing 모듈 신설, 시딩 초안기 공정위 문구 강제 — `route-helpers.ts`, `src/components/AiSearchSimulator.tsx`

## 5. 점수

| 항목 | Gemini | Claude |
|---|---|---|
| 엔지니어링 완성도 | 6.0 | 6.5 (테스트·문서 우수, 보안 구멍이 감점) |
| 현 상태 시장 가치 | 4.5 | 4.0 |
| 합의 피벗 실행 시 잠재 가치 | 8.0 | 6.5 |

남은 이견: 피벗 후 잠재 가치. Claude는 "레거시 SKU 대행사" 고객층 실재 여부와 Live Prompt Probing 운영 비용이 미검증이라 8.0은 낙관적이라 봄.

## 참고: Gemini 출력 중 사실 오류
- 존재하지 않는 `src/components/GeoSimulator.tsx` 인용 (실제 `AiSearchSimulator.tsx`)
- "인라인 테마 4종" 언급 — 이미 제거됨 (`docs/improve/site-theme-only.md`)
