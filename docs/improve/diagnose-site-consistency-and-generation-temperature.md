# 진단하기 사이트별 템플릿 일관성 & 생성 결과 편차 개선

## 1. 문제 제기 (회의, 2026-09-08)
- 진단하기(신규프로젝트) 모드에서 **같은 쇼핑몰 사이트의 다른 상품**을 진단하면, 상품 상세 템플릿(HTML 구조) 자체는 원래 동일한데 구조화 뷰어(`ProductDetailPreview.tsx`)가 매번 블록(테이블/그리드) 구성 자체를 새로 만들어내서 상품마다 제각각으로 나온다는 지적.
- 논의 결과 확정된 방향: **같은 도메인이면 블록 스키마(제목/타입/배치)는 첫 상품에서 고정하고, 두 번째 상품부터는 그 스키마를 재사용하되 값(items)만 새로 채운다.** 스키마는 절대 덮어쓰기/재구성하지 않고 **add-only**로만 확장 — 첫 상품 진단 이후 새로 나온 사실 카테고리가 있으면 새 블록만 추가.
- 두 번째 상품에 어떤 블록이 해당 없으면(예: 인증 정보 없음) 그 블록은 빈 값이 아니라 **블록 자체를 결과에서 스킵**.
- 캐시가 아예 없는 경우(그 도메인 첫 진단)는 기존처럼 AI가 자유롭게 블록을 추출하고, 그 결과가 해당 도메인의 시드 스키마가 된다.

### 구현 완료
- `types/product.d.ts`: `GeoBlockSchemaEntry`(`GeoStructuredBlock`에서 `items` 뺀 스켈레톤 - id/type/title/geoStandardTitle/recommendedPlacement/placementReason) 타입 추가, `MultiSourceInputData.domainBlockSchema` 필드 추가.
- `lib/storage/domain-block-schema-store.ts` (신규): 도메인별 블록 스키마를 `localStorage`에 캐시. `getUrlDomain`(URL → hostname, `www.` 제거), `getDomainBlockSchema`, `mergeDomainBlockSchema`(기존 id는 절대 안 건드리고 새 id만 append하는 add-only 병합).
- `lib/ai/route-helpers.ts`: `buildDomainSchemaSection`이 캐시된 스키마를 프롬프트에 주입 - "이 스키마 그대로 재사용하고 items만 이 상품 데이터로 채워라, 해당 카테고리 데이터가 없으면 items:[]로 두고 앱이 자동으로 숨긴다, 새 카테고리가 있을 때만 새 id로 블록 추가"를 명시. `parseJsonResponse`에서 `items.length === 0`인 블록은 파싱 단계에서 완전히 필터링(뷰어/geoScore/JSON-LD 어디에도 안 남음).
- 4개 `app/api/extract/*/route.ts` + `lib/ai/providers.ts` + `hooks/useGeoPipeline.ts`: `domainBlockSchema`를 프론트(진단 모드 + URL 있을 때만 도메인 추출) → 백엔드까지 스레딩, 생성 성공 후 결과 블록을 캐시에 add-only 병합.

### 한계 (알려진 천장)
- 병합은 블록 `id` 기준 dedupe라 AI가 프롬프트 지시(기존 id 재사용/신규 id만 새로 발급)를 안 지키면 스키마가 어긋날 수 있음 - 강제 검증 로직 없이 순수 프롬프트 순응에 의존. 필요해지면 `title`/`geoStandardTitle` 유사도 비교로 보강 검토.

---

## 2. 재생성 결과 편차 문제
- 같은 입력으로 "생성하기"를 다시 눌러도 값이 꽤 달라진다는 지적. 원인: 4개 프로바이더 전부 API 요청에 `temperature`를 지정하지 않아 기본값(사실상 프로바이더 디폴트, 창의성 쪽으로 치우침)으로 호출되고 있었음.
- 그런데 필드 성격이 다름:
  - **사실 추출 필드**(`blocks`/`specifications`/`geoScore`/`geoAudit`/`gtin`/`mpn`/`sku` 등): 같은 입력이면 같은 값이 나와야 정상 - 편차를 줄이고 싶은 대상.
  - **자연어 프레이밍 필드**(`simulatedScenarios` = AI 검색 시뮬레이터, `marketingHooks`, `externalSeedingContent`): 매 재생성마다 문구가 좀 달라지는 게 오히려 자연스러움 - 이 부분까지 낮은 temperature로 눌러버리면 표현이 밋밋/반복적으로 나옴.
- 하나의 API 요청 안에 필드별로 다른 temperature를 걸 수 없어서 **2-pass 분리 호출**로 확정:
  1. **1차 (fact pass)**: 기존 프롬프트/이미지/스크래핑 데이터 그대로, `temperature` 낮게(0.2) - 사실 추출 담당.
  2. **2차 (creative pass)**: 1차 결과에서 뽑은 "검증된 팩트"만 텍스트로 재입력(원본 이미지/스크래핑 텍스트는 다시 안 보냄), `temperature` 높게(0.9) - 시뮬레이터/카피 담당. 1차 결과에 병합, 실패해도 전체 생성은 안 죽고 1차 값 그대로 유지(fallback).

### Claude(`claude-sonnet-5`)는 예외
- 웹 검색으로 확인: 최근 reasoning-effort 계열 모델(`output_config.effort` 사용 - 이 프로젝트 Claude 방식과 일치)은 Opus 4.7 이후로 비기본값 `temperature`를 400 에러로 거부하는 방향. Sonnet 5도 해당되는지는 확정 못 함(`.env`가 암호화되어 있어 라이브 호출로 직접 검증 불가).
- 리스크 회피 차원에서 **Claude는 1차/2차 모두 `temperature`를 아예 설정하지 않음** - 기존 `output_config.effort`만 유지. Claude의 fact/creative 두 패스 구분은 **시스템 프롬프트 + grounding 범위 차이만으로** 이뤄짐(temperature 레버는 사용 안 함).

### 구현 완료
- `lib/ai/route-helpers.ts`: `FACT_EXTRACTION_TEMPERATURE`(0.2), `CREATIVE_TEMPERATURE`(0.9) 상수, `CREATIVE_SYSTEM_PROMPT`(시뮬레이터/마케팅훅/외부확산 콘텐츠 전용, 원본 SYSTEM_PROMPT의 해당 규칙 이식), `buildCreativePassPrompt`(1차 결과에서 grounding facts JSON 구성), `parseCreativePassResponse`, `runCreativePass`(게이팅 - `isInputConsistent===false`거나 `blocks`가 비어있으면 2차 호출 자체를 스킵 + 실패 시 1차 값으로 폴백 + 성공 시 병합).
- OpenAI/Ollama: 1차·2차 둘 다 `temperature` 적용(각각 0.2 / 0.9). Gemini: `generationConfig.temperature`로 동일 적용(2차는 `urlContext` 안 쓰므로 `responseMimeType` 항상 활성 - 문서화된 hang 버그와 무관). Claude: 1차·2차 모두 `temperature` 미설정.
- 4개 route.ts 전부에 `requestXCreativePass` 함수 추가 + POST 핸들러에서 `runCreativePass(parsedResult, () => requestXCreativePass(...), '프로바이더 라벨')`로 결과 병합.

### 실측 검증 (Gemini 라이브 테스트, 동일 입력 3회 재생성)
- **팩트 값**: 스펙 수치(무게/충전량/인증번호/소재 등) 3회 모두 완전 동일 - 목표 달성.
- **잔여 편차**: 블록 제목 문구와 블록당 항목 개수는 매번 조금씩 다름(예: 6/3/3개 vs 7/2/4개) - temperature 0.2가 0이 아니라 라벨링 자체는 여전히 생성형이라 남는 편차. 데이터 정합성 문제는 아니고 UI 일관성 관점의 사소한 잔여 편차로 판단, 현 상태 유지하기로 결정.
- **creative 필드**: marketingHooks/시뮬레이터 문구는 의도대로 같은 팩트를 인용하면서 표현만 다양하게 나옴(환각 없음) - 온도 분리가 의도대로 작동함을 확인.
- Claude/OpenAI는 이 환경에 실제 API 키가 없어(Gemini만 실값) 라이브 검증 불가, tsc/lint만 통과.

---

## 3. AS-IS 진단의 JSON-LD 부재 주장이 부정확했던 문제
- 실제 운영 중인 상품 페이지(`innisfree.com`)로 진단하기 테스트 중, AS-IS 진단이 "JSON-LD 스키마 구조가 부재합니다"라고 단정했는데, 해당 페이지의 raw HTML을 직접 확인해보니 **실제로는 `<script type="application/ld+json">` Product 블록이 존재**(name/brand/sku/mpn/offers/aggregateRating)했음 - 진단이 틀린 사례.
- 인용된 정량 팩트(식약처 기능성 심사번호, 성분 함량 등) 자체는 실재하는 값이라 환각은 아니었음. 다만 "비구조화 텍스트로 산재"라는 설명도 부정확 - 실제로는 페이지의 JS 하이드레이션용 내부 상태 JSON(`{prdAttrNm, prdAttrTxt}` 형태)에 파묻혀 있었고, 순수 텍스트도 이미지도 아닌 제3의 형태였음.
- **원인**: `lib/scraper/html-text.ts`의 `cleanHtmlToText`가 `<script>` 태그를 전부 제거하고, `url-scraper.ts`의 `extractJsonLdSpecs`는 JSON-LD 값을 평평한 스펙 리스트로만 넘겨서, "이 페이지에 JSON-LD가 원래 있었는지" 자체가 AI에게 전달되지 않았음 - AI는 검증 없이 "레거시 쇼핑몰은 보통 JSON-LD 없다"는 흔한 케이스를 템플릿처럼 답한 것으로 판단됨.

### 구현 완료
- `lib/scraper/url-scraper.ts`: `summarizeExistingJsonLd($)` 추가 - 기존 `isNoiseJsonLdType`(Person/Organization/WebSite 등 사이트 전역 스키마 필터링)을 재사용해 진짜 Product 계열 JSON-LD의 `@type`/최상위 필드명만 뽑아 `{types, fields} | null`로 반환. `extractJsonLdSpecs`(값 평탄화용)와는 별도 경량 패스 - 기존 스펙 추출 파이프라인은 안 건드림.
- `formatGroundTruthText`가 결과 텍스트 맨 앞에 `[EXISTING_JSONLD_STATUS (검증됨 - 이 줄에만 근거해서 판단, 추측 금지)]` 블록을 항상 추가 - 발견 시 `@type`/필드 목록, 없으면 "유효한 Product/Offer JSON-LD 스키마 없음"을 명시. 새 API/클라이언트 상태 변경 없이 기존 `scrapedUrlContent` 텍스트 채널에 얹어서 전달.
- `SYSTEM_PROMPT`의 AS-IS GEO AUDIT 섹션에 규칙 추가: JSON-LD 존재/부재 진단은 반드시 `[EXISTING_JSONLD_STATUS]` 블록 내용과 정확히 일치해야 하며(발견된 @type/필드를 그대로 인용), 그 블록이 없으면(URL 스크래핑 자체가 없었던 경우) JSON-LD 존재 여부에 대해 아예 단정하지 않도록 명시.

### 검증 완료 (다른 도메인/실제 서비스 중인 상품 2건, Gemini 라이브)
- `innisfree.com`(같은 사이트 다른 상품, JSON-LD 존재)과 `roundlab.co.kr`(다른 사이트, JSON-LD 존재하지만 필드 구성이 다름) 둘 다에서 `asIsDiagnosis`가 실제로 스크래핑된 `[EXISTING_JSONLD_STATUS]`의 `@type`/필드를 정확히 인용하며 "부재" 오진단 없이 정상 동작함을 확인.
- 참고로 무신사 URL 1건은 삭제/미노출 상품이라 빈 페이지였고, 그 경우엔 AI가 "페이지 자체가 비어있다"고 정확히 진단함(EXISTING_JSONLD_STATUS도 정상적으로 "없음"으로 표기) - 이 역시 오작동이 아니라 정상 케이스.

---

## 4. 고려사항: `geoAudit` 서술 텍스트의 재생성 편차
- 같은 URL(`innisfree.com` 상품, Gemini)로 진단하기를 두 번 실행했을 때 `asIsDiagnosis`/`asIsIssues`의 **문장 구성과 개수(2개 vs 3개)가 서로 다르게** 나온 사례 발견. 사용자가 직접 비교해서 지적함.
- **확인 결과 (사용자 재확인)**: `asIsScore`/`asIsGrade`/`toBeScore`/`toBeGrade` 등 **숫자/등급 값은 두 번 다 동일** - 실제 의사결정에 쓰이는 값은 안정적임. 인용된 실제 팩트(토코페롤 100ppm, 올리브오일 100ppm 등)와 JSON-LD 필드 인용도 두 번 다 일치 - 사실관계/문서 2번 항목에서 고친 JSON-LD 그라운딩도 정상 유지.
- **원인**: `geoAudit`은 fact pass(temperature 0.2, Gemini)에서 생성되지만, `asIsDiagnosis`/`asIsIssues`는 스펙 값을 그대로 뽑는 게 아니라 "왜 인용이 안 되는지"를 매번 새로 서술하는 **자유서술형 인과 설명 텍스트**라서, 블록 제목(2번 항목의 잔여 편차)보다도 자유도가 높음 - 같은 결론도 2문장으로 압축하거나 3문장으로 풀어쓰는 등 표현 방식이 낮은 temperature에서도 크게 흔들릴 수 있음.
- **결정**: 점수/등급이 안정적이고 사실 인용도 정확하므로, 서술 문장 자체의 표현 편차는 문제 삼지 않고 **현재 상태 유지**하기로 함(2번 항목의 블록 제목 편차와 동일한 판단 기준 적용). 필요해지면 `asIsIssues` 항목 수/문장 템플릿을 프롬프트에서 더 강하게 고정하는 방향을 추가 검토.
