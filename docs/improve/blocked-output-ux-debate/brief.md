# 토론 브리프: 차단 채널 대응 · 결과물 실효성 · 실무자/MD UX (2026-10-23)

선행 토론: `docs/improve/model-scraper-debate.md`(모델 3.8-flash 확정, 스크래퍼 P0 구현 완료 - 챌린지 오탐 수정, 상세 이미지 "이미지 가져오기" opt-in).

## 제품 요약
B2B 내부 툴(사용자: 상세페이지 제작 실무자·MD, 한국, 소수). 입력: 상세 통이미지 업로드 / 상품 URL 스크래핑 / 수기 메모 / 기존 퍼블리싱 HTML(배치 참고). 출력: Gemini(기본)·OpenAI·Claude·Ollama 2-pass 추출 → 100% 인라인 스타일 백오피스 HTML(네이버 스마트스토어·쿠팡·카페24 에디터에 붙여넣기용) + JSON-LD(참고용, 복사 CTA 없음) + 자체 GEO 점수(AS-IS/TO-BE, `lib/geo/scorer.ts`) + 3-tier 시뮬레이션 질의(실제 AI 검색 호출 아님) + 외부 확산 콘텐츠(커뮤니티/블로그 시딩 초안). 모드 2개: 신규프로젝트(진단하기, URL 있으면 AS-IS 진단) / 운영용(최적화하기, 진단 없음). 동일 입력 재생성 3회 제한.

## Claude(진행자)가 확인한 사실 (2026-10-23 실측)
### A. 차단 채널
- 우리 서버(headless Chromium/fetch) 차단: 쿠팡(Akamai 403), 네이버 스마트스토어(429 에러페이지), 올리브영·G마켓(Cloudflare 403 챌린지). Gemini `urlContext`도 4곳 모두 `URL_RETRIEVAL_STATUS_ERROR`.
- 이미지 CDN은 챌린지 없음: `shop-phinf.pstatic.net`(스마트스토어), `thumbnail*.coupangcdn.com`, `gdimg.gmarket.co.kr` → 존재하지 않는 경로에 404(=WAF 통과, 오리진 도달). 올리브영 이미지 CDN은 403 application/xml(S3 키 없음 응답으로 추정). 즉 **이미지 URL만 알면** 서버가 받아올 가능성이 높음(실제 상품 이미지로는 미검증).
- 기존 입력 경로: 이미지 업로드(사용자가 캡처), 수기 메모(텍스트 붙여넣기), "기존 퍼블리싱 DOM" 칸(HTML 붙여넣기 - 현재는 배치 참고 전용, 팩트 소스로 쓰지 않도록 프롬프트가 금지).
- 스크래퍼 파서(`scrapeProductUrl` 이후 cheerio 단계: JSON-LD/표 스펙/본문 텍스트/봇 판정)는 HTML 문자열만 있으면 네트워크 없이 재사용 가능한 구조.
- 공식 판매자 API: 네이버 커머스API(원상품 조회, 판매자 인증 필요), 쿠팡 WING Open API(HMAC, 판매자 Access/Secret Key + 업체코드). 응답에 상세 HTML이 들어 있는지는 **확인 필요**(공식 문서 미확인). 대행사가 고객사 판매자 키를 받아야 하는 운영 부담 있음.
- 우회(스텔스 UA, 레지덴셜 프록시, CAPTCHA 솔버)는 선행 토론에서 기각(약관·법적 리스크, 실효성 낮음).

### B. 결과물 실효성
- **AI 크롤러 접근 정책(robots.txt)**:
  - 스마트스토어: `GPTBot`, `OAI-SearchBot`, `PerplexityBot`, `ClaudeBot`, `Claude-SearchBot`, `Google-Extended`, `CCBot` 등 전부 `Disallow: /`, `User-agent: *` Disallow, **Googlebot·Googlebot-Image·StoreBot-Google만 Allow**.
  - 11번가: `*` Disallow지만 `OAI-SearchBot`, `ChatGPT-User`, `Claude-SearchBot`, `PerplexityBot`, `Google-Extended`, Googlebot, Yeti 등에 `/products/` Allow.
  - 무신사: GPTBot·OAI-SearchBot·ClaudeBot·PerplexityBot·Google-Extended 등 명시적 Allow.
  - 29CM·컬리: `*` Allow.
  - G마켓: `*` Allow, `GPTBot`·`ClaudeBot`·`Google-Extended` Disallow(OAI-SearchBot 등은 미확인). 실제로는 Cloudflare 챌린지가 모든 봇 앞에 있음.
  - 쿠팡·올리브영: robots.txt 자체가 WAF 차단/챌린지 페이지로 응답(일반 UA 기준).
- **환각 점검**(무신사 상품 1건, gemini-3.8-flash, 이미지 8장 + 스크랩 텍스트): 결과의 주요 사실(소재 프렌치 테리, 트레포일 로고, 시즌 2026 FW, 공식 수입 정품·브랜드 택, 실측 66/65/68/59cm, MADE IN CHINA는 라벨 이미지, 투웨이 지퍼·단독 세탁은 상세 이미지)이 원문 텍스트 또는 이미지에서 확인됨. "캥거루형" 포켓은 원문엔 "사이드 포켓"만 있어 **과장 1건**. AS-IS 38 → TO-BE 60점은 자체 scorer 산출(외부 기준과의 상관 검증 없음).
- 시뮬레이션 질의/인용 화면은 실제 AI 검색 결과가 아니라 모델이 생성한 가상 시나리오.
- 생성 1회 소요: 118s(이미지 8장, 2-pass).

### C. UX (코드·화면 기준)
- 단일 화면: 모드 탭 2개 + 엔진 칩 4개 + 입력 4칸(1.이미지 2.URL 3.메모 4.기존 퍼블리싱 DOM) + 생성 버튼. 결과: GEO 진단 리포트(점수 5개 항목), 1:1 인용 시뮬레이터, 탭 4개(구조화 결과 뷰어 / 백오피스 복사용 코드 / 추출 데이터 직접 수정 / 외부 확산 콘텐츠 추천).
- 화면 용어 예: "AI 시맨틱 DOM & Schema.org 구조화 솔루션", "GEO", "JSON-LD", "Non-Branded Discovery", "Zero-Fluff Fact Check", "Tier", "무손실 시맨틱 인덱싱", "VERIFIED_SPEC".
- 대기 118s 동안 단계 텍스트만 표시. 재생성 3회 제한. 세션은 결과가 1개 이상일 때만 새로고침 복원.
- Lighthouse 접근성 92, 기존 요소 color-contrast 실패 25건(text-zinc-400 등).
- 관련 소스: `src/components/MultiInputPanel.tsx`, `src/components/generator/GeneratorModePanel.tsx`, `src/components/` 하위 결과/리포트 컴포넌트, `src/hooks/useGeoPipeline.ts`, `src/lib/geo/scorer.ts`, `src/lib/geo/generator.ts`, `.claude/rules/geo-seo-standards.md`.

## 토론 주제
1. **차단 채널(쿠팡·스마트스토어·올리브영·G마켓)을 어떻게 "되게" 할 것인가.** 합법·약관 범위 안에서, 실무자가 실제로 쓸 수 있는 최소 구현 하나를 권고(예: 사용자 브라우저에서 렌더된 페이지를 넘겨받는 북마클릿/확장, 페이지 소스 붙여넣기, 공식 판매자 API, 전체 페이지 캡처 가이드 등). 구현 범위·보안(신뢰 경계)·UX 흐름을 구체적으로.
2. **AI 결과 데이터가 정말 효과가 있는가.** 무엇이 실제로 측정 가능한 가치이고 무엇이 검증되지 않은 주장인지 구분. robots.txt 사실을 반영해 채널별 GEO 효과 상한을 평가. 자체 점수·시뮬레이션이 사용자를 오도할 위험과 대책. 효과를 검증하려면 무엇을 측정해야 하는지(최소 실험 설계).
3. **실무자·MD가 쓰기에 UX가 적합한가.** 주요 마찰 지점, 용어, 대기 시간, 결과 화면의 우선순위(MD가 실제로 필요한 산출물은 무엇인지), 개선안 P0/P1/P2.

## 공통 규칙
- 코드 근거는 파일:줄 또는 함수명. 추측은 "추정", 외부 사실 불확실은 "확인 필요".
- 각 주제마다 하나의 권고 + 우선순위 목록. 이 단계(소수 내부 사용자)에 맞게 과잉 설계 지양.
- 한국어.
