# R2 - Claude (최종, 2026-10-24)

## 1. Gemini R1b - 수용 / 반박

**수용**
- 네이버쇼핑 검색 API 기각: ID 체계가 다르고(`productId`=가격비교 ID), 약관상 저장·AI 입력이 금지된다. 진행자 확인으로 검색 API 3종 신규 신청이 2026-07-31에 종료된 것도 근거에 더한다.
- 쿠팡 파트너스 API 기각: ID 단건 조회가 없고, 홍보 외 용도는 제한된다.
- 11번가 Open API는 웹 경로가 열려 있으므로 불필요하다. WAF가 막은 사이트에서 내부 XHR이나 앱 API를 찌르는 것은 기각한다(에이블리).
- 판례 해석: 2021도1533은 "보호조치·약관 등 객관적 사정의 종합"으로 접근권한을 판단했다. 잡코리아-사람인에서 법원이 문제 삼은 것은 IP 분산·VPN·UA 은폐였다(진행자 2차 확인). 둘 다 "정직한 단발 요청은 허용, 차단 회피는 금지"라는 선을 지지한다.

**반박**
- 커머스API 조회 응답에 `detailContent`가 있다는 "확정"은 과신이다. 확인된 것은 등록 요청 쪽뿐이다(`verify-r1.md`). 실호출 1건 전까지는 확인 필요로 둔다.
- 11번가 `HtmlViewer.t-app`·`detail-description` 경로는 실측과 다르다. 실제 경로는 11번가 JS가 설정하는 `/products/{id}/view-desc`다(Claude 실측, 진행자 재현).
- G마켓 `item.`/`ItemDetailV2` P0는 폐기한다. 실제 상품코드로 보내도 403이다. robots의 `*` Allow는 WAF 통과와 무관하다.
- 지그재그를 "`Claude-User` 경유만 정당"으로 본 것에는 사실 하나만 받는다. robots가 이름을 적어 허용한 쪽은 Claude-User이고, 우리 UA는 아니다. 하지만 경로로서는 약하다.
  - 서버에 `ANTHROPIC_API_KEY`가 없고, `web_fetch`는 문서를 텍스트로 변환해 넘기므로 `<script id="__NEXT_DATA__">` 안의 JSON(상세 이미지 23장)을 잃을 가능성이 높다(추정).
  - Gemini가 근거로 든 "node fetch 0B"는 재현되지 않았다.
- "제3자 공개 API 없음"(ESM·SSG·에이블리·지그재그·올리브영)과 "oEmbed 없음"은 실측과 모순되지 않는다. 다만 인용된 파트너 센터 URL은 검증하지 않았으니 "추정"으로 둔다.

## 2. 최종 입장

### a) robots `*` Disallow (지그재그·11번가·global.gmarket)
- 2021도1533의 기준은 객관적 사정의 **종합**이다. robots.txt는 운영자 의사가 기계로 읽히게 공개된 표시라서 "객관적 사정"의 한 요소가 될 수 있다. 다만 기술적 보호조치는 아니다. 판결 해설[R1 §5-8]에도 robots 언급이 없으므로 확인 필요다.
- 세 곳 모두 WAF·로그인·토큰 없이 200을 준다. 우리 요청은 MD 1명이 버튼을 1번 누를 때 URL 1개(11번가는 2개)이고, 대량·반복 복제가 아니다. DB제작자 권리 요건인 "상당한 부분"과 업무방해 요건인 "장애 발생"과는 거리가 멀다.
- 그래서 **리스크는 낮지만 0은 아니다**. 그리고 11번가는 지금 운영 코드가 이미 같은 robots 조건에서 수집하고 있다. 지그재그를 막고 11번가를 두는 것은 일관성이 없다.
- **권고**: 세 곳 일괄로, 아래 가드레일을 걸고 진행한다. 반영(중단)을 택하면 11번가 수집도 함께 멈춘다. 이 선택은 사용자 결정 1로 넘긴다.
  - 정직한 `GeoGenerator/1.0` UA, 사람이 요청한 1건 단위만, 실패하면 재시도 없음, 서버에 저장·캐시하지 않음(세션 결과에만 사용).

### b) global.gmarket - B등급, 기본값 아님, 사용자 승인 시 P1
- 회피 성격(중간): 국내 `item.`이 403을 주는 상황에서 같은 운영사의 다른 호스트로 간다. robots도 `*` Disallow다. a)의 다른 두 곳과 달리 "막힌 문 → 다른 문" 구조라서 한 단계 위험하다.
- 데이터 정합성(표본 1건, 정직한 단발 요청):
  - global `dcPrice` 1,387,090원 = 다나와 통합검색에서 같은 리스팅명("…트루블랙 500 USB-C 무결점", 10몰)의 최저가 1,387,090원. 국내 G마켓 가격과 일치할 가능성이 높다(G마켓 페이지 자체는 403이라 직접 대조는 못 함).
  - 상세 HTML(`goodsDescriptions.detail`)과 고시정보 값은 한국어 원문이다. 타이틀만 영문 슬러그로 바뀐다. 남는 위험: 해외 전용 가격·옵션·품절 상태 차이(확인 필요), 고시정보 항목명이 `VIP_ITEM_TEXT_*` 키로만 온다.
- 채택한다면 조건: 진단 모드에 "G마켓 해외 스토어 기준" 배지, 상품명은 상세·고시정보 쪽 한국어 값 사용, 가격은 GEO 결과의 사실로 쓰지 않고 참고 표시만. 옥션은 대응 경로가 없다.

### c) 운영 모드 공식 API 우선순위
1. 네이버 커머스API(솔루션 위임)를 먼저 한다(스마트스토어 셀러 비중이 클 것으로 추정). 게이트: 실호출 1건으로 조회 응답에 `detailContent`가 있는지 확인. 2. 쿠팡 WING은 기존 게이트(키 유형·로켓그로스·IP·180일)를 그대로 둔다.
- 둘 다 "자기 상품 URL을 넣는 셀러" 시나리오가 확정돼야 착수한다(사용자 결정 3).

## 3. P0 구현 상세 (`src/lib/scraper/url-scraper.ts` 흐름)
현재 흐름은 `scrapeProductUrl`(938) → `assertSafePublicUrl` → `obtainPageHtml`(819: headless → fetch) → `parseProductHtml`(880)이다.

1. **P0-1 정직한 fetch**
   - `BROWSER_HEADERS`(35)를 단일 `FETCH_HEADERS`(도구 UA·Accept·Accept-Language)로 바꾸고, `fetchWithBypass`(399)의 루프를 제거해 `fetchStaticHtml`로 이름을 바꾼다.
   - `obtainPageHtml`: `headlessResult.reason === 'blocked'`이면 fetch 없이 반환한다. 43129b4^ 시점의 `tool-identity.ts`를 복원한다.
2. **P0-2 지그재그**
   - `obtainPageHtml` 맨 앞에 `FETCH_FIRST_HOSTS = ['zigzag.kr']`를 두고, 해당 호스트면 headless를 건너뛰고 `fetchStaticHtml`만 1회 보낸다.
   - 이유: headless는 빈 문서(39B)를 받는다. 지금 순서로도 폴백으로 도달은 하지만, Chrome을 띄우는 시간이 낭비이고 headless 결과를 결정적으로 예측할 수 없다.
   - `parseProductHtml` 진입 전, `scrapeProductUrl`에서 `extractZigzagNextData(html)`를 호출한다(새 파일 `src/lib/scraper/channel-extras.ts`, 순수 함수).
     - 반환값: `{ specs: [이름, 최종가, essentials 13…], imageUrls: description 안 <img> + product_image_list }`
     - specs는 `mergeUniqueSpecs`로 합치고, imageUrls는 `detailImageUrls` 인자로 넘긴다.
   - 가시 텍스트가 848자라 `MIN_MEANINGFUL_TEXT_LENGTH`(80)와 본문 50자 조건은 통과한다.
3. **P0-3 11번가**
   - `renderWithHeadlessBrowser`에 `page.on('dialog')`를 단다. 메시지가 `판매가 중지된 상품`이면 dismiss하고 새 reason `product_unavailable`("판매 중지·삭제된 상품")로 즉시 반환한다.
     - 현재 20초 타임아웃은 이 `alert`가 페이지를 붙잡기 때문으로 추정한다. 스텁 HTML에 `alert(…); history.back()`이 있다.
   - fetch 경로에서도 같은 문자열(256B 스텁)이면 같은 reason으로 처리한다.
   - `parseProductHtml` 성공 후 `scrapeProductUrl`에서, 호스트가 `11st.co.kr`이고 경로가 `/products/(\d+)`이면 `fetchStaticHtml('https://www.11st.co.kr/products/{id}/view-desc')`를 1회 보낸다.
     - SSRF 재검증 경로를 그대로 탄다. 결과의 `<img src>`를 `detailImageUrls`에 합친다(중복 제거, 최대 20). view-desc가 실패해도 본 결과는 성공으로 유지한다.
4. **테스트** (`channel-extras.test.ts`, `node:test`, 실측 응답을 축약한 픽스처)
   - `extractZigzagNextData`: 이름·가격·essentials 개수·이미지 개수 / `isElevenStUnavailableStub`: 256B 스텁은 true, 정상 페이지는 false / `extractImgSrcs`: view-desc 축약본에서 16장
   - `url-scraper.test.ts`에 fetch 헤더에 브라우저 UA 토큰이 없는지 확인하는 1건
   - 공수는 약 1.5일이다. `unscrapable-sites.md`를 갱신하고 `docs/improve/` 문서 1개를 쓴다.

## 4. 최종 표

| 사이트 | URL만으로 서버 수집 | 상세 이미지 | 등급 | 우선순위 |
|---|---|---|---|---|
| 지그재그 | 예(본 URL fetch + `__NEXT_DATA__`) | 예(23) | A, robots `*` Disallow | P0 |
| 11번가 | 예(본문 + `/view-desc`), 판매중지는 즉시 실패 | 예(16) | A, robots `*` Disallow(현행과 같음) | P0 |
| G마켓 | global 호스트로만 | 예 | B, robots `*` Disallow | P1(사용자 승인 시) |
| 옥션 | 아니오(403) | - | 막힘 | - |
| 스마트스토어 | 아니오(429). 자사 상품은 커머스API | 자사만(`detailContent` 확인 필요) | D | P2(시나리오 확정 후) |
| 쿠팡 | 아니오(403). 자사 상품은 WING | 자사만 | D | P2 |
| SSG·올리브영·에이블리 | 아니오(403, 공개 API 없음 추정) | - | 막힘 | 캡처 경로 유지 |

## 5. 사용자 결정
1. **robots `*` Disallow 처리**: 일괄 진행(권고, 가드레일 포함) 또는 일괄 중단. 중단하면 지그재그 P0가 빠지고 11번가 현행 수집도 멈춘다.
2. **global.gmarket(B등급) 사용 여부**: 사용한다면 "해외 스토어 기준" 배지와 가격 참고 표시를 조건으로 한다.
3. **주 시나리오**: 타사 상품 진단(A)인가, 셀러 자기 상품(B)인가. B면 네이버 커머스API → WING 순서로 공식 연동한다.
4. **P0-1(위장 헤더 제거) 진행 확인**: 43129b4 원복이 이 부분까지 되돌린 것이 의도였는지.
