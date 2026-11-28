# 진행자 실측·검증 - Round 1 이후 (2026-10-23)

## A. 사용자 브라우저(headful Chrome)에서 차단 채널이 열리는가
puppeteer로 띄운 **창 있는 Chrome**(자동화 플래그는 남아 있음, 가정용 회선):
| 대상 | 결과 |
|---|---|
| 올리브영 상품 상세 | 200, 본문 5,375자, 600px+ 이미지 7장(`image.oliveyoung.co.kr`) - headless에선 Cloudflare 챌린지였던 곳 |
| G마켓 상품 상세 | 200, 본문 22,340자. 상세설명은 **같은 오리진 iframe** `item.gmarket.co.kr/Item/ItemDetailV2?...`에 있음 → 북마클릿이 `iframe.contentDocument`로 읽을 수 있음(동일 출처). 전체 outerHTML 1.49MB |
| 쿠팡 상품 상세 | 403 Access Denied (자동화 브라우저 탐지로 추정. 일반 사용자 Chrome에서는 열림 - 사람이 쇼핑하는 사이트) |
| 스마트스토어 스토어 홈 | 로그인 페이지로 리다이렉트(자동화 프로필 추정). 상품 상세의 렌더 DOM 내용은 **확인 필요** |

서버(`fetchPublicImage`, Referer=상품 URL)로 브라우저가 렌더한 이미지 URL 다운로드:
- 올리브영 7/7 성공(webp/jpeg/png), G마켓 5/5 성공. 이미지 CDN은 WAF 챌린지가 없어 **URL만 넘겨받으면 기존 `/api/scrape/image`가 그대로 동작**.

결론: "사용자 브라우저에서 렌더된 DOM(+같은 출처 iframe)을 넘겨받고, 이미지는 기존 프록시로 받기"는 올리브영·G마켓에서 실측으로 성립. 쿠팡·스마트스토어는 실사용 브라우저 검증 필요.

## B. Claude R1의 코드 주장 검증 (모두 사실)
- `AiSearchSimulator.tsx` "AI 인용 가능성" = `min(98, max(75, (totalScore || 78) + 8))` → 항상 75~98%.
- `route-helpers.ts:138` 프롬프트가 `asIsScore (25-50), asIsGrade ("C"|"D")`로 범위 강제 → AS-IS는 구조상 낮게 나옴.
- `route-helpers.ts:757/767` 파싱 실패 시 기본값 asIs 28 / toBe 94.
- `GeoScoreCard.tsx:57` 값 없을 때 폴백 92점 / 'S'.
- `GeneratorModePanel.tsx:109` 스크래핑 실패 모달이 "본문 루트 `<div>` HTML을 3.메모에 붙여넣기"를 안내 - 메모(Source C)는 HTML 정제·길이 상한 없음.

## C. 결과 사실 근거 점검 (무신사 1건, 브리프 B와 동일)
주요 사실 원문/이미지 근거 확인, 과장 1건("캥거루형" 포켓).
