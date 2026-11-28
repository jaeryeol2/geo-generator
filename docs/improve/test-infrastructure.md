# 테스트 인프라 도입

## 배경
프로젝트에 자동화 테스트가 0개였다(`chrome-devtools` MCP 라이브 브라우저 검증에만 의존). 완성도 점검 중 발견된 갭으로, 보안/핵심 로직에 회귀 안전망이 없었다.

## 결정: `node:test` + 기존 `tsx`, 새 의존성 0개
Node 24(런타임 버전)에 내장된 `node:test`를 테스트 러너로 채택하고, 이미 devDependency로 있던 `tsx`로 TypeScript를 그대로 실행한다. Vitest/Jest 등 신규 패키지를 추가하지 않는다 — 프로젝트 빌드 원칙(이미 설치된 도구/stdlib로 해결 가능하면 새 의존성 금지)을 따른 것.

- 스크립트: `npm run test` → `dotenvx run -- tsx --test --experimental-test-module-mocks "src/**/*.test.ts"`
  - `dotenvx run`: 기존 스크립트들과 동일하게 `.env` 주입(JWT 테스트가 `AUTH_JWT_SECRET`을 씀).
  - `--experimental-test-module-mocks`: ESM 모듈 목킹(`node:test`의 `mock.module()`) 활성화 플래그. 이 기능이 Node 버전 업그레이드로 stable/제거될 경우 재확인 필요.
- 테스트 파일은 대상 소스 파일과 같은 디렉토리에 `<name>.test.ts`로 colocate.

## 모듈 목킹 패턴 (DB/네트워크 등 외부 의존성이 있는 순수 로직 테스트)
`lib/auth/jwt.ts`의 `verifyAuthToken`은 내부에서 `prisma.user.findUnique`를 호출한다. 실제 DB를 건드리지 않고 테스트하기 위해 `node:test`의 `mock.module('@/lib/db/prisma', { namedExports: {...} })`로 스텁한다. 같은 패턴이 `pipeline-helpers.test.ts`(`@/lib/http/api-fetch`, `@/lib/image/slicer`)와 `providers.test.ts`(`@/lib/http/api-fetch`)에도 쓰인다.

재로드 자체의 "이전 mock 해제 → 새 mock 적용" 부기는 `lib/test-utils/mock-modules.ts`의 `createMockReloader()`로 공유한다 - 각 테스트 파일이 모듈 스코프에서 `const applyMocks = createMockReloader();`로 한 번 호출해 **자기 파일 전용** reloader를 만든다. (첫 구현은 이 상태를 모듈 레벨 `let activeMocks` 하나로 여러 파일이 공유하게 했었는데, 코드리뷰 지적대로 지금은 `node:test`가 파일마다 별도 프로세스로 격리해줘서 우연히 안전했을 뿐인 잠재 버그였다 - 격리 설정이 바뀌면 한 파일의 mock 해제가 다른 파일의 아직 쓰이는 mock까지 지워버릴 수 있었다. 팩토리로 바꿔 파일별 격리를 명시적으로 보장하도록 수정.)

주의점(재사용 시 참고):
- ESM 모듈은 최초 import 시점에 캐시되므로, 테스트마다 다른 mock 데이터를 쓰려면 캐시 버스팅 쿼리스트링(`import('./jwt.ts?case=' + Math.random())`)으로 매번 새 모듈 인스턴스를 얻어야 한다 - 이 import 호출 자체는 상대경로 해석 때문에 공유 헬퍼로 옮길 수 없고, 각 테스트 파일에 그대로 남는다.
- `applyMocks()`가 내부적으로 이전 mock을 `.restore()`한 뒤에만 같은 모듈 경로를 다시 `mock.module()`한다(안 하면 `ERR_INVALID_STATE`).
- `mock.module()`의 `exports` 옵션(비-deprecated)이 `@types/node@20`(이 프로젝트 고정 버전)에는 아직 타입 정의가 없어 `namedExports`(deprecated, 동작은 함)를 대신 쓴다. `@types/node`를 업그레이드하면 `exports`로 교체할 것.

## 우선순위 및 현재 커버리지
자동화 테스트가 전무했던 상황에서, 보안 크리티컬 모듈 → 핵심 비즈니스 로직 순으로 커버:
1. `lib/auth/password.ts` — 해시/검증 라운드트립, 오답 거부, 솔트 랜덤성, 손상된 해시 거부 (5개)
2. `lib/scraper/ssrf-guard.ts` — 프로토콜 화이트리스트, localhost, IPv4/IPv6 사설·예약대역, 공인 IP 통과 (7개, 아래 버그 수정 포함)
3. `lib/auth/jwt.ts` — 서명/검증 라운드트립, `tokenVersion` bump로 강제로그아웃, 삭제된 유저, 위변조 서명, 만료 토큰, 잘못된 role (6개)
4. `lib/geo/scorer.ts` — 등급 경계값, 순수 비주얼 컷 게이트(전부 0점), 기본 바닥값, 부분 증빙 티어, 대문자 인증마커(KTR/FITI/KC) 인식, 만점 근접 케이스 (6개, 아래 버그 수정 포함)
5. `lib/geo/jsonld.ts` — Product/FAQPage 그래프 생성, gtin/mpn/sku 조건부 노출, additionalProperty 중복제거, AggregateRating/HowTo 스키마 추천의 grounding 강제, 이미지 폴백, 0원 할인가 처리 (10개, 아래 버그 수정 포함)
6. `lib/ai/route-helpers.ts` — `resolveShouldDiagnose` 모드 게이팅, `parseExtractRequestBody` 입력 경계 파싱, Claude/Gemini 응답에서 최종 텍스트 추출, `cleanBase64`, `parseJsonResponse`(펜스/브레이스매칭 복구, 빈 블록 필터링, 입력 불일치 시 AI 파생 필드 전체 폐기, geoAudit/geoSchemaRecommendations/externalSeedingContent/themeConfig 검증) (25개)
7. `lib/diagnostic/diagnostic-helpers.ts` — 로컬 파일경로/URL 오입력 감지, AI 에러 메시지 파싱, quota/auth/ollama/context 에러 분류 우선순위, 배지·아이콘·탭 스타일 룩업, 스크래핑 실패 안내 분기 (30개)
8. `lib/http/get-client-ip.ts` — `x-forwarded-for` 첫 홉 우선, `x-real-ip` 폴백, 둘 다 없을 때 null (4개)
9. `lib/generator/pipeline-helpers.ts` — URL 스크래핑 단축경로/에러처리, 이미지 슬라이싱 집계/에러처리, 스크래핑 진행상태 콜백 타이밍. `@/lib/http/api-fetch`/`@/lib/image/slicer`를 `mock.module`로 스텁해 실제 네트워크/캔버스 없이 검증 (12개)
10. ~~`lib/image/palette.ts`~~ — 이후 세션에서 파일 자체가 삭제됨(테마를 사이트 고정값으로 통일, `docs/improve/site-theme-only.md` 참고). 여기 적혀있던 "픽셀 샘플링 로직은 비-export private 함수라 단위테스트 불가" 갭도 대상 자체가 없어져 함께 해소됨.
11. `lib/scraper/html-text.ts` — `cleanHtmlToText`: 노이즈 셀렉터(nav/header/footer/광고 등) 제거, br/hr 개행 변환, 공백 정리, 1자 이하 라인 필터링, 35000자 truncate, cleanHtml 반환 (6개)
12. `lib/scraper/url-scraper.ts` — 원래 대부분 비-export private 함수였는데, 픽셀샘플링(palette.ts)과 달리 캔버스/DOM 의존이 없는 순수 Cheerio 로직이라 `export`만 추가해 테스트 가능하게 함(`isBinaryContentType`/`isMeaningfulHtmlDocument`/`extractJsonLdSpecs`/`extractTableSpecs`/`mergeUniqueSpecs`/`summarizeExistingJsonLd`/`formatGroundTruthText`/`isBotBlockedOrErrorPage`). 스크래핑한 신뢰 안 되는 HTML/JSON-LD 파싱이라 우선순위 높게 잡음 (19개)
13. `lib/ai/providers.ts` — `getVLMProvider` 팩토리(엔진별 라벨, 미지원 id 시 예외), `ExternalVLMProvider.extract`(요청 바디/엔드포인트, 서버 응답과 무관하게 jsonLd/geoScore 항상 재계산, 401/500/기타 실패 메시지 분기, JSON 아닌 에러 바디 폴백, 네트워크 레벨 예외 래핑). `@/lib/http/api-fetch`를 `mock.module`로 스텁 (8개)
14. `lib/ai/diagnose.ts` — `diagnoseScrapeFailure`: 프로바이더별(gemini/openai/claude/ollama) 엔드포인트 분기 및 응답 파싱, providerId 대소문자 무시, 미지원 providerId는 AI 호출 자체를 안 함, 실패/불완전응답/JSON파싱실패/네트워크예외/키없음 전부 기본 폴백 메시지로 수렴. `@/lib/ai/route-helpers`의 `aiProviderFetch`만 스텁(그 외 export는 diagnose.ts가 안 씀) (9개)
15. `lib/storage/domain-block-schema-store.ts` — `getUrlDomain`(www. 제거), `getDomainBlockSchema`(손상 JSON/비배열 방어), `mergeDomainBlockSchema`(add-only 병합 - 기존 항목은 같은 id의 새 필드로 덮어쓰지 않고 그대로 유지, 새 id만 추가, 도메인별 격리) (9개)
16. `lib/storage/session-store.ts` — sessionStorage 절반만(`readModeSession`/`writeModeSession`/`isSessionLive`/`markSessionLive`): 라운드트립, 버전 불일치/손상 데이터 폐기+삭제, 결과 저장 시 originalImages/segmentedImages 항상 스트립, 모드별 키 격리, 쓰기 실패 무시, 읽기 실패 시 fail-safe(true) 폴백. IndexedDB 절반(`putImageBlob` 등)은 아래 참고로 커버 안 함
17. `lib/geo/generator.ts` — 백오피스 export HTML 생성기, 이번 세션 전까지 테스트 0개였음(XSS 이스케이프(`escapeHtml`)가 있는데도). `getThemePalette` 프리셋, `renderStyledBlockHtml`(table/grid 분기, subtitle 조건부 렌더, 팔레트 색상 반영), `generateInlineSemanticHtml`(pure=인라인 스타일 0개 vs modern/minimal/warm=100% 인라인, 순수 비주얼 컷 폴백 안내문, geoSearchTags/summary/faqs 조건부 렌더), 그리고 **XSS 이스케이프를 실제 최종 HTML 출력물 기준으로 검증**(`<script>`/`<img onerror>`/`<b>` 등이 전부 `&lt;...&gt;`로 이스케이프되는지 - `escapeHtml` 자체를 export해서 단위테스트하는 대신 공개 API 결과물로 end-to-end 확인) (10개)

총 178개 테스트, 전부 통과, `tsc --noEmit`/`eslint` 클린. `lib/geo/scorer.test.ts`와 `lib/geo/jsonld.test.ts`가 쓰는 최소 `ExtractedProductData` 픽스처는 중복 제거해 `lib/geo/test-fixtures.ts`(`baseProduct` 팩토리) 하나로 공유한다.

## `src/lib/` 순수 로직 레이어 커버리지 사실상 완료
남은 `lib/*.ts` 중 테스트 없는 파일들은 전부 낮은 가치/불가능으로 스킵 확정:
- `lib/db/prisma.ts`, `lib/http/api-fetch.ts`, `lib/geo-principles-data.ts` — 로직 없는 설정/정적 데이터.
- `lib/image/slicer.ts` — palette.ts와 같은 이유로 canvas/`Image`/`document` 의존, Node에서 폴리필 불가(새 의존성 없이는).
- `lib/auth/require-admin.ts`, `lib/auth/session.ts` — `next/server`/`next/headers`(Next.js 런타임 전용 API) 의존이라 모킹 비용 대비 가치 낮음. 핵심 위험 로직(JWT 검증, `tokenVersion` 체크)은 이미 `jwt.test.ts`가 커버 - 이 두 파일은 그 위에 얇은 쿠키 추출 래퍼일 뿐.

다음으로 의미 있는 확장은 React 컴포넌트/훅 레이어(현재 0개) - `@testing-library/react` 같은 신규 의존성 도입 여부를 먼저 결정해야 함(이 프로젝트의 "새 의존성 0개" 결정과 정면으로 부딪히는 지점이라 사용자 판단 필요).

**mock.module 재로드 보일러플레이트 공유화**: `jwt.test.ts`/`pipeline-helpers.test.ts`/`providers.test.ts`/`diagnose.test.ts` 네 파일이 전부 "이전 mock `.restore()` → 새 mock 적용 → 캐시버스팅 쿼리스트링으로 대상 모듈 재import" 패턴을 반복하고 있었다(코드리뷰에서 지적됨). 재로드 자체의 `mock.module()`/`.restore()` 부기만 `lib/test-utils/mock-modules.ts`의 `createMockReloader()`(각 파일이 모듈 스코프에서 `const applyMocks = createMockReloader();` 한 번 호출해 자기 파일 전용 인스턴스를 만듦 - 첫 버전은 모듈레벨 공유 상태였다가 코드리뷰로 파일별 격리로 수정됨)로 뽑아 네 파일 모두 이걸 쓰도록 리팩터했다 — 단, 캐시버스팅 `import(...)` 호출 자체는 상대경로 해석 때문에 각 테스트 파일에 그대로 남겨둬야 한다.

## 테스트 작성 중 발견해 수정한 실제 문제 (`diagnose.test.ts`/스토리지 테스트, 코드리뷰 지적)
이번 배치는 코드리뷰가 세 건을 잡았다(전부 이번에 새로 작성한 테스트 자체의 결함이지 소스 버그는 아님 - 그래도 방치하면 회귀를 못 잡는 죽은 안전망이 되므로 전부 고쳤다):

1. **환경변수에 몰래 의존하는 테스트 (CI 깨짐 유발)**: `diagnose.test.ts`의 2개 테스트가 `apiKey`를 명시적으로 안 넘기고 `.env`의 실제 `GEMINI_API_KEY`(dotenvx로 암호화, `.env.keys` 있어야 복호화됨)에 암묵적으로 의존하고 있었다. `.env.keys`가 없는 클론/CI 환경에서는 이 두 테스트만 조용히 실패한다 - 리뷰가 실제로 `GEMINI_API_KEY`를 언셋하고 재현까지 확인함. **수정**: 같은 파일의 다른 케이스들처럼 `apiKey: 'test-key'`를 명시적으로 넘기도록 통일.
2. **버전 상수가 바뀌면 조용히 무력화되는 테스트**: `domain-block-schema-store.test.ts`/`session-store.test.ts`가 각각 `'geo_generator_domain_block_schema_v1:example.com'`/`'geo_generator_session_v5:diagnose'`를 문자열로 하드코딩해서 손상 데이터를 심어놓고 있었다. 소스의 `SCHEMA_VERSION`/`SESSION_PAYLOAD_VERSION`이 나중에 올라가면, 실제 코드는 새 버전 키를 찾는데 테스트는 옛날 키에 계속 데이터를 심어서 - "손상 데이터 감지" 테스트가 사실은 "애초에 아무것도 못 찾음"이 되어버리면서도 동일하게 `null`이 나와 계속 초록불이 뜨는 상황이 될 뻔했다. **수정**: 두 소스 파일의 `domainSchemaKey`/`sessionKey` 헬퍼를 `export`해서 테스트가 실제 키 생성 로직을 그대로 재사용하도록 변경 - 버전이 바뀌어도 테스트가 항상 올바른 키를 씀.

**브라우저 스토리지 폴리필**: Node 24는 `sessionStorage`/`localStorage`/`indexedDB`가 기본 글로벌로 전혀 없다(직접 확인함). jsdom/`fake-indexeddb` 같은 신규 의존성 추가는 이 프로젝트의 "새 의존성 0개" 결정에 위배되므로, Web Storage 인터페이스가 단순한 점을 이용해 `lib/test-utils/fake-storage.ts`에 `FakeStorage`(Map 기반 in-memory 구현)를 직접 만들어 `globalThis.localStorage`/`globalThis.sessionStorage`에 할당하는 방식으로 해결했다. IndexedDB는 트랜잭션 기반 비동기 API라 이렇게 손으로 폴리필하기엔 무리라서 보류(아래 다음 우선순위 참고).

다음 우선순위(미착수): `lib/storage/session-store.ts`의 IndexedDB 절반(`openImageDb`/`putImageBlob`/`deleteImageBlob`/`getImageBlob`/`clearAllImageBlobs`) — `fake-indexeddb` 같은 신규 의존성 없이 테스트하기 어려워 계속 보류. 그 외 `lib/*.ts` 순수 로직 모듈은 대부분 커버됨 - 다음은 UI 컴포넌트/훅(React) 레이어의 테스트 가능성 검토(현재 이 프로젝트 테스트는 전부 `lib/`류 순수 로직 위주, React 컴포넌트/훅 테스트는 아직 0개, `@testing-library/react` 등 신규 의존성 필요 여부 판단 필요). Gemini 엔진 위주로 운영할 예정이라 다른 3개 AI 엔진(Claude/OpenAI/Ollama)의 라이브 검증 갭은 현재 상태 유지, 필요 시 추후 검증.

## 테스트 작성 중 발견해 수정한 실제 버그 (`lib/scraper/ssrf-guard.ts`)
`ssrf-guard.test.ts`를 작성하던 중 SSRF 가드 자체의 실버그 2건을 발견해 함께 수정했다(코드리뷰로 1건 확인, 추가 조사로 2번째 발견):

1. **IPv6 리터럴이 IP 빠른경로를 못 탐**: WHATWG `URL.hostname`은 IPv6를 대괄호째로 유지(`"[::1]"`)하는데, `node:net`의 `isIPv6()`는 대괄호 없는 순수 주소만 인식한다. 그래서 모든 IPv6 URL이 "IP 리터럴이니 DNS lookup 없이 바로 검사"하는 빠른경로를 못 타고 `dns.lookup()`으로 새버렸다 — 이 환경의 리졸버가 대괄호를 관대하게 처리해 우연히 정상 동작했을 뿐, 엄격한 리졸버에서는 정상 공인 IPv6 URL이 SSRF로 오탐 차단될 위험이 있었다. **수정**: 대괄호를 벗겨낸 `bareHostname`으로 `isIPv4`/`isIPv6`/`isPrivateOrReservedIp`를 검사하도록 변경.
2. **IPv4-매핑 IPv6 주소의 정규화 형태를 못 잡음(실제 SSRF 우회 가능)**: 1번을 고치고 나니 `::ffff:127.0.0.1` 같은 IPv4-매핑 주소가 실제로는 차단돼야 하는데 통과하는 것을 발견. WHATWG URL 파서가 `::ffff:127.0.0.1`(닷트 쿼드 표기)를 `::ffff:7f00:1`(헥스 그룹 표기)로 정규화해버리는데, 기존 정규식(`/^::ffff:(\d+\.\d+\.\d+\.\d+)$/`)은 닷트 쿼드 형태만 잡아서 헥스 형태는 그냥 통과(`isIpv6Blocked` → `false`)했다. **수정**: 헥스 그룹 형태(`::ffff:xxxx:yyyy`)도 파싱해 임베디드 IPv4로 환산 후 동일하게 `isIpv4Blocked`로 검사하도록 `isIpv6Blocked`에 분기 추가.

두 버그 모두 이번 세션에서 작성한 코드가 아니라 기존 `ssrf-guard.ts`에 있던 문제이며, 테스트를 실제로 짜면서(단순히 "통과하나 안 하나"가 아니라 "왜 통과하는가"까지 확인하는 과정에서) 드러났다.

## 테스트 작성 중 발견해 수정한 실제 버그 (`lib/geo/jsonld.ts`)
1. **이미지 폴백**: "이미지 폴백" 테스트(`segmentedImages`가 없으면 `originalImages`를 써야 한다)가 실패해서 발견. `image: product.segmentedImages?.map(...) || product.originalImages || []`에서 `segmentedImages`/`originalImages`는 타입상 항상 배열(옵셔널이 아님)이라 최소 `[]`인데, **빈 배열도 JS에서는 truthy**라 `[].map(...)` 결과인 `[]`가 그대로 왼쪽 `||` 값으로 채택되고 오른쪽 `originalImages`로는 절대 안 넘어간다. 즉 세그먼트 이미지가 아직 없는(원본 이미지만 있는) 정상 케이스에서 JSON-LD의 `image` 필드가 항상 빈 배열로 나갔다. **수정**: `segmentedImages?.length`를 명시적으로 검사해 실제로 세그먼트 이미지가 있을 때만 그쪽을 쓰고, 없으면 `originalImages`로 폴백하도록 변경.
2. **0원 할인가**: 코드리뷰로 발견 — `price = product.price?.discounted || product.price?.original || 0`도 같은 계열의 falsy 버그. 100% 할인으로 `discounted: 0`이 정당한 값일 때 `0`이 falsy라 `||`가 `original`(할인 전 가격)로 새버려서 JSON-LD `offers.price`에 실제 판매가(0원) 대신 원가가 찍혔다. **수정**: `??`(nullish coalescing)로 교체해 `0`은 유효한 값으로 유지하고 `null`/`undefined`일 때만 다음 값으로 폴백하도록 변경.

## 테스트 작성 중 발견해 수정한 실제 버그 (`lib/geo/scorer.ts`)
코드리뷰로 발견: `hasEvidence()`가 텍스트를 `toLowerCase()`로 전부 소문자화한 뒤, `EVIDENCE_KEYWORDS`의 대문자 인증마커(`'KTR'`, `'FITI'`, `'KC'`)를 그대로(대문자인 채로) `includes()` 비교했다. 소문자화된 문자열에 대문자 부분열이 매칭될 리 없어 이 3개 키워드는 **항상 매칭 실패**했다 — 다른 한글 증빙 키워드(임상/시험/인증 등)가 같이 있으면 가려져서 안 드러나는 버그였다. **수정**: 비교 시점에 키워드도 `kw.toLowerCase()`로 소문자화. 회귀 테스트는 KTR/FITI/KC만 있고 다른 매칭 키워드가 전혀 없는 스펙 항목으로 작성해 마스킹을 피했다.
