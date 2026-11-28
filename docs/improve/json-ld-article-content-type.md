# JSON-LD `@type` 강제 Product 문제 → `contentType` 분기 도입

## 배경
실사용 검증 파일럿(개발자 블로그 포스트에 실제 반영) 논의 중 발견. 이 프로젝트는 `SYSTEM_PROMPT`가 "E-Commerce AI Architect" 페르소나이긴 하지만 커머스 아닌 콘텐츠(회사소개, 블로그, 이벤트 페이지)도 실제로 처리 가능함(`hasStructuredData` 게이트는 도메인 무관, 입력에 진짜 팩트가 있는지만 봄 - `verify-code-constraints-before-declaring-feature-unsupported` 교훈 참고). 근데 `lib/geo/jsonld.ts`의 `generateProductJsonLd`는 `@type`을 무조건 `'Product'`로 고정하고 `offers`(가격/재고)를 항상 채워서, 블로그 포스트 같은 비커머스 콘텐츠에 적용하면 "이 글은 상품이고 가격은 0원, 재고는 InStock"이라는 실제 페이지 내용과 안 맞는 구조화 데이터가 나가는 문제가 있었다. 이건 hidden text 이슈와 별개로 구글이 "misleading structured data"로 보는 영역이라 그냥 두면 안 되는 문제였다.

## 결정: `ExtractedProductData.contentType` 필드 추가, JSON-LD 빌더 분기
- `types/product.d.ts`에 `contentType?: 'product' | 'article'` 추가 (기본값 `'product'` - 이 프로젝트의 주력 용도를 유지, 기존 동작 100% 하위호환).
- **AI가 분류**: `SYSTEM_PROMPT`에 새 규칙 섹션("CONTENT TYPE CLASSIFICATION") 추가 - 입력에 실제 판매 대상/가격 신호가 있으면 `"product"`, 순수 글/튜토리얼/행사/회사소개면 `"article"`, 애매하면 기본값 `"product"`로. `lib/ai/route-helpers.ts`에 `normalizeContentType`(기존 `isAllowedSchemaType`/`isAllowedContentChannel`과 동일한 화이트리스트 패턴 재사용) 추가해 `parseJsonResponse`에서 검증.
- **JSON-LD 분기**: `lib/geo/jsonld.ts`의 `generateProductJsonLd`를 리팩터링 - 이미지/스펙중복제거 로직은 `resolveImages`/`resolveUniqueSpecs`로 공통 추출하고, `contentType === 'article'`이면 `buildArticleNode`(브랜드/오퍼/gtin/mpn/sku/category 전부 제외, `@type: 'Article'`, `headline`/`description`/선택적 `author`)를, 아니면 기존 `buildProductNode`(변경 없음)를 씀. `FAQPage`/`AggregateRating`/`HowTo` 로직은 콘텐츠 타입과 무관하게 그대로 유지.
- `AggregateRating`은 Article 노드에 절대 병합하지 않음 - Schema.org에서 `aggregateRating`은 Product/Recipe/Course류에 속한 속성이지 범용 Article 속성이 아니기 때문.

## 스코프에서 제외한 것 (의도적)
- **UI 표시 문구**: "브랜드"/"상품 상세" 같은 화면 라벨은 이번 변경에 포함 안 함. `contentType`은 순수 JSON-LD 생성 로직에만 영향 - 사용자가 요청한 범위("JSON-LD `@type` 강제 문제")에 한정.
- **`CREATIVE_SYSTEM_PROMPT`(2차 시뮬레이터 패스)**: `simulatedScenarios`/`marketingHooks`/`externalSeedingContent` 문구가 "상품" 전제로 쓰여있는 것도 손 안 댐 - 별도 스코프.
- **`GeneratorMode`(진단/최적화) 연동**: `contentType`은 `mode`와 완전히 독립적인 축임 - 진단이든 최적화든 둘 다 `contentType`을 그대로 씀.

## 검증
- `src/lib/geo/jsonld.test.ts`: `contentType: 'article'` 케이스(Article 노드, 커머스 필드 전부 부재, additionalProperty 유지), 브랜드 없을 때 author 생략, `contentType` 없거나 무효값일 때 기존 Product 동작 그대로 유지, AggregateRating이 Article엔 절대 안 붙는지 - 4개 신규 테스트.
- `src/lib/ai/route-helpers.test.ts`: `parseJsonResponse`가 `contentType`을 정상값은 통과, 누락/무효값은 `'product'`로 폴백하는지 - 1개 신규 테스트.
- 기존 106개 테스트 전부 무변경으로 통과(하위호환 확인). 총 110개 테스트, `tsc --noEmit`/`eslint .` 전체 클린.
