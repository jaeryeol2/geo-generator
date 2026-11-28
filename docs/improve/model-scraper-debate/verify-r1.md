# 진행자(Claude 메인 세션) 실측 검증 - Round 1 이후 (2026-10-23)

로컬 macOS + 로컬 Chrome(가정용 회선, Lightsail 데이터센터 IP 아님)에서 실제 코드(`scrapeProductUrl`)와 실제 Gemini API로 측정. 표본이 작아 경향 판단용.

## A. Gemini 모델 실측 (`generateContent` v1beta)
| 모델 | thinkingBudget:8000 + responseMimeType json | thinkingLevel:low | urlContext |
|---|---|---|---|
| gemini-3.6-flash | 200, 6.8s | 200, 6.2s | 200, 10.6s |
| gemini-3.8-flash | 200, 9.3 / 8.5 / 7.4 / 8.8s | 200, 3.0s | 200, 18.6s |
| gemini-4-argon | 200, 4.9 / 12.9 / **61.4** / 4.9s | 200, **66.6s** | 200, 41.1s |
- **`thinkingBudget`은 세 모델 모두 수용**(400 없음) → 모델 교체로 Gemini 추출이 깨지지 않음. 양측 "확인 필요" 해소.
- 소형 프롬프트(입력 ~90~180 토큰)에서도 gemini-4-argon 지연 편차가 매우 큼(5s~66s). 3.8-flash는 7~9s로 안정. 실제 추출(이미지 + 긴 시스템 프롬프트 + 2-pass 직렬)에서는 격차가 더 커질 것으로 추정.
- JSON 파싱은 전 케이스 성공.

## B. 스크래퍼 실측 (`scrapeProductUrl` 그대로)
| 사이트 | 결과 | 시간 | 비고 |
|---|---|---|---|
| 11번가 A | 실패 | 20.6s | 상품 페이지가 200/200바이트 응답(삭제/리다이렉트 추정) → headless 20s 타임아웃 후 실패 |
| 11번가 B | 성공 23,608자, 스펙 86 | 2.5s | iframe 5개(iframe 텍스트 669자), 세로 800px+ 이미지 7장 |
| 무신사 | 성공 7,256자, 스펙 10 | 4.6s | 큰 이미지 14장, lazy 이미지 68 |
| 29CM | 성공 3,474자, 스펙 21 | 4.7s | 큰 이미지 25장. raw HTML에 `robot` 포함 |
| 컬리 | 성공 7,786자, 스펙 24 | 3.6s | lazy 이미지 43 |
| Apple KR | 성공 2,864자 | 2.2s | raw HTML에 `robot` 포함 |
| **쿠팡** | 실패(봇 방어 판정) | 1.1s | "Access Denied"(403) |
| **네이버 스마트스토어** | 실패(봇 방어 판정) | 0.7s | "[에러] 에러페이지 - 시스템오류"(429) |
| **올리브영** | **성공으로 처리(327자)** | 1.4s | 실제로는 Cloudflare 한국어 챌린지 "잠시만 기다리십시오…"(403) |
| **G마켓** | **성공으로 처리(447자)** | 1.3s | 같은 챌린지 페이지(403) |

확인된 사실:
1. **새 P0 - 챌린지 페이지 오탐**: `isBotBlockedOrErrorPage`는 영어 `just a moment`만 잡고 한국어 Cloudflare 제목 `잠시만 기다리십시오…`를 못 잡는다. 또 headless 경로는 HTTP 상태(403)를 보지 않는다. 결과: 올리브영/G마켓은 챌린지 문구가 Source B로 성공 반환되고, `buildSourceBSection`은 Source B가 있으면 "직접 fetch 하지 말라"고 지시 → 모델은 챌린지 문구 기반으로 생성.
2. **한국 4대 채널(쿠팡·스마트스토어·올리브영·G마켓) 전부 상품 본문 획득 실패.** 스마트스토어가 이 툴의 1순위 대상인 점을 감안하면 "전방위 적용"은 아니다. 데이터센터 IP(Lightsail)에서는 더 나쁠 것으로 추정.
3. **모델 직접 fetch도 구제 못 함**: gemini-3.8-flash `urlContext`로 같은 4곳 → 전부 `URL_RETRIEVAL_STATUS_ERROR`. 무신사만 SUCCESS. (Claude `web_fetch`는 미측정, 확인 필요.)
4. **`robot` 문자열 버그 실재**: 29CM·Apple raw HTML이 `includes('robot')` = true → headless 실패 시 fetch 폴백이 이 정상 페이지들을 버린다. 단 headless가 성공하는 한 증상은 안 보임(폴백 전용 버그).
5. **이미지 갭 실재**: 텍스트가 잘 나오는 사이트도 상세 정보는 큰 이미지(14~25장)에 있음. URL 경로는 이 이미지를 VLM에 넘기지 않음.
6. **정상 사이트 성능은 양호**: 성공 케이스 2.2~4.7s. 지연 문제는 실패 경로(20s 타임아웃 + 폴백 + diagnose)에 집중.

## C. 미검증으로 남김
- Gemini P0-2(`form`/`[aria-hidden]`/`.banner` 셀렉터가 카페24/고도몰 본문 삭제): 표본에 해당 쇼핑몰 없음 → 확인 필요. 측정한 사이트들은 본문 텍스트가 정상 추출됨.
- Gemini P0-4(UA/webdriver 은폐로 WAF 통과): 쿠팡(Akamai)·Cloudflare 챌린지는 UA 변경 수준으로 뚫리지 않을 가능성이 높음(추정). 우회 시도 자체가 사이트 약관 문제 소지.
- 메모리 사용량, 동시성: 미측정.
