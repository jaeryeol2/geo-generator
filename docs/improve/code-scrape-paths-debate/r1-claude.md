# R1 - Claude: URL만으로 서버 코드가 수집할 수 있는 경로 (2026-10-24)

조사 방법은 웹 조사와 정직한 단발 요청이다.
- 요청 조건: curl, UA `GeoGenerator-research/1.0`, `Accept-Language: ko-KR`. URL당 1회씩 보냈고, 리다이렉트는 따라갔다. 설정을 바꿔 재시도하지 않았고, 브라우저 UA·프록시도 쓰지 않았다.
- 측정 위치: 진행자 맥(가정용 회선). Lightsail에서는 측정하지 않았다.
- 원자료: 세션 스크래치패드 `csp/`(응답 본문 52건, `log.tsv`). 요약은 부록 A에 있다.

## 0. 핵심 발견 (이전 결론을 바꾸는 사실 3개)
1. **지그재그는 정직한 UA 단발 요청으로 열린다.** curl과 **node fetch(Node 24) 둘 다** 200을 받았다(123KB / 116KB). `__NEXT_DATA__`에 상품명·가격·고시정보 13항목·갤러리 5장·**상세 HTML(상세 이미지 23장)**이 모두 들어 있다.
   - `unscrapable-sites.md`의 "node fetch 200 + 본문 0바이트"는 현재 fetch 경로가 보내는 **위장 브라우저 헤더**(`url-scraper.ts:35-61`, `Sec-Fetch-*`·Windows Chrome UA) 때문이었을 가능성이 높다(추정).
   - 근거: 같은 node fetch에 정직한 UA만 넣으면 정상 응답이 온다. 위장 헤더 상태의 재현은 규칙상 하지 않았다.
2. **11번가 상세는 같은 출처의 공개 URL `/products/{id}/view-desc`다.**
   - 11번가 자체 스크립트(`/js/ver/9861c54/productInfo.js` 131행)가 `#prdDescIfrm`의 src를 `"/products/" + prdNo + "/view-desc"`로 설정한다.
   - 정직한 요청 1회로 200 3.2KB, 상세 이미지 16장(`gi.esmplus.com`)을 받았다. 이미지 다운로드도 200(451KB)이다.
3. **G마켓 메인·모바일은 403이지만 G마켓 자체 해외 스토어 `global.gmarket.co.kr/item?goodscode=`는 200(194KB)이다.**
   - `__NEXT_DATA__`에 상세 HTML(`goodsDescriptions.detail`, 상세 이미지), 가격, 갤러리, 고시정보 값이 있다.
   - 다만 "막힌 문 대신 같은 회사의 다른 문"이라는 구조라서 **사용자 판단 대상**이다(§3 B등급).

## 1. 경로 분류 기준
- **A 원래 공개된 문**: 사용자 브라우저가 그 상품을 볼 때 실제로 요청하는 바로 그 URL이다(본 페이지, 그 페이지가 직접 넣는 iframe src, 이미지 CDN). 회피 성격이 없다.
- **B 공개된 다른 문**: 같은 운영사가 공개 운영하는 다른 호스트인데, 원 호스트가 우리를 막는 상황에서 대신 쓰는 경우다. 위장은 없지만, 차단이 생긴 뒤 다른 길로 가는 구조라서 회피 성격이 **중간**이다.
- **C 프론트엔드 내부 XHR**: 비공개 API다. 약관 위반·무예고 변경 위험이 높고, 인증 토큰이 필요하면 즉시 중단한다.
- **D 공식 API**: 키를 발급받아 쓰는 API다. 회피 성격은 없고 약관 범위만 확인하면 된다.

## 2. 사이트별 표

| 사이트 | 경로 | 얻는 필드 | 상세 이미지 | 실측 (가정용 IP) | 등급·리스크 | 공수 |
|---|---|---|---|---|---|---|
| **지그재그** | 본 상품 URL, 정직한 UA fetch → `__NEXT_DATA__` `dehydratedState.queries[getPdpBaseInfo].state.data.product` | 상품명, 할인가·최종가, 카테고리, 고시정보(`essentials` 13항목), 배송비, 갤러리(`product_image_list`), JSON-LD Product(sku·가격) | **예**. `description` HTML 안 `<img>` 23장(`cf.product-image.s.zigzag.kr`, 다운로드 200) | 200 123KB(curl) / 200 116KB(node fetch) | A. robots `*` Disallow `/`(이름 있는 봇만 Allow) | 0.5~1일 |
| **11번가 상세** | 본 페이지(이미 성공) + `https://www.11st.co.kr/products/{id}/view-desc` | 본 페이지: JSON-LD Product(이름·가격·브랜드·카테고리·대표이미지)·OG / view-desc: 판매자 상세 HTML | **예**. 16장(`gi.esmplus.com`, 다운로드 200) | 본 페이지 200 274KB, view-desc 200 3.2KB. 표본 3건 중 2건은 판매중지 상품이라 256B 안내 스텁(`alert("판매가 중지된 상품…")`) | A. robots `*` Disallow, `/products/`는 이름 있는 봇에만 Allow | 0.5일 |
| **G마켓** | `global.gmarket.co.kr/item?goodscode={id}` → `__NEXT_DATA__` `props.initialProps.pageProps.raw` | 상품명(영문 타이틀), 판매가·할인가, 갤러리 7장, `itemDetailInfo.data.goodsDescriptions.detail`(상세 HTML), `specificItemInfo`(고시정보 **값**. 항목명은 `VIP_ITEM_TEXT_7xx` 다국어 키라 매핑 필요) | **예**. 상세 HTML의 `<img>`(`gi/ai.esmplus.com`) | `item.`/`mitem.gmarket` 403(Cloudflare) / global 200 194KB | **B**. robots `*` Disallow `/`. 해외용 스토어라 국내 가격·옵션과 다를 수 있음(확인 필요) | 1일 |
| 옥션 | `itempage3`/`mitem.auction` | - | - | 403 | 막힘. global 대응 경로 없음(확인 필요) | - |
| 쿠팡 | `www`/`m`/`link.coupang.com` | - | - | 전부 403(Akamai) | 막힘 | - |
| 쿠팡 | 파트너스 API `api-gateway.coupang.com/.../affiliate_open_api/.../products/search` | 키워드 검색 결과: 상품ID·이름·가격·대표이미지·링크·로켓 여부(2차 자료[5]) | 아니오 | 무인증 401 JSON(WAF가 아니라 HMAC 인증 요구) | D. **URL→상품 조회 기능 없음(추정)** → URL만으로는 불가. 키 승인 조건·비제휴 용도는 확인 필요 | - |
| 스마트스토어/brand | `smartstore`/`m.smartstore`/`brand.naver.com` | - | - | 실제 상품 URL 429(m은 www로 리다이렉트 후 429). 없는 ID는 로그인 리다이렉트 | 막힘 | - |
| 스마트스토어 | 네이버쇼핑 검색 API `openapi.naver.com/v1/search/shop.json` | title, link, image(썸네일), lprice/hprice, mallName, productId, productType, brand, maker, category1~4 [1] | 아니오 | 무키 401 | D. **입력은 검색어뿐**이고 상품번호 조회가 없다 → URL만으로는 불가. 일 25,000회, display ≤100 [1] | - |
| SSG | `www`/`m`/`emart.ssg.com` item | - | - | 전부 403. 사이트맵(`sitemap-product-1.xml`, 45,000 URL)은 200이지만 URL만 있고 필드 없음 | 막힘 | - |
| 올리브영 | `www`/`m` goods | - | - | 403 챌린지. 이미지 CDN 루트는 200. `global.oliveyoung.com`은 200이나 카탈로그·상품번호 체계가 다름(매핑 확인 필요) | 막힘 | - |
| 에이블리 | `m.a-bly.com`/`a-bly.com` | - | - | 403 챌린지 | 막힘 | - |
| 에이블리 | 내부 API `api.a-bly.com/api/v2/goods/{id}/` | - | - | 401 "자격 인증데이터가 제공되지 않았습니다" | C. 인증 토큰이 필요해 **즉시 중단** | - |

### 원칙 완화 시 (실측하지 않음, 이전 기록만 인용)
| 완화 내용 | 열렸던 곳 | 출처 |
|---|---|---|
| headless UA `HeadlessChrome`→`Chrome` + `domcontentloaded` | G마켓 상품(28,619자·스펙 54·이미지 6), 지그재그, 에이블리 메인 | `git show 43129b4^:docs/improve/url-scrape-coverage-debate.md` "P0 구현" 표 |
| 같은 완화 | 쿠팡·스마트스토어·SSG는 UA와 무관하게 차단 | 같은 문서 "핵심 발견 2" |
| 규정 | "탐지 회피(경계선상)"로 결론 나 원복됨 | `ua-keep-or-revert-debate.md` 합의 1 |

## 3. 권고

### P0 (약 1.5일, 외부 비용 0, 모두 A등급)
1. **fetch 경로를 정직한 도구 UA로 바꾼다.** 위장 헤더 2종과 프로필 재시도를 제거하고 `GeoGenerator/1.0` 단발로 보낸다. `blocked`면 즉시 종료한다.
   - 이 변경이 지그재그 경로의 **전제**다. 우회 금지 결정과도 일치한다. `ua-keep-or-revert` D안 복원과 같다.
   - 파일: `src/lib/scraper/url-scraper.ts`(`BROWSER_HEADERS` 35, `fetchWithBypass` 399, `obtainPageHtml` 819), `tool-identity.ts`(`git show 43129b4^:src/lib/scraper/tool-identity.ts`), `image-fetch.ts`. 0.5일.
2. **지그재그 `__NEXT_DATA__` 파서.** `parseProductHtml`(880) 앞단에서 `product`의 `name`, `product_price.final_discount_info`, `essentials`, `product_image_list`, `description` 안 `<img>`를 꺼내 기존 스펙·`detailImageUrls`에 넣는다.
   - 대상 호스트(`zigzag.kr`) 1곳만 처리한다. 범용 SSR 파서로 키우지 않는다.
   - headless는 빈 문서(39B, 이전 실측)를 받으므로 fetch 폴백으로 HTML이 들어온다. 이 순서가 실제로 맞는지 테스트로 확인한다.
   - 단위 테스트 1개(실측 응답 축약본 픽스처). 0.5일.
3. **11번가 상세 `view-desc`.** 호스트가 `11st.co.kr`이고 본 페이지 파싱이 성공하면 `/products/{id}/view-desc`를 1회 더 받아 `<img>`를 `detailImageUrls`에 병합한다.
   - "판매가 중지된 상품" 스텁(256B, `alert`)은 즉시 실패로 분류한다. 지금의 20초 타임아웃을 없앤다(`unscrapable-sites.md` "일부만 되는 경우").
   - 스마트옵션 상품은 다른 URL(`?method=getSellerProductSmartOtionDetailViewDesc&...`)을 쓰므로 범위 밖으로 둔다(확인 필요). 0.5일.

### P1 (사용자 결정 후)
- **G마켓 global 경로**(B등급, 1일): URL의 `goodscode`를 뽑아 `global.gmarket.co.kr/item`을 1회 요청한다.
  - 진단 모드에서는 "원 URL이 아니라 G마켓 해외 스토어 기준"이라고 표시해야 한다(가격·문구 차이 가능성).
  - 고시정보 항목명(`VIP_ITEM_TEXT_*`)은 매핑이 없으므로 값만 쓰거나 제외한다.
- **Lightsail 재측정**: 위 3개 경로(지그재그·11번가 view-desc·G마켓 global)를 서버 IP에서 각 1회 요청한다. CloudFront·Cloudflare가 데이터센터 IP를 다르게 대할 수 있다(추정).

### P2
- 네이버쇼핑 검색 API·쿠팡 파트너스 API: URL만으로는 쓸 수 없다. MD가 상품명을 함께 넣을 때 "같은 상품의 열리는 채널 후보"를 찾는 보조 용도뿐이다. 키 발급·약관 확인 후에 진행한다(이전 판정 유지).

### 기각·막힘 (규칙상 더 진행 불가)
- 쿠팡·스마트스토어·SSG·올리브영·에이블리·옥션: 정직한 단발 요청으로 열리는 공개 문을 못 찾았다. 이 사이트들은 URL만으로는 서버 수집이 불가능하다는 결론을 유지한다.
- 에이블리 내부 API: 인증이 필요하다. 토큰을 얻으려면 앱 흉내가 필요하므로 기각한다.

## 4. 사용자 결정 사항
1. **G마켓 global 호스트(B등급) 사용 여부.** 같은 운영사의 공개 스토어이고 위장은 없다. 그러나 국내 호스트가 막는 상황에서 다른 호스트로 가는 구조다. 쓰면 G마켓 상세까지 URL만으로 해결된다.
2. **robots.txt `User-agent: *` Disallow를 반영할지.** 지그재그·11번가·G마켓 global이 모두 이 규칙이다(이름 있는 검색·AI 봇만 Allow). 반영하면 P0-2·P0-3·P1이 모두 빠지고, 현재 성공 중인 11번가 수집도 멈춰야 한다. 반영하지 않으면 지금 정책을 그대로 따르는 것이다.
3. **P0-1(위장 헤더 제거) 진행 여부.** 43129b4 원복이 이 부분까지 되돌린 것이 의도였는지 확인이 필요하다. 지그재그 경로는 이 변경 없이는 성립하지 않는다(추정. 위장 헤더 상태는 실측하지 않음).
4. 네이버·쿠팡 API 키 발급(P2): 받을지, 받는다면 누가 관리할지.

## 6. Gemini R1 측정 목록 결과와 분류 대응
실측 조건은 §0과 같다. 실제 상품 ID는 11번가 4777872749, G마켓 4872647016, 지그재그 142247379.

| # | Gemini 항목 | 결과 | 분류 (Claude) | Gemini 분류에 동의하나 |
|---|---|---|---|---|
| 1 | 11번가 본문 iframe src | 200 274KB. `prdDescIfrm` src는 HTML에서 `about:blank`이고, JS(`productInfo.js:131`)가 `/products/{id}/view-desc`로 바꾼다 | A | 동의(정상 렌더 후속 요청) |
| 2 | 그 iframe URL GET | `view-desc` 200 3.2KB, `<img>` 16 | A | 동의. Gemini가 가설로 낸 `/detail-description`·`SellerProductDetail.tmall`이 아니라 `view-desc`가 실제 경로 |
| 3 | 11번가 모바일 `m.11st.co.kr/products/m/{id}` | 200 5.4KB(`/products/ma/`로 리다이렉트). JSON-LD 1·OG 1, 상세·iframe 없음 | A이나 쓸모 없음 | PC `view-desc`로 충분하므로 불필요 |
| 4 | G마켓 `item.` 실제 상품 | 403(Cloudflare 마커) | 막힘 | - |
| 5 | G마켓 `item.gmarket.co.kr/ItemDetailV2?goodscode=` | 403(Cloudflare 마커). 실제 iframe 경로인지도 미확인(추측 경로) | 막힘 | **반대**. robots `*` Allow는 Cloudflare 통과와 무관하다. 차단 호스트의 조각 경로라 열렸어도 B 이상이다 |
| 6 | G마켓 `mitem.` / 옥션 `itempage3`·`mitem` | 403 / 403 / 403 | 막힘 | - |
| 7 | 지그재그 `__NEXT_DATA__` 필드 | §2 표와 같다. 상품명·최종가·고시정보 13·갤러리 5·상세 이미지 23 | A | Gemini는 "클라이언트 우회·robots 위반"으로 봤는데 **반대**. 본 상품 URL 그대로, 정직한 UA·기본 클라이언트로 열린다. robots `*` Disallow만 사실로 남는다 |
| 8 | 지그재그 node fetch 0B 원인 | 정직한 UA로 200 116KB. **0B 현상은 재현되지 않음** → TLS 지문 가설은 기각. 위장 헤더 원인 가설(추정)은 남는다 | A | "curl 교체 = 클라이언트 우회" 전제가 사라진다 |
| 9 | `m.ssg.com` | 403(`emart.ssg.com`도 403) | 막힘 | 동의(SSG 직접 수집 기각) |
| 10 | `m.oliveyoung` | 403 챌린지 | 막힘 | 동의 |
| 11 | `m.smartstore` | 429(www로 리다이렉트 후) | 막힘 | 동의 |
| 12 | `m.coupang` | 403 | 막힘 | 동의 |
| 추가 | `global.gmarket.co.kr/item` | 200 194KB, 상세 HTML 포함 | **B** | Gemini 기준("막힌 사이트의 형제 호스트 = 방어 누락 회피")을 적용하면 회피 구조다. 나도 B(중간)로 두고 사용자 결정에 넘긴다. 근거는 두 가지다. 위장이 없다. 그리고 해외 고객용으로 공개 운영하는 스토어다(같은 상품을 다른 시장용으로 노출) |

분류 원칙에 대한 내 입장:
- Gemini의 "형제 호스트 = 회피" 규칙은 **원 호스트가 우리를 막을 때만** 맞다.
- 11번가는 본 호스트가 우리를 막지 않고, `view-desc`는 페이지 자신이 넣는 src다. 그래서 A다.
- 지그재그는 형제 호스트가 아니라 본 URL이다. 그래서 A다.

### Gemini §3 API 질문
- **네이버쇼핑 검색 API**: 문서상 요청 변수는 `query`(검색어)·`display`·`start`·`sort`·`filter`·`exclude`뿐이다[1]. 상품번호 조회 파라미터는 없다.
  - `query={channelProductNo}`로 검색했을 때 매칭되는지는 **키가 없어 미측정**(확인 필요)이다. 응답의 `productId`가 스마트스토어 `channelProductNo`와 같은 값인지도 확인 필요다.
  - 매칭되더라도 받을 수 있는 건 이름·최저가·썸네일·카테고리뿐이다.
- **쿠팡 파트너스**: API 게이트웨이는 정직한 요청에 401(HMAC 요구)로 응답하고, WAF 차단이 아니다.
  - 최종 승인 조건과 "제휴 링크 홍보 외 용도" 약관 조항은 공식 문서를 못 열어 **확인 필요**다.
  - 2차 자료[5]에 따르면 링크를 노출할 때 "수수료를 제공받을 수 있습니다" 고지가 필요하다. 진단 도구 용도와 맞지 않을 가능성이 높다(추정).
- **11번가 Open API**: `openapi.11st.co.kr`가 운영 중이다(200).
  - 메뉴는 상품·주문·취소/교환/반품·셀러기획전·전시공간·사은품·긴급알리미 API다.
  - 공지에 "OpenAPI 인증키 유효기간(180일) 정책 적용(2026-06-30 시행)"이 있다.
  - 판매자용 API로 보인다(추정). 웹 경로(본문 + `view-desc`)가 열려 있으므로 불필요하다.

## 5. 출처 (2026-10-24 접근)
1. 네이버 검색 API 쇼핑 문서(요청 변수·응답 필드·일 25,000회) - https://developers.naver.com/docs/serviceapi/search/shopping/shopping.md (curl 원문, `csp/naver-dev-shopping.md`)
2. 11번가 상세 iframe src 설정 코드 - https://www.11st.co.kr/js/ver/9861c54/productInfo.js (128-131행)
3. 지그재그 상품 페이지(검색 결과에서 얻은 실제 URL) - https://zigzag.kr/catalog/products/142247379
4. G마켓 실제 상품번호 출처 - https://quasarzone.com/bbs/qb_saleinfo/views/1790488 (WebFetch로 링크 추출)
5. 쿠팡 파트너스 검색 응답 필드(2차, 프록시 문서) - https://raw.githubusercontent.com/NomaDamas/k-skill/main/docs/features/coupang-product-search.md
6. 스마트스토어 실제 상품 URL 출처(검색 결과) - YouTube/TikTok 링크 2건(`rlawnsvy/products/9146510467`, `dayfly/products/13293370681`)
7. robots.txt: zigzag.kr, www.11st.co.kr, global.gmarket.co.kr, www.ssg.com, m.ssg.com, item.gmarket.co.kr - 각 `/robots.txt` 원문(`csp/`, 이전 토론 `robots/`)

## 부록 A. 원시 실측 로그 (상태 / 바이트 / 최종 URL, 모두 1회)
```
ssg sitemap-index.xml            200      533  www.ssg.com/sitemap-index.xml
ssg sitemap-product-1.xml        200  5400109  45,000 <loc>, 필드 없음
ssg item (www / m / emart)       403  2763 / 3035 / 2764
coupang vp (www / m)             403  397 / 395 (Access Denied)
coupang link.coupang.com         403  367
coupang partners api (무인증)     401  486  "미인증된 요청 … HMAC"
smartstore 없는 ID (www/m/brand) 200  ~19.6KB → nid.naver.com 로그인
smartstore 실제 상품 2건          429  23585 "[에러] 에러페이지 - 시스템오류"
naver openapi shop.json (무키)    401  113  errorCode 024
zigzag 상품 (curl)                200  123484 __NEXT_DATA__ 1, ld+json 2, og:image 13
zigzag 상품 (node fetch, 같은 UA)  200  116334 __NEXT_DATA__ 1
  └ product: essentials 13, gallery 5, description <img> 23
zigzag 상세 이미지 1장             200  337536 image/jpeg
oliveyoung goods (www / m)       403  ~48.9KB "잠시만 기다려 주세요" (CF 챌린지)
gmarket item / mitem             403  ~17.6KB (cf challenge 마커 1)
gmarket global (없는 코드)        200  568  "No Data" 스텁
gmarket global 4872647016        200  193793 __NEXT_DATA__ 1, goodsDescriptions.detail <img> 다수
auction itempage3 / mitem        403  19797 / 19739
ably m / www                     403  ~3.9KB "보안 확인 중.."
ably api.a-bly.com/ (루트)        404  1117
ably api v2/goods/{id}/          401  96   인증 필요 → 중단
11st 상품 9204125894, 9497722186  200  256  판매중지 스텁
11st 상품 4777872749              200  274467 ld+json Product 1, og 1, prdDescIfrm src=about:blank
11st productInfo.js 등 정적 JS 5건 200  (view-desc 경로 확인용)
11st /products/4777872749/view-desc 200 3202  <img> 16 (gi.esmplus.com)
esmplus 상세 이미지 1장            200  450962 image/jpeg
global.oliveyoung.com            200  413240 (별도 카탈로그)
-- Gemini 목록 추가분 (19:09~19:09:50) --
11st m.11st.co.kr/products/m/4777872749  200 5371 → /products/ma/, ld+json 1, iframe 0
gmarket item /Item 4872647016    403  17609 (cf 마커)
gmarket item /ItemDetailV2       403  17654 (cf 마커)
gmarket mitem /Item 4872647016   403  17610 (cf 마커)
openapi.11st.co.kr (index·front) 200  485 / 482 / 15298, 상품 API 메뉴, 인증키 180일 공지
```
