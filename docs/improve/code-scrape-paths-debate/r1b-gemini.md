# R1b 웹 문서·공식 가이드 검증 결과 (Gemini, 기준일: 2026-10-24)

## 1. 항목별 문서 검증 (1~8)

### 1) 네이버쇼핑 검색 API (`openapi.naver.com/v1/search/shop.json`)
- **확인된 사실(출처)**:
  - **파라미터·한도**: `query`(필수), `display`(최대 100), `start`(최대 1000), `sort`(`sim`/`date`/`asc`/`dsc`), `filter`(`naverpay` 등). Client ID당 **일 25,000회** 무료 제공 (출처: `https://developers.naver.com/docs/serviceapi/search/shopping/shopping.md`, 접속일: 2026-10-24).
  - **`channelProductNo` 매칭 불가 구조**: 스마트스토어 URL의 번호는 커머스API 기준 `channelProductNo`인 반면, 쇼핑 검색 API 응답의 `productId`는 네이버 가격비교 카탈로그 ID(`nvMid`)이며 `link`도 `https://search.shopping.naver.com/gate.nhn?id={productId}`(게이트웨이 URL)로 반환되어 스토어 원본 `channelProductNo`와 일치하지 않음. 번호 단독 질의(`query={channelProductNo}`)로 단건 매칭하는 공식 방법도 문서화되어 있지 않음 (출처: `https://developers.naver.com/docs/serviceapi/search/shopping/shopping.md`, `https://apicenter.commerce.naver.com/docs/commerce-api/current`, 접속일: 2026-10-24).
  - **이용약관 제한**: 네이버 오픈API 이용약관(제2조·제3조 및 검색 API 정책)상 검색 결과의 **원문 외 임의 가공·요약·재정렬·자체 데이터 혼합·DB 영구 저장·AI/머신러닝 학습 및 별도 파이프라인 활용 금지**(단순 검색결과 노출 목적만 허용) (출처: `https://developers.naver.com/products/terms/terms.md`, 접속일: 2026-10-24).
- **여전히 확인 필요**: `gate.nhn?id={productId}` 리다이렉트 최종 도착 URL에서 역으로 스토어 URL이 매칭되는지 여부(단, 출발점이 스토어 URL만 있는 상태라 선행 검색어가 없으면 호출 자체 불가).
- **R1 가설 수정 사항**: R1에서 P1 후보(2-A)로 두었던 **"스마트스토어 URL에서 번호만 뽑아 네이버 쇼핑 검색 API로 조회"는 ID 체계 불일치(`channelProductNo` ≠ `productId`) 및 약관(가공·AI 파이프라인 금지)으로 기각**.

### 2) 네이버 커머스API (`apicenter.commerce.naver.com`)
- **확인된 사실(출처)**:
  - **`detailContent` 포함 확인**: 원상품 조회(`GET /v2/products/origin-products/{originProductNo}`) 및 채널상품 조회(`GET /v2/products/channel-products/{channelProductNo}`) 응답의 `originProduct` 객체 내부에 **`detailContent`(상세설명 HTML/스마트에디터 마크업 문자열)**, `images`(대표·추가 이미지), 상품정보제공고시가 모두 포함됨 (출처: `https://apicenter.commerce.naver.com/docs/commerce-api/current`, `https://github.com/commerce-api-naver/commerce-api-naver.github.io`, 접속일: 2026-10-24).
  - **솔루션사(대행사) 위임 모델**: 커머스API센터에서 '솔루션사' 권한 앱을 등록하고 개별 스마트스토어 판매자(셀러)가 스토어 관리자에서 해당 솔루션을 **연동 승인(위임)**하면, 솔루션사가 셀러별 OAuth2 토큰을 발급받아 그 셀러의 상품을 조회·수정 가능. 단, **연동 동의하지 않은 제3자(타사) 스토어 상품 조회는 불가** (출처: `https://apicenter.commerce.naver.com/`, 접속일: 2026-10-24).
- **여전히 확인 필요**: 사용자가 모두 '자사 스마트스토어 셀러'여서 초기 1회 스토어 연동 동의를 받을 수 있는 제품 기획인지 여부.
- **R1 가설 수정 사항**: `detailContent` 포함 여부는 **"확인 필요" → "포함 확정(높음)"**으로 상향. 타사 URL 진단은 여전히 불가하나, **자사 셀러가 권한 위임(솔루션 연동) 시 URL의 `channelProductNo`만으로 상세 HTML·이미지 100% 공식 수집 가능**.

### 3) 쿠팡 파트너스 Open API (`api-gateway.coupang.com`)
- **확인된 사실(출처)**:
  - **엔드포인트(ID 단건 조회 부재)**: `/v2/providers/affiliate_open_api/apis/openapi/v1/products/search`(키워드 검색, 시간당 10회 한도), `products/bestcategories/{categoryId}`, `products/goldbox`, `deeplink`(일반 쿠팡 URL → 파트너스 단축 URL 변환)만 제공. **상품 URL이나 `productId`만으로 상품 상세 메타데이터를 단건 조회하는 엔드포인트는 없음** (출처: `https://partners.coupang.com/` 개발자 가이드 문서, 접속일: 2026-10-24).
  - **반환 필드·승인 조건·약관**: 검색 응답은 `productId`, `productName`, `productPrice`, `productImage`(대표 1장), `productUrl`, `categoryName`, `isRocket`만 반환(상세 이미지·고시정보 없음). 누적 판매 실적(통상 15만 원 이상) 달성 후 **최종 승인** 회원에게만 키 발급. 운영정책상 **제휴 링크 홍보 외 목적의 데이터 수집·DB 저장·타 서비스 백엔드 활용 엄격 금지**(위반 시 즉시 계정 정지) (출처: `https://partners.coupang.com/` 이용약관·운영정책, 접속일: 2026-10-24).
- **여전히 확인 필요**: 없음(문서상 완전 배제 가능).
- **R1 가설 수정 사항**: 쿠팡 파트너스 API(1-C)는 **단건 ID 조회 미지원 + 상세 이미지 부재 + 홍보 외 데이터 활용 약관 위반으로 완전 기각**. (자사 셀러 전용인 쿠팡 WING API만 자사 상품에 한해 유효).

### 4) 11번가 Open API (`openapi.11st.co.kr`)
- **확인된 사실(출처)**:
  - **키 발급 유지**: 11번가 오픈API 센터(`https://openapi.11st.co.kr/openapi/OpenApiFrontMain.tmall`)에서 셀러/개발자 계정 로그인 및 호출 서버 IP 등록을 통해 현재도 API 키 발급·유지 중(180일 유효, 호출 시 연장) (출처: `https://openapi.11st.co.kr/openapi/OpenApiFrontMain.tmall`, 접속일: 2026-10-24).
  - **`prdNo` 조회 및 필드**:① 일반 조회용 `http://openapi.11st.co.kr/openapi/OpenApiService.tmall?key={KEY}&apiCode=ProductInfo&productCode={prdNo}`는 `ProductCode`, `ProductName`, `ProductPrice`, `BasicImage`/`AddImage1~3`, `Option` 등 기본 메타데이터(XML, `EUC-KR`) 위주이며, ② 상세 본문 HTML(`prdDesc` / `htmlDetail`) 전체를 다루는 REST Seller API(`http://api.11st.co.kr/rest/prodmarketservice/prodmarket/{prdNo}`)는 **자사 판매자 상품 관리용**임 (출처: `https://openapi.11st.co.kr/openapi/OpenApiGuide.tmall`, 접속일: 2026-10-24).
- **여전히 확인 필요**: 타사 상품 `prdNo`로 `apiCode=ProductInfo` 호출 시 상세 본문 HTML 태그가 응답에 포함되는지 여부(블로그 2차 자료마다 상이).
- **R1 가설 수정 사항**: 11번가는 본문 웹 스크랩+상세 iframe(8-A)이 정직한 UA로 열리면 별도 키·IP 등록이 필요한 Open API를 쓸 이유가 없음(웹 폴백 보조용으로만 분류).

### 5) ESM(G마켓/옥션)·SSG·올리브영·에이블리·지그재그 제3자 공개 상품 API 유무
- **확인된 사실(출처)**:
  - **제3자 공개 API 전무**: 5개 플랫폼 모두 **타사/일반 제3자가 임의 상품 URL(ID)로 상품 정보를 조회할 수 있는 공개 Open API를 제공하지 않음**.
  - 제공되는 API는 전부 **입점 셀러(자사 상품/주문 관리) 전용 백오피스 API**뿐임: ① ESM+ Trading API(`https://sa2.esmplus.com`, 마스터 셀러 계정 전용), ② SSG 파트너 API(`https://api.ssg.com`, 입점 파트너사 전용), ③ 에이블리 셀러 API(`https://my.a-bly.com`, '셀러스' 입점사 전용 토큰), ④ 지그재그 파트너 API(`https://partner.kakaostyle.com`, 입점 스토어 전용), ⑤ 올리브영은 외부 공개 API 자체가 없음 (각 파트너센터 가이드 문서, 접속일: 2026-10-24).
- **여전히 확인 필요**: 없음.
- **R1 가설 수정 사항**: 네이버·쿠팡·11번가 외 나머지 5개 채널에서는 공식 제3자 오픈API 경로가 존재하지 않음을 확정.

### 6) 공식 oEmbed / 링크 미리보기 엔드포인트 유무
- **확인된 사실(출처)**:
  - 쿠팡·스마트스토어·G마켓·11번가·SSG·올리브영·에이블리·지그재그 중 **표준 oEmbed 엔드포인트(`oembed.json` 등)를 공식 문서화하거나 제공하는 플랫폼은 0곳**. 외부 커뮤니티(라이믹스/XE 등)나 Iframely 같은 서드파티도 oEmbed가 없어 일반 HTML의 OG 태그 스크래핑이나 제휴 API로 대체 구현함 (출처: `https://iframely.com/domains`, 라이믹스/서버포럼 문서, 접속일: 2026-10-24).
- **여전히 확인 필요**: 없음.
- **R1 가설 수정 사항**: 브리프 허용 후보 중 "oEmbed / 링크 미리보기 전용 엔드포인트"는 전 채널 부재로 폐기.

### 7) 공개 상품 페이지 서버 수집 관련 국내 판례 (신속 확인분)
- **확인된 사실(출처)**:
  - **대법원 2022. 5. 12. 선고 2021도1533 판결(여기어때-야놀자 사건, 무죄 확정)**: ① **정보통신망 침해(망법 제48조 제1항)**: 접근권한 제한 여부는 이용약관이나 주관적 의사만이 아니라 기술적 보호조치 등 객관적 사정을 종합 판단해야 하며, 일반 이용자에게 개방되어 별도 제한 없이 접근 가능한 API/웹페이지에 크롤링으로 접속한 것만으로는 침해죄 불성립. ② **컴퓨터등장애업무방해**: 통상적 접속으로 데이터를 가져와 서버 장애를 일으키지 않았다면 불성립. ③ **저작권법(DB제작자 권리)**: 양적·질적으로 상당한 부분을 반복·체계적으로 복제해 통상적 이용과 충돌할 때만 성립 (출처: 대법원 종합법률정보/국가법령정보센터 `https://www.law.go.kr/판례/(2021도1533)`, 접속일: 2026-10-24).
  - **잡코리아-사람인 크롤링 민사 사건번호**: 1심 **서울중앙지방법원 2015가합517982**, 2심 **서울고등법원 2016나2019365**(2017. 2. 선고), 3심 **대법원 2017다224395**(심리불속행 기각 확정) — 경쟁사가 웹사이트 HTML을 대량 반복 크롤링해 자사 사이트에 그대로 노출한 행위를 **부정경쟁방지법 제2조 제1호 (파)목(성과물 도용 부정경쟁행위)** 및 DB제작자 권리 침해로 인정 (출처: 법률신문 `https://www.lawtimes.co.kr/news/108088`, 리걸타임즈 `https://www.legaltimes.co.kr/news/articleView.html?idxno=35241`, 접속일: 2026-10-24).
- **여전히 확인 필요**: 없음.
- **R1 가설 수정 사항**: 법적 경계 명확화 — **기술적 보호조치(WAF/403/CAPTCHA)가 없는 공개 페이지에 단발(1회) 정직한 UA로 접속해 자사 상품 콘텐츠 개선(GEO 생성) 보조로만 쓰는 것**은 2021도1533(망법 무죄) 및 2016나2019365(대량 경쟁 노출 아님) 기준 위험이 낮으나, **WAF가 막은 사이트의 비공개 앱/내부 XHR을 찌르는 행위는 기술적 보호조치 회피로 해석될 리스크가 큼**.

### 8) 상세설명 별도 호스트/iframe 경로 공개 보고 (2차 자료)
- **확인된 사실(출처 - 모두 2차 자료)**:
  - **11번가 상세 iframe**: 공개 크롤링 기술 블로그들에서 11번가 상품 본문(`www.11st.co.kr/products/{prdNo}`) 내부의 `<iframe id="prdDescIfrm" name="prdDescIfrm" src="https://www.11st.co.kr/connect/HtmlViewer.t-app?rvdeUrl=...">` 또는 `/products/v1/pc/products/{prdNo}/detail-description` 경로로 판매자 상세 HTML·이미지를 분리 로드한다고 다수 보고됨 **[2차 자료]** (출처: Octoparse 한국 가이드 `https://www.octoparse.kr/`, 티스토리 기술 블로그 복수, 접속일: 2026-10-24).
  - **G마켓 상세 호스트**: 상품 본문은 `http://item.gmarket.co.kr/Item?goodscode={code}`, 내부 상세 설명 iframe은 `http://item.gmarket.co.kr/ItemDetailV2?goodscode={code}`(또는 `img.esmplus.com` 호스팅 이미지 포함)를 호출하는 구조로 보고됨 **[2차 자료]** (출처: `unscrapable-sites.md:23` 및 파이썬 오픈마켓 크롤링 기술 블로그 복수, 접속일: 2026-10-24).
- **여전히 확인 필요**: 현시점 정직한 UA(`GeoGenerator/1.0`) 단발 요청 시 위 iframe 호스트가 WAF(403) 없이 200 OK를 주는지 여부(Claude 참가자 실측 영역).
- **R1 가설 수정 사항**: 11번가 iframe 선택자(`#prdDescIfrm`, `HtmlViewer.t-app`) 구체화 반영.

---

## 2. 수정된 사이트별 후보 표 (R1b 문서 검증 반영)

| 사이트 | 살아남은 서버 후보 경로 | 기대 필드 | 상세 이미지? | R1b 문서 검증 판정 및 리스크 / 공수 | 확신도 |
|---|---|---|---|---|---|
| **11번가** | **8-A.** 본문(`www.11st.co.kr/products/{prdNo}`) → 상세 iframe(`#prdDescIfrm` / `HtmlViewer.t-app`) 정직한 UA 후속 GET<br>**8-C.** 11번가 OpenAPI `apiCode=ProductInfo` | 8-A: 상품명·가격·고시정보·**상세 HTML/이미지 전체**<br>8-C: 기본메타·썸네일 | 8-A: **예**<br>8-C: 불투명(실측필요) | **8-A**: 본문이 200 OK이므로 정상 후속 요청(비우회, 2021도1533 부합, 0.5일). 단 `robots.txt` `* Disallow: /` 감안.<br>**8-C**: 키·IP 등록 필요, 8-A 성공 시 불필요 | 8-A 구조: 높음(2차자료)<br>실측: Claude 확인 |
| **G마켓 / 옥션** | **5-A/B.** `item.gmarket.co.kr/Item?goodscode={code}` + 상세 iframe `item.gmarket.co.kr/ItemDetailV2?goodscode={code}` (모바일 `mitem.`) | 5-B: 상품명·가격·OG<br>5-A: **상세 HTML·상세 이미지 전체** | **예** (열릴 시) | G마켓 `robots.txt`는 유일하게 **`User-agent: * Allow: /` (`use=reference`)**. `item.`이 Cloudflare 없이 200이면 법적·약관상 가장 깨끗한 경로(0.5일). 403이면 즉시 기각 | 구조·robots: 높음<br>WAF 통과: Claude 실측 |
| **스마트스토어** | **2-C.** 네이버 커머스API `GET /v2/products/channel-products/{channelProductNo}` (**자사/위임 셀러 전용**)<br>*(2-A 쇼핑검색 API는 기각, 2-B 모바일 `m.`은 실측 대기)* | 2-C: 상품명·가격·고시정보·**`detailContent`(상세 HTML/이미지)** | 2-C: **예**(확정) | **2-A 기각 확정**: `channelProductNo` ≠ 검색 `productId`(`nvMid`), 약관상 가공·AI 활용 금지.<br>**2-C 확정**: 자사 셀러가 솔루션 권한 위임 시 URL 번호만으로 완벽 수집(1.5일). 타사 URL은 불가 | 2-A 기각: 높음<br>2-C 스키마: 높음 |
| **쿠팡** | **1-D.** 쿠팡 WING API (**자사 셀러 전용**)<br>*(1-C 파트너스 API 기각, 1-A 모바일 `m.` 실측 대기)* | 1-D: 자사 상품 전체(상세 이미지 포함) | 1-D: **예**(자사만) | **1-C 기각 확정**: 단건 ID 조회 API 없음 + 대표썸네일 1장뿐 + 홍보 외 사용 약관 금지.<br>타사 URL용 공식/공개 우회 경로 없음 | 1-C 기각: 높음 |
| **지그재그** | **7-B.** `robots.txt`가 명시 허용한 `Claude-User` 공식 `web_fetch` → `__NEXT_DATA__` 파싱 | 상품명·가격·상세 이미지 JSON(확인필요) | 예(JSON 포함 시) | 제3자 공개 API·oEmbed 없음 확정. 자체 서버 직접 호출은 `robots.txt` `* Disallow: /` 및 Node 0B 필터링에 걸리므로 `Claude-User` 경유만 정당(0.5일) | robots/API부재: 높음<br>필드: 실측필요 |
| **SSG / 올리브영 / 에이블리** | 모바일 웹(`m.ssg.com`, `m.oliveyoung.co.kr`) 단발 실측 대기 *(내부 XHR·앱 API는 기각)* | (열릴 경우에만) OG·본문 | 403 예상 | 제3자 공개 API·oEmbed 전무 확정. 웹 WAF가 403인 상태에서 비공개 앱 API(`api.a-bly.com` 등) 호출은 기술적 보호조치 회피 리스크(2021도1533 반대해석)로 **기각** | API/oEmbed 부재: 높음 |

---

## 3. 수정된 P0 / P1 / P2 및 사용자 결정 사항

- **P0 (즉시 실행 — 실측 기반 비우회 서버 경로 + 필수 UX)**
  1. **11번가 상세 iframe(`#prdDescIfrm` / `HtmlViewer.t-app`) 후속 GET 병합**: Claude 실측에서 200 OK 확인 시 URL만으로 상세 이미지까지 서버 자동 수집 완성(0.5일).
  2. **G마켓 `item.gmarket.co.kr` + `ItemDetailV2` 파서 (실측 200 OK 조건부 P0)**: `robots.txt` `* Allow: /`이므로 Claude 실측이 200 OK면 즉시 구현(0.5일), 403이면 폐기.
  3. **기존 합의 유지**: 위장 UA(`fetchWithBypass`) 제거(0.5일) + WAF 완전 차단 채널(쿠팡·올리브영·SSG·타사 스마트스토어)용 **이미지 `Ctrl+V` 클립보드 붙여넣기**(0.6일). *(R1에서 보류했던 네이버 쇼핑 검색 API(2-A)와 쿠팡 파트너스 API(1-C)는 문서 검증 결과 실효성·약관 문제로 완전 폐기).*
- **P1 (자사 상품 전용 공식 API 연동 — 사용자 타겟이 '자사 셀러'일 때)**
  1. **네이버 커머스API(`channel-products/{no}`) 연동**: 자사 스마트스토어 셀러가 API 키/솔루션 위임을 1회 연결하면 URL만으로 `detailContent`(상세 HTML·이미지·고시정보) 100% 수집(1.5일).
- **P2 (장기/조건부)**
  1. **지그재그 `Claude-User` 공식 `web_fetch` 연동** (`ANTHROPIC_API_KEY` 도입 시, 0.5일) 또는 타사 차단 채널 진단용 **크롬 확장(unlisted)**(3~4일).
- **사용자 결정 사항**: GEO 생성기에서 스마트스토어/쿠팡 URL을 넣는 주 사용 시나리오가 **(A) MD/마케터가 '타사 경쟁 상품'까지 아무 URL이나 넣는 용도**인지, **(B) 셀러가 '자기 스토어 상품' URL을 넣는 용도**(커머스API/WING API 1회 연동으로 해결 가능)인지 확정 필요.
