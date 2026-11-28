# URL 기반 서버 수집 경로 가설 및 실측 설계 (R1 - Gemini)

## 1. 사이트별 후보 표 (정직한 UA `GeoGenerator/1.0` 단발 기준)

> **공통 전제**: 본문 HTML이 403/429로 차단되면 같은 응답 내 OG·JSON-LD·SSR JSON도 함께 수집 불가다. 이미지 CDN은 열려 있어도 상품 ID만으로 상세 통이미지 가변 파일명을 역산할 수 없다(대표 썸네일만 일부 가설적 유추 가능). `[내부XHR]` 표기 경로는 비공개 프론트엔드 API로 **약관 위반·무단 변경 리스크 상(High)** 등급이다.

| 사이트 | 후보 경로 (호스트/URL 패턴, ID 추출 방법) | 기대 필드 | 상세 이미지? | 회피 성격 판단 / robots·약관·Lightsail·공수 | 확신도 |
|---|---|---|---|---|---|
| **쿠팡** | **1-A.** 모바일 웹 `m.coupang.com/vm/products/{productId}` (URL `/vp/products/(\d+)` 및 `itemId`, `vendorItemId` 추출)<br>**1-B.** `[내부XHR]` `www.coupang.com/vp/products/{productId}/...` 하위 JSON(가설)<br>**1-C.** 쿠팡 파트너스 API / WING API (§3 상세) | 1-A: OG·상품명·가격·상세(가설)<br>1-B: 스펙·상세 JSON(가설)<br>1-C: 상품명·가격·대표썸네일 | 1-A/B: 가설(차단 가능성 높음)<br>1-C: **아니오**(가설) | **1-A**: 공개 모바일 문이나 `www`와 동일 Akamai 차단 추정(`robots.txt`도 403).<br>**1-B**: 막힌 문을 피해 내부 XHR 호출(회피+약관위반).<br>**1-C**: 원래 공개된 공식 문. Lightsail 영향 없음, 공수 1~2일 | ID추출: 높음<br>경로개방: 가설(낮음) |
| **스마트스토어**<br>(`brand.naver` 포함) | **2-A.** 네이버 쇼핑 검색 API `openapi.naver.com/v1/search/shop.json` (`/{channel}/products/(\d+)`로 `channelProductNo` 추출)<br>**2-B.** 모바일 웹 `m.smartstore.naver.com/{channel}/products/{id}` (`m.brand.naver.com` 동일, SSR `__PRELOADED_STATE__` 가설)<br>**2-C.** 네이버 커머스 API `api.commerce.naver.com` | 2-A: 상품명·최저가·대표이미지1장·카테고리/브랜드<br>2-B: 상품명·가격·고시정보·`detailContents`(가설)<br>2-C: 자사 상품 전체 | 2-A: **아니오**(높음)<br>2-B: 예(열릴 때만, 가설)<br>2-C: 예(자사만, 확인필요) | **2-A**: 원래 공개된 공식 API(비회피, Lightsail 성립, 0.5일). 단 `channelProductNo`로 검색 매칭 여부는 가설.<br>**2-B**: 모바일 우회 시도 성격 + `robots.txt` `* Disallow: /`. Lightsail 429 추정.<br>**2-C**: 공식이나 **타사 상품 조회 불가** | 2-A 필드: 높음(매칭은 가설)<br>2-B: 가설 |
| **SSG** | **3-A.** 모바일 웹 `m.ssg.com/item/itemView.ssg?itemId={itemId}` (`itemId=(\d+)` 추출)<br>**3-B.** `[내부XHR/뷰어]` 상세설명 전용 경로 `item.ssg.com` 또는 `/item/itemDtlDesc.ssg?itemId={itemId}`(가설)<br>**3-C.** 공식 `Claude-User` fetcher(`web_fetch`) | 3-A: OG·JSON-LD·기본스펙(가설)<br>3-B: 상세 HTML·이미지(가설)<br>3-C: SSR 본문 | 3-A: 가설<br>3-B: 예(가설)<br>3-C: 이미 403(`verify-r1`) | **3-A/B**: `www`가 403이고 `robots.txt` `* Disallow: /` 상태에서 서브도메인/조각 경로만 열리면 방어 누락을 찌르는 회피 구조. Lightsail 403 추정.<br>**3-C**: `robots.txt`는 `Claude-User Allow: /`나 WAF가 403(`verify-r1.md:30`) | ID추출: 높음<br>3-A/B: 가설 |
| **올리브영** | **4-A.** 모바일 웹 `m.oliveyoung.co.kr/m/goods/getGoodsDetail.do?goodsNo={goodsNo}` (`goodsNo=(A\d+)` 추출)<br>**4-B.** `[내부XHR]` 고시정보 AJAX `/store/goods/getGoodsArtcAjax.do?goodsNo={goodsNo}`(가설) | 4-A: 상품명·가격·상세 HTML(가설)<br>4-B: 상품고시정보 표(가설) | 4-A: 예(가설)<br>4-B: 아니오(고시정보만) | **4-A/B**: 도메인 전체가 Cloudflare 챌린지(`robots.txt`도 403). `m.`이나 `.do` AJAX만 열릴 가능성 극히 낮고, 열려도 WAF 우회/내부XHR 리스크 상. Lightsail 403 확실시 | ID추출: 높음<br>4-A/B: 가설(낮음) |
| **G마켓 / 옥션** | **5-A.** 상세 iframe 직접 요청 `item.gmarket.co.kr/ItemDetailV2?goodscode={code}` (`goodscode=(\d+)`, 옥션 `itemno=([A-Z0-9]+)` 추출)<br>**5-B.** 상품/모바일 호스트 `item.gmarket.co.kr/Item?goodscode={code}`, `mitem.gmarket.co.kr/Item?goodscode={code}`, `itempage3.auction.co.kr/DetailView.aspx?itemno={no}`(가설) | 5-A: **상세 설명 HTML·상세 이미지 URL 전체**<br>5-B: 상품명·가격·OG·상세 iframe URL(가설) | 5-A: **예**(높음, 열릴 시)<br>5-B: iframe 병합 시 예 | **핵심**: G마켓 `robots.txt`는 유일하게 **`User-agent: * Allow: /` (`use=reference`)**(`www.gmarket.co.kr.txt:30-32`). `item.`/`mitem.`이 Cloudflare 없이 열리면 원래 공개된 정당 경로(공수 0.5일). 단 Cloudflare가 서브도메인에도 걸려 있으면 403(Lightsail 불리) | `ItemDetailV2` 존재: 높음(`unscrapable:23`)<br>비차단 여부: 가설 |
| **에이블리** | **6-A.** `[내부XHR]` 앱/웹 API `api.a-bly.com/api/v2/screens/GOODS_DETAIL/?goods_sno={sno}` (`/goods/(\d+)` 추출, 가설) | 6-A: 상품명·가격·상세 이미지 JSON(가설) | 6-A: 예(가설) | **6-A**: 웹(`m.a-bly.com`)이 Cloudflare 403인 상태에서 비공개 앱 API 호스트를 찌르는 **전형적 회피 구조(약관·법적 리스크 상)**. 기각 권고 | 가설 |
| **지그재그** | **7-A.** 상품 SSR HTML `zigzag.kr/catalog/products/{id}` 내 `__NEXT_DATA__` 파싱 (`/catalog/products/(\d+)` 추출)<br>**7-B.** `Claude-User` 공식 `web_fetch` 경유 `__NEXT_DATA__` 수집 | 7-A/B: `__NEXT_DATA__` 내 상품명·가격·스펙·상세 이미지 배열(가설) | 7-A/B: 예(가설, JSON 내 포함 시) | **7-A**: 메인 curl 200+`__NEXT_DATA__` 확인됨(`verify-r1:23`). 단 Node fetch는 0B이고 `robots.txt`가 `* Disallow: /`라 자체 서버 직접 호출은 클라이언트 우회·robots 위반.<br>**7-B**: `robots.txt`가 **`Claude-User Allow: /` 명시**(`zigzag.kr.txt:20,32`) → 원래 공개된 정당한 문(키 확보 시 P2, 0.5일) | 메인 `__NEXT_DATA__`: 높음<br>상품상세 필드: 가설 |
| **11번가 상세 iframe** | **8-A.** 본문 HTML(`www.11st.co.kr/products/{prdNo}`)에서 `<iframe src>` 추출 후 정직한 UA 후속 GET<br>**8-B.** 모바일 `/MW/Product` 또는 `/products/m/{prdNo}` 및 상세 엔드포인트(예: `/products/v1/pc/products/{prdNo}/detail-description` 또는 `SellerProductDetail.tmall`, 가설) | 8-A/B: **상세 설명 HTML 및 상세 이미지 URL 전체** | **예** (같은 호스트거나 비차단 호스트일 때) | **8-A**: 본문이 이미 200으로 열리므로 하위 iframe 조회는 **우회가 아닌 정상 렌더 후속 요청**(공수 0.5일). 단 `robots.txt`가 `* Disallow: /`(검색·AI봇만 `/products/`, `/MW/Product` Allow)이므로 robots 엄격 반영 시 본문 스크랩 자체와 함께 판단 필요. Lightsail 재측정 필요 | 본문성공: 높음<br>iframe 호스트/경로: 가설 |

---

## 2. 측정 요청 목록 (우선순위순 12개, `GeoGenerator/1.0` 단발)

> **실측 주의**: `verify-r1.md`에서 메인 페이지가 JS 렌더라 상품 URL을 못 찾았던 사이트(11번가·지그재그·G마켓 등)는 Claude 서브에이전트가 **웹 검색(`site:...`)으로 공개 상품 URL 1건을 먼저 확보**한 뒤 아래 `curl`을 단발 실행한다.

1. **[1순위] 11번가 상품 본문 내 상세 iframe `src` 및 SSR 데이터 확인** (`{PRD_NO}`: 웹 검색 확보)
   - `curl -sS -D - -A "GeoGenerator/1.0" "https://www.11st.co.kr/products/{PRD_NO}" | grep -iE "iframe|detail|prdDesc|__NEXT_DATA__|ld\+json"`
   - **판정**: HTTP 200 + 상세 설명 iframe `src` URL(또는 상세 JSON 경로)이 HTML에서 추출되면 성공.
2. **[2순위] 11번가 추출된 상세 iframe URL 단발 요청** (1번에서 추출한 `{IFRAME_URL}`)
   - `curl -sS -D - -A "GeoGenerator/1.0" "{IFRAME_URL}" | head -c 5000`
   - **판정**: HTTP 200 + 판매자 상세 `<img>` 태그(이미지 CDN URL) 다수 포함 시 **11번가 상세 이미지 서버 수집 즉시 성립**.
3. **[3순위] 11번가 모바일 상세 경로 확인** (`robots.txt:28`의 `/MW/Product` 경로 검증)
   - `curl -sS -L -D - -A "GeoGenerator/1.0" "https://m.11st.co.kr/products/m/{PRD_NO}" | grep -iE "iframe|detail|og:title|ld\+json"`
   - **판정**: HTTP 200 + PC보다 단순한 인라인 상세 HTML 또는 iframe `src` 노출 여부.
4. **[4순위] G마켓 상품 페이지(`item.gmarket.co.kr`) 정직한 UA 개방 여부** (`{GOODSCODE}`: 웹 검색 확보)
   - `curl -sS -D - -A "GeoGenerator/1.0" "https://item.gmarket.co.kr/Item?goodscode={GOODSCODE}" | head -c 3000`
   - **판정**: `www`와 달리 `item.` 서브도메인이 Cloudflare 403 없이 HTTP 200 + 상품명/가격을 주는지 확인.
5. **[5순위] G마켓 상세 iframe(`ItemDetailV2`) 직접 호출** (`unscrapable-sites.md:23` 근거)
   - `curl -sS -D - -A "GeoGenerator/1.0" "https://item.gmarket.co.kr/ItemDetailV2?goodscode={GOODSCODE}" | head -c 3000`
   - **판정**: HTTP 200 + 상세 이미지 `<img>` 목록 반환 여부. (4번이 403이어도 5번만 열릴 가능성 및 회피 성격 동시 판정).
6. **[6순위] G마켓 모바일(`mitem.gmarket.co.kr`) 및 옥션(`itempage3.auction.co.kr`) 단발 확인**
   - `curl -sS -D - -A "GeoGenerator/1.0" "https://mitem.gmarket.co.kr/Item?goodscode={GOODSCODE}" | head -c 2000`
   - **판정**: HTTP 200 + OG/본문 포함 여부 (Cloudflare 미적용 서브도메인인지 확인).
7. **[7순위] 지그재그 실제 상품 상세 페이지 `__NEXT_DATA__` 필드 확인** (`{ZIGZAG_ID}`: 웹 검색 확보)
   - `curl -sS -D - -A "GeoGenerator/1.0" "https://zigzag.kr/catalog/products/{ZIGZAG_ID}" | grep -oE '<script id="__NEXT_DATA__"[^>]*>.*</script>' | head -c 4000`
   - **판정**: HTTP 200 + `__NEXT_DATA__` 내부에 상품명·가격·상세 설명 이미지 URL 배열이 모두 들어있는지 확인(향후 `Claude-User` `web_fetch` 실효성 검증 겸용).
8. **[8순위] 지그재그 Node `fetch` 0바이트 원인 분리 (헤더/프로토콜 vs TLS 지문)**
   - `node -e 'fetch("https://zigzag.kr/catalog/products/{ZIGZAG_ID}",{headers:{"User-Agent":"GeoGenerator/1.0","Accept":"text/html"}}).then(async r=>console.log(r.status,(await r.text()).length))'`
   - **판정**: 정직한 UA + 표준 `Accept` 헤더만으로 0바이트가 해결되는지(단순 헤더 협상 문제), 여전히 0바이트인지(CloudFront TLS/HTTP2 필터링 확정) 판정.
9. **[9순위] SSG 사이트맵 인덱스 및 모바일 상품 페이지(`m.ssg.com`) 개방 여부** (`www.ssg.com.txt:64` 근거)
   - `curl -sS -D - -A "GeoGenerator/1.0" "https://m.ssg.com/item/itemView.ssg?itemId={ITEM_ID}" | head -c 2000`
   - **판정**: HTTP 200 + `application/ld+json` / `og:title` 반환 여부 (`www`와 동일하게 403이면 SSG 직접 수집 완전 기각).
10. **[10순위] 올리브영 모바일 호스트(`m.oliveyoung.co.kr`) 단발 확인** (`verify-r1.md:32` 실측 ID 재사용)
    - `curl -sS -D - -A "GeoGenerator/1.0" "https://m.oliveyoung.co.kr/m/goods/getGoodsDetail.do?goodsNo=A000000184228" | head -c 2000`
    - **판정**: HTTP 200 여부 (403 Cloudflare 챌린지 시 올리브영 모바일 경로 기각).
11. **[11순위] 스마트스토어 모바일 호스트(`m.smartstore.naver.com`) 단발 확인**
    - `curl -sS -D - -A "GeoGenerator/1.0" "https://m.smartstore.naver.com/{CHANNEL}/products/{PRODUCT_NO}" | head -c 2000`
    - **판정**: HTTP 200 + `__PRELOADED_STATE__` 존재 여부 (429 반환 시 모바일 경로 기각).
12. **[12순위] 쿠팡 모바일 호스트(`m.coupang.com`) 단발 확인**
    - `curl -sS -D - -A "GeoGenerator/1.0" "https://m.coupang.com/vm/products/{PRODUCT_ID}" | head -c 2000`
    - **판정**: HTTP 200 여부 (403 Access Denied 시 쿠팡 모바일 경로 기각).

---

## 3. 공식 API·제휴 API 경로 분석 (URL만으로 상품 특정 가능 여부)

| API 명칭 | URL만으로 상품 특정(ID 매칭) 가능 여부 | 제공 필드 (상세 이미지 / 고시정보 유무) | 키 발급 조건 및 한계 |
|---|---|---|---|
| **네이버 오픈API**<br>(쇼핑 검색 API)<br>`/v1/search/shop.json` | **불완전(가설·실측 필요)**: 스마트스토어 URL의 `{productNo}`는 스토어 개별 `channelProductNo`이고, 검색 API 응답의 `productId`는 네이버 가격비교 카탈로그 ID(`nvMid`)다. `query={productNo}` 또는 `query={channel} {productNo}`로 검색해 단건 매칭되는지 확인 필요(번호 검색 미지원 시 URL만으로는 특정 불가). | `title`, `link`, `image`(대표 썸네일 1장), `lprice`, `hprice`, `mallName`, `brand`, `maker`, `category1~4` (높음).<br>- **상세 이미지·상세 HTML: 없음**(높음)<br>- **스펙/고시정보 표: 없음**(높음) | 네이버 개발자 센터 로그인 후 **즉시 무료 발급**(일 25,000건). 타사 상품 조회 가능하나 **상세 이미지·고시정보가 없어 GEO 진단/생성 핵심 재료 부족**. |
| **네이버 커머스 API**<br>`api.commerce.naver.com` | URL의 `channelProductNo`로 단건 조회 엔드포인트(`v2/products/channel-products/{id}` 등, 가설) 직접 매칭 가능. | 상품명, 가격, 옵션, 고시정보, `detailContent`(상세 HTML 포함 여부는 `blocked-channel-collect-debate.md:17` 기준 확인 필요). | **자사 스마트스토어 판매자 전용**. 타사 상품 URL을 넣는 진단 모드에서는 **원천 사용 불가**. |
| **쿠팡 파트너스 API**<br>(제휴 Open API) | **제한적(가설)**: 검색(`/products/search`)·카테고리·딥링크 변환 위주. URL의 `productId`로 단건 상세를 직접 조회하는 엔드포인트 유무 및 검색 쿼리에 `productId` 입력 시 매칭 여부는 확인 필요(가설). | 상품명, 판매가, 대표 썸네일 이미지 1장, 카테고리, 로켓배송 여부, 파트너스 링크(중간).<br>- **상세 설명 이미지 배열·고시정보: 미제공**(가설) | 쿠팡 파트너스 가입 및 **최종 승인(일정 판매 발생 조건)** 필요. 또한 약관상 제휴 링크 홍보 외 데이터 수집 목적 호출 제한 리스크 확인 필요. |
| **쿠팡 WING API**<br>(판매자 Open API) | `sellerProductId`(자사 등록 ID) 기준 조회. 일반 상품 URL의 노출 `productId`/`vendorItemId`와 매칭하려면 자사 목록 조회 선행 필요. | 상품명, 가격, 고시정보, 상세 설명 이미지 전체. | **자사 판매 상품만 조회 가능** + 판매자 사업자/WING 키 필요(`blocked-channel-collect-debate.md:17`). 타사 진단 불가. |
| **11번가 Open API**<br>`openapi.11st.co.kr` | URL의 `prdNo`로 `ProductInfo` 조회 가능 여부 확인 필요(가설: 과거 제공, 현재 신규 키 발급/유지 여부 확인 필요). | 상품명, 가격, 대표 이미지(중간). 상세 설명 HTML/고시정보 포함 여부는 가설(확인 필요). | 11번가 오픈API 키 발급 필요. 단 11번가는 기본 웹 스크랩+iframe(8-A)이 열려 있으면 API 불필요. |

---

## 4. 원칙 완화 시 표 (기존 실측만 인용, 신규 주장 없음)

> 근거: `files/unscrapable-sites.md`, `files/blocked-channel-collect-debate.md`, `files/verify-r1.md`.

| 완화 내용 | 기존 실측 결과 (출처) | 한계 및 기존 판정 |
|---|---|---|
| **일반 `fetch`에 브라우저 위장 UA + `Sec-Ch-Ua` / 모바일 Safari UA 재시도** (`fetchWithBypass`) | 현행 코드(`181ecb0`)가 이미 이 상태였으나 **쿠팡(403)·스마트스토어(429)·SSG(403)·올리브영(403)·G마켓(403)·에이블리(403)·지그재그(Node 200+0B)** 모두 본문 수집 실패 (`unscrapable-sites.md:10-26`, `verify-r1.md:1-6`). | 단순 UA 문자열 위장만으로는 Akamai/Cloudflare/네이버 봇 차단을 통과하지 못함. 원칙 위반이면서 실익도 없음(제거 대상 P0-1). |
| **HTTP 클라이언트를 Node `fetch`에서 `curl`로 교체** (지그재그) | 지그재그 메인(`https://zigzag.kr/`)은 Headless 39B·Node `fetch` 0B이나, **정직한 UA `curl` 단발 요청 시 200 OK(67KB, `__NEXT_DATA__` 포함)** (`unscrapable-sites.md:25`, `verify-r1.md:23`). | 사이트의 HTTP 클라이언트 필터를 클라이언트 교체로 통과하는 구조 + `robots.txt` `User-agent: * Disallow: /` 위반으로 **기존 토론에서 기각** (`blocked-channel-collect-debate.md:26,42`). |
| **AI 제공자 내장 fetcher 경유** (Gemini `urlContext` / Claude Code `WebFetch` 근사) | - Gemini `urlContext`: 쿠팡·스마트스토어·올리브영·G마켓 전부 `URL_RETRIEVAL_STATUS_ERROR` (`unscrapable-sites.md:28`).<br>- Anthropic 측 fetcher 근사(`WebFetch`): SSG(403)·G마켓(403)·올리브영(403)·스마트스토어(도구 거부)·11번가 메인(200이나 JS 렌더라 본문 없음) (`verify-r1.md:27-35`). | `robots.txt`가 `Claude-User`를 허용(SSG·지그재그·11번가)해도 SSG는 WAF가 403 차단. 현재 서버 `.env`에 `ANTHROPIC_API_KEY` 없음 (`verify-r1.md:26`). |

---

## 5. 예상 P0 / P1 / P2 및 사용자 결정 사항

- **P0 (즉시 실행 — 실측으로 확인된 비우회 경로 + 기존 합의 유지)**
  1. **11번가 상세 iframe 병합 복원 여부 확정**: §2의 1~3번 실측에서 11번가 상세 iframe `src`가 정직한 UA로 200 OK를 반환하면, URL만으로 상세 이미지까지 서버가 100% 자동 수집 가능(0.5일).
  2. **기존 합의 P0 유지**: 위장 UA 폴백(`fetchWithBypass`) 제거 및 투명 UA 복원(0.5일) + 차단 채널용 이미지 `Ctrl+V` 클립보드 붙여넣기 및 청크 상한 경고(0.6일, `blocked-channel-collect-debate.md:34-37`).
- **P1 (이번 §2 실측에서 200 OK 확인 시에만 착수하는 조건부 서버 경로)**
  1. **G마켓 `item.gmarket.co.kr` / `ItemDetailV2` 직접 파서**: §2의 4~6번 실측이 Cloudflare 없이 200 OK라면, G마켓은 `robots.txt`도 `* Allow: /`이므로 우회 논란 없이 URL만으로 상세 이미지까지 서버 수집 가능(0.5~1일). 반대로 403이면 즉시 폐기.
  2. **네이버 쇼핑 검색 API 보조 연동(선택)**: URL만으로 상세 이미지·고시정보는 못 얻지만, 차단 시 **상품명·가격·카테고리·브랜드·대표썸네일 1장**이라도 자동 채워 넣는 용도가 가치 있고 `channelProductNo` 매칭이 실측으로 성립하면 P1(0.5일). 상세 이미지가 필수라면 기각.
- **P2 (장기/조건부)**
  1. `ANTHROPIC_API_KEY` 도입 시 `robots.txt`가 `Claude-User`를 명시 허용한 **지그재그**에 한해 공식 `web_fetch` → `__NEXT_DATA__` 추출 검증(0.5일).
  2. 차단 채널에서 HTML 텍스트 vs 통이미지 구분(진단 모드) 수요 발생 시 **크롬 확장(unlisted)** 도입(3~4일).
- **사용자 결정 필요**: (1) 스마트스토어에서 상세 이미지 없이 **상품명·가격·대표썸네일만** 가져오는 공식 오픈API 반쪽 수집도 원하시는지? (2) `robots.txt`의 `User-agent: * Disallow: /`를 엄격 준수해 11번가 서버 스크랩도 중단할지, WAF 비차단 범위(11번가 본문+iframe)는 유지할지?
