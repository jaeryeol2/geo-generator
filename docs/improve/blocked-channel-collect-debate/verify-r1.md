# 진행자 실측·검증 (R1, 2026-10-24)

## 1. Gemini 코드 지적 검증 - 사실
- `src/lib/scraper/url-scraper.ts` `obtainPageHtml`(819): headless가 `reason: 'blocked'`(403/429 등)여도 `fetchWithBypass`(399)로 넘어간다.
- `fetchWithBypass`는 `BROWSER_HEADERS`(35-61) 두 프로필을 차례로 시도: Windows Chrome 124 UA + `Sec-Ch-Ua`/`Sec-Fetch-*` 고정값 → iPhone Safari 17 UA.
- 즉 현행(181ecb0 상태) 코드는 "차단 후 다른 설정(위장 UA)으로 재시도"를 하고 있다. `unscrapable-sites.md`의 "우회는 하지 않는다" 원칙, 사용자 결정 1과 불일치. (원복 커밋 43129b4가 8129832의 투명 UA 수정까지 되돌렸기 때문.)

## 2. robots.txt (정직한 UA 단발 요청, `robots/`에 원문 저장)
| 사이트 | 응답 | 요지 |
|---|---|---|
| 쿠팡 | 403 | robots.txt 자체가 차단 |
| 스마트스토어 | 200 | `User-agent: *` Disallow `/`. Googlebot·Googlebot-Image·StoreBot-Google·facebookexternalhit만 Allow. GPTBot·OAI-SearchBot·ClaudeBot·Claude-SearchBot·PerplexityBot 등 Disallow |
| SSG | 200 | Googlebot 계열 Allow(쿼리 2개 이상 상품 URL은 Disallow), Claude-SearchBot Allow, GPTBot·ClaudeBot 그룹 별도 |
| 올리브영 | 403 | Cloudflare 챌린지(robots.txt도 차단) |
| G마켓 | 200 | Cloudflare Managed content: `*` Allow + `Content-Signal: search=yes,ai-train=no,use=reference`. 학습 크롤러(ClaudeBot·GPTBot·Google-Extended 등) Disallow |
| 에이블리 | 403 | 챌린지 |
| 지그재그 | 200 | Googlebot·Claude-SearchBot·**Claude-User** 등 Allow, GPTBot·ClaudeBot·Google-Extended Disallow |
| 11번가 | 200 | `*` Disallow `/`, Googlebot·Claude-SearchBot·Claude-User 등 `/products/`·`/catalog` Allow |

해석(진행자): 지그재그·11번가는 사용자 요청형 AI fetch(`Claude-User`)를 명시 허용 → Claude `web_fetch` 경로가 robots상 정당. 스마트스토어는 `*` 전면 Disallow - 우리 서버 직접 요청은 robots 기준으로도 허용 대상 아님.

## 3. 지그재그
- 메인(`https://zigzag.kr/`) 정직한 UA curl 200, 67KB, `__NEXT_DATA__` 존재. 메인 HTML에 상품 링크 없어 상품 URL 실측은 미완.

## 4. Claude 측 fetch 근사 실측 (R1 Claude §6-1 요청)
- API `web_fetch` 실측은 **불가**: 서버 `.env`에 `ANTHROPIC_API_KEY` 없음(`dotenvx run` 확인). 그래서 현재 배포 설정에서 Claude 엔진 자체가 동작하지 않는다(추정 - UI 키 입력 경로 여부는 `model-scraper-debate.md` 주제 1 기각 항목 참고: 클라이언트가 키를 보내지 않음).
- 근사: Claude Code `WebFetch`(Anthropic 측 fetcher, JS 미실행)로 1회씩.
| URL | 결과 |
|---|---|
| `www.ssg.com/` | 403 |
| `www.gmarket.co.kr/` | 403 |
| 올리브영 상품(`goodsNo=A000000184228`) | 403 |
| 스마트스토어 상품 | 도구가 도메인 자체를 거부("unable to fetch from smartstore.naver.com") |
| `www.11st.co.kr/` | 200이나 본문 없음(JS 렌더 페이지 - 상품 링크 0) |
- 해석: robots.txt가 `Claude-User`를 허용해도 SSG는 WAF가 403. robots 허용 ≠ WAF 통과. API `web_fetch`는 UA가 다를 수 있어 결론은 "근사, 부정적 신호". JS 미실행이라 11번가·지그재그 같은 CSR/SSR 페이지는 SSR JSON이 HTML에 있을 때만 의미가 있다.

## 5. 11번가 상세 iframe 출처
- 정직한 curl로 메인 11KB, 상품 링크가 JS 렌더라 상품 URL 확보 실패 → **미측정**.
