# 진행자 검증 (R1, 2026-10-24)

## Claude R1 핵심 주장 재현 - node fetch(Node 24), UA `GeoGenerator-research/1.0`, `Accept-Language: ko-KR`, URL당 1회
| URL | 결과 |
|---|---|
| `https://zigzag.kr/catalog/products/142247379` | 200, 116,334자, `__NEXT_DATA__` 있음 |
| `https://www.11st.co.kr/products/4777872749/view-desc` | 200, 3,192자, `<img>` 16 |
| `https://global.gmarket.co.kr/item?goodscode=4872647016` | 200, 190,581자, `__NEXT_DATA__` 있음 |
- 세 건 모두 Claude 실측과 일치한다(바이트 차이는 동적 영역 때문).
- "지그재그 node fetch 0바이트의 원인은 현행 위장 헤더(`BROWSER_HEADERS`)"라는 주장은 **미검증(추정)**. 검증하려면 위장 헤더를 보내야 해서 규칙상 하지 않았다. 다만 정직한 UA로 node fetch가 성공한다는 사실은 확정이고, P0-1(위장 헤더 제거) 이후에는 원인과 관계없이 경로가 성립한다.
- 이전 결론(`blocked-channel-collect-debate.md`)의 "지그재그는 서버 수집 불가 → 캡처"는 **틀렸다**. 이전 측정은 메인 페이지와 현행 코드 경로만 봤다.

## Gemini 측 웹 도구
- agy Gemini는 plan 모드에서 `search_web`을 쓸 수 있다(진행자 확인 - 네이버쇼핑 검색 API 공식 문서 필드 목록 반환). 이전 브리프의 "웹 없음" 전제는 틀렸고, R1b에서 웹 조사를 맡겼다.

## Gemini R1b 인용 검증 (진행자, 2026-10-24)
| Gemini 주장 | 대조 결과 |
|---|---|
| 네이버 오픈API 약관: 검색 결과 가공·저장·AI 활용 금지 (출처 `developers.naver.com/products/terms/terms.md`) | 출처 URL **404**. 다만 2차 보도(요즘IT, 토큰포스트, 브런치)가 같은 방향: 복사·저장·캐싱, AI 입력·학습, 결과 변조 금지, 원본 링크 의무. 추가 사실(2차): **검색 API 3종 신규 신청이 2026-07-31부터 막혔고, 기존 이용자는 2027-06-30까지 유예**(쇼핑 검색 포함 여부 확인 필요). → 네이버쇼핑 검색 API는 URL 문제와 별개로 신규 도입 자체가 어려울 수 있음 |
| 잡코리아-사람인: 2015가합517982 / 2016나2019365 / 2017다224395, "확인 필요: 없음" (출처 법률신문 `news/108088`) | 출처 URL **404**. 웹 검색으로 사건번호 연결 **미확인**(2016나2019365는 다른 자료에서 크롤링 정의 인용으로만 나옴). **과신.** 추가 사실(2차, byline.network): 법원이 문제 삼은 건 사람인이 **IP 분산·VPN 우회·UA 은폐**로 차단을 피한 점 → 우회 금지 원칙을 지지하는 근거 |
| 커머스API 조회 응답에 `detailContent` "포함 확정" | 확인되는 건 **등록 요청**의 `originProduct.detailContent`와, 수정 전 조회를 권장하는 공식 답변(discussions #1903)뿐. 조회 응답 스키마는 여전히 **확인 필요**. 과신 |
| 11번가 상세 iframe = `HtmlViewer.t-app` / `detail-description`(2차) | **실측과 불일치.** 11번가 자체 JS가 `/products/{id}/view-desc`를 설정(Claude 실측, 진행자 재현 200 `<img>` 16) |
| G마켓 `item.`/`ItemDetailV2` 조건부 P0 | Claude 실측 **403**(실제 상품코드) → 폐기 |
