# 🌐 GEO Generator (GEO & SEO Commerce Detail Generator)

> **과거의 '통 이미지' 한 장만 넣으면, AI 검색엔진(GEO)과 웹 검색엔진(SEO)에 최적화된 시맨틱 테이블·그리드 상세페이지로 원클릭 자동 변환**

---

## 📌 1. 기획 의도 및 프로젝트 배경 (Why GEO Generator?)

### 1-1. 과거의 현실 : 셀러의 "통 이미지" 중심 작업 방식
이커머스 상세페이지를 제작할 때 상품 사진, 연출 컷, 상세 스펙, 인증서, 주의사항 등 담아야 할 정보량이 매우 방대합니다.
이에 따라 국내 셀러들은 포토샵 등을 활용해 **"상품 사진 + 상품 상세 설명"을 하나의 긴 세로 캔버스(통 이미지, Full-length Canvas Banner)로 일괄 제작해 등록하는 방식**을 표준으로 사용해 왔습니다. 이 방식은 제작 속도가 빠르고 시각적 몰입도를 높이는 데 가장 효율적이었습니다.

### 1-2. AI 시대의 위기 : "텍스트 감옥"과 GEO의 부상
* **텍스트가 픽셀에 갇힌 문제:** 통 이미지는 시각적으로 화려하지만, 모든 텍스트와 핵심 스펙이 래스터 이미지(JPG/PNG) 픽셀 안에 갇혀 있습니다.
* **생성형 AI 검색(GEO)의 인덱싱 한계:** Perplexity, ChatGPT Search, SearchGPT, Google Gemini(AI Overviews) 등 최신 생성형 AI 검색엔진은 이미지 속 텍스트를 실시간으로 완전히 해독하지 못하며, 결과적으로 **비브랜드 자연어 검색 시 인용률 0%**라는 치명적인 노출 누락이 발생합니다.
* **소비자 검색 패턴의 변화:** 소비자는 더 이상 단순 키워드(예: `브랜드명 모델명`)만 검색하지 않습니다. *"원룸에서 냄새 안 나게 생선 굽는 팬 추천해줘"*, *"목 디스크 있고 옆으로 누워 자는 사람용 베개"*처럼 **일상적 고민과 상황 기반 자연어**로 AI에게 묻습니다.

### 1-3. GEO Generator의 솔루션 (Core Mission)
셀러가 상세페이지를 바닥부터 다시 작성하거나 코딩할 필요가 없습니다.
**기존에 보유한 과거 "통 이미지"나 운영 중인 상세페이지 URL만 넣으면:**
1. 🧠 **VLM(Vision-Language Model) AI**가 이미지 속 핵심 스펙, 특장점, Q&A를 정밀 추출합니다.
2. 📊 AI가 가장 읽기 좋아하는 형태인 **시맨틱 테이블(`<table>`), 특장점 그리드(`<dl>`), 상황별 태그, Schema.org JSON-LD**로 구조화합니다.
3. 🩺 **신규프로젝트 모드**에서는 기존 URL을 AS-IS로 진단하고, GEO 최적화 이후의 TO-BE 결과까지 함께 제시합니다.
4. 📋 스마트스토어, 쿠팡, 카페24 에디터에 **복사-붙여넣기만 하면 100% 깨짐 없이 즉시 배포 가능한 인라인 HTML**을 완성합니다.

---

## 🎯 2. GEO & SEO 설계 원칙 및 메커니즘

### 2-1. 3-Tier 소비자 멘탈 모델 (Zero-Knowledge Consumer Discovery)
AI 검색엔진이 소비자의 자연어 질문에 우리 상품을 **#1 정답 출처(Citation)**로 인용하도록 3단계 소비자 검색 여정을 시뮬레이션합니다.

```
[Tier 1: 완전 무지·원초적 상황/고민 탐색]
 └─ "더워서 요리하기 귀찮은데 시원하고 간편하게 한 끼 때울 만한 거 뭐 없을까?"
 └─ 의도: 상품/브랜드/스펙을 전혀 모르는 상태에서 상황·결핍 기반 질문
 └─ 대응: 상황 기반 GEO 해시태그 & 핵심 소구점 후킹 문구

[Tier 2: 광고 과장 의심·객관적 팩트/인증 검증]
 └─ "시원하다는 쿨링 의류 광고는 많은데 진짜 일반 옷보다 시원한지 시험 결과나 인증 있어?"
 └─ 의도: 광고성 문구를 배제하고 공인 성적서, 수치 데이터 요구
 └─ 대응: 공인 시험성적서, 수치 명세, 특장점 시맨틱 그리드 (<dl>)

[Tier 3: 실사용 환경·유지관리·생활 밀착형 호환성]
 └─ "혼자 사는데 대용량 사두면 남은 건 어떻게 보관하고 1인분씩 해먹기 편한가요?"
 └─ 의도: 실제 사용/보관/관리 환경에서의 호환성 확인
 └─ 대응: 표준 정밀 스펙 테이블 (<table>) & 실사용 Q&A (FAQ)
```

### 2-2. 생성형 AI 제품 인용 5대 소스 정합성 (`geo-guide.md`)
AI 모델이 신뢰하는 5대 데이터 소스 기준을 충족하도록 데이터를 가공합니다.
1. **구조화된 스키마 데이터 (Schema.org):** `Product`, `Offer`, `Brand`, `FAQPage` 표준 JSON-LD 분리 제공.
2. **공인 데이터시트 & 기술 명세:** 추상적 형용사 대신 구체적 수치(W, dB, mm, g, 인증번호) 명시.
3. **상업적 편향 배제 (Structural Skepticism 대응):** 과장 문구를 정제하고 객관적 팩트 위주 배치.
4. **시맨틱 표준 태그:** AI 크롤러 식별을 위한 표준 `aria-label` 및 헤딩(`<h1>`~`<h3>`) 계층 구조화.
5. **100% Inline CSS 백오피스 호환:** 국내 오픈마켓(네이버, 쿠팡 등)의 `<style>` 태그 필터링 정책에 완벽 대응하는 인라인 스타일링.

### 2-3. 냉정한 강점과 한계 (On-Page vs Off-Page) — `docs/geo-guide.md` 참고
GEO Generator가 자동화하는 영역은 **온페이지(On-Page) 구조화** 하나뿐입니다. 과장하지 않고 정리하면:

| ✅ 확실히 해결하는 것 | ⚠️ 이 툴만으론 못 채우는 것 |
| :--- | :--- |
| 통 이미지 속 텍스트 매몰 문제 자체 해소 (Schema.org 구조화는 기술적으로 확실) | **Tier 1(완전 무지·상황 탐색)** 발견 — 브랜드/모델을 모르는 사용자는 전문 리뷰·Listicle·커뮤니티 같은 **제3자 콘텐츠**를 거쳐야 이 상품을 처음 접함 |
| **Tier 2~3(스펙 확인·신뢰도 검증)** 질의에서 최우선 근거 출처로 작동 | 서드파티 리뷰 확보, Listicle 등재, 커뮤니티 평판 축적 — 전부 마케팅/PR 영역, 페이지 구조 개선만으로는 생기지 않음 |
| 엄격한 환각 방지(근거 없는 평점 조작 금지, 미확인 스펙은 `[확인 필요]` 처리) | 인용률을 정량적으로 보장 — AS-IS/TO-BE 진단의 TO-BE 점수는 시뮬레이션 추정치이지, 실제 AI 검색 로그 실측치가 아님 |

**JSON-LD와 시맨틱 테이블의 실제 역할 차이**: 최근 실증 연구들(Ahrefs, Fischman, Zhang·He·Yao 등)을 교차 검토한 결과, 눈에 안 보이는 JSON-LD `<script>` 마크업 자체가 AI 인용을 늘린다는 인과관계는 근거가 약합니다 — 다만 동일 상품을 파는 여러 페이지 중 이 리스팅을 식별(`gtin`/`mpn`/`sku`)하고 전통 검색(SEO) 노출에는 여전히 유효해 계속 생성합니다. 반면 눈에 보이는 시맨틱 `<table>`/`<dl>` 구조는 "AI가 페이지를 정확히 읽고 답을 조립하는 능력"과 더 직접적으로 연결된다는 간접 근거가 있어, 이 프로젝트는 **GEO 효과는 시맨틱 테이블에, SEO·상품 식별은 JSON-LD에** 무게를 둡니다. 근거 강도가 다른 두 주장을 같은 확신으로 서술하지 않습니다.

**결론**: GEO Generator로 온페이지(On-Page) 기반을 잡고, 외부 리뷰·커뮤니티 시딩 같은 오프페이지(Off-Page) 활동을 병행할 때 인용 확률이 실질적으로 올라갑니다. 온페이지 조치만으로 "무조건 1위 추천"을 약속하지 않습니다.

---

## 🗂️ 3. 신규프로젝트 / 운영용 — 목적이 다른 두 개의 워크플로우

상위 화면은 **엔진 탭(Gemini/ChatGPT/Claude/Ollama)과 같은 깊이**에 두 개의 모드 탭이 나란히 있습니다. 각 탭은 완전히 독립된 입력·결과 상태를 가지며, React 19의 `<Activity>`로 감싸져 있어 탭을 전환해도 입력 중이던 이미지·URL·메모가 사라지지 않습니다.

| | 🧭 신규프로젝트 (진단하기) | 🔄 운영용 (최적화하기) |
| :--- | :--- | :--- |
| **목적** | 신규 기획 상품 또는 **기존 운영 페이지를 진단**하고 GEO 최적화 방향을 제시 | 이미 구조화된 데이터를 **더 다듬고 최적화** — 진단은 하지 않음 |
| **AS-IS/TO-BE 진단(`geoAudit`)** | URL이 있으면 항상 진단 | **절대 진단하지 않음** — `geoAudit`는 항상 `null` (코드로 강제) |
| **입력** | 이미지 / URL / 직접 기입 조합 | 동일 |
| **출력** | AS-IS 진단표 + TO-BE 구조화 블록 + 시뮬레이터 + 결과뷰어 + 인라인 HTML | TO-BE 구조화 블록 + 시뮬레이터 + 결과뷰어 + 인라인 HTML |

> 두 탭이 만들어내는 "GEO 최적화 추천"의 실체는 **입력 데이터를 기반으로 새로 생성한 추천 구조(구조화 테이블/그리드 + 배치 가이드 + 복사용 HTML)**입니다.

---

## ✨ 4. 핵심 기능 (Features)

| 기능 분류 | 주요 내용 |
| :--- | :--- |
| **📸 스마트 캔버스 슬라이서** | 1만~3만px의 초고해상도 세로 통 이미지를 여백(Whitespace) 감지 알고리즘과 오버랩 버퍼(200px)를 통해 텍스트 잘림 없이 자연스러운 섹션 단위로 자동 분할 |
| **🔗 다중 소스 통합 수집** | **통 이미지 업로드 + 웹페이지 URL 크롤링(SSR/SPA 헤드리스 브라우저 렌더링 지원) + 셀러 수동 보완 텍스트**를 단일 파이프라인으로 통합 처리 |
| **🌐 엔진별 URL 직접 방문 분석** | 자동 스크래핑이 실패하거나 데이터가 불충분할 때, **Claude(`web_fetch`)·Gemini(`urlContext`) 서버 툴이 대상 URL을 직접 방문**해 스크래핑 데이터와 대조 분석(가격/재고/스펙 변경 여부 등)합니다. OpenAI·Ollama는 이 툴이 없어 기존처럼 스크래핑 실패 시 안내만 제공(URL을 그냥 프롬프트에 던져 추측시키는 방식은 환각이라 사용하지 않음) |
| **🤖 멀티 VLM AI 엔진** | **Google Gemini (3.6 Flash), OpenAI (GPT-5.6), Anthropic (Claude Sonnet 5), Local Ollama (Vision)** 전략 패턴 기반 플러그형 지원 |
| **📊 GEO 진단 스코어카드** | 5단계 루브릭 기반 GEO 완성도 진단(S~D 등급) 및 실시간 가상 소비자 검색 시나리오 AI 시뮬레이션 |
| **💾 세션 자동 복원** | 결과 JSON은 `sessionStorage`, 업로드 원본 이미지는 IndexedDB에 저장 — **[생성하기]로 결과가 한 번이라도 나온 뒤**라면 새로고침해도 입력·결과가 그대로 복원됩니다. 아직 결과가 없는 입력 중(이미지/URL/메모 draft, 스크래핑까지만 한 상태 포함)에 새로고침하면 그 draft는 폐기되고 초기 화면으로 돌아갑니다. 브라우저를 완전히 닫았다 열면(새 세션) 이전 이미지 데이터는 자동 정리됩니다 |
| **🔢 재생성 3회 제한** | 토큰 비용 절약을 위해 동일 입력 조합으로는 엔진당 최대 3회까지만 생성 가능(배지로 남은 횟수 상시 노출). 입력을 바꾸면 다시 3회부터 시작 |
| **🖼️ 원본 이미지 갤러리 & Placeholder** | 결과 프리뷰에 업로드 원본 이미지를 갤러리로 표시. 이미지 로드에 실패하면 무관한 대체 사진 대신 **"기존 이미지 영역" placeholder**로 대체(환각 방지) |
| **✏️ 실시간 데이터 에디터** | 추출된 스펙 테이블, 특장점 그리드, 마케팅 훅, FAQ, 모듈 배치 순서(최상단/중간/하단) 실시간 양방향 편집 |
| **🎨 100% 인라인 테마 내보내기** | 모던 블루(기본), 미니멀 모노, 웜 오렌지, 순수 시맨틱(노스타일) 4종 테마 지원 및 원클릭 클립보드 복사, WCAG AA 색상 대비 준수(Lighthouse 접근성 100점) |
| **🩺 스마트 자가 진단 UI** | API 키 누락, 스크래핑 차단, 이미지 처리 실패, 재생성 한도 도달 시 원인과 즉각적인 해결 가이드를 제공하는 자가 진단 모달 탑재 |
| **🔐 관리자 인증 시스템** | 이메일/비밀번호 로그인(JWT 세션) + 역할 기반 접근 제어(`USER`/`ADMIN`/`SUPER_ADMIN`). 관리자는 상단 헤더에서 계정 생성 가능, 임시 비밀번호는 최초 로그인 시 변경 강제. 생성 진행 중에는 관리자 페이지 이동/로그아웃이 비활성화되어 진행 중인 요청이 유실되지 않음 |
| **📦 콘텐츠 타입 인식 JSON-LD** | 입력이 실제 판매 상품인지(`product`) 순수 콘텐츠(`article` — 블로그/이벤트/회사소개 등)인지 AI가 판별해 `Product`+`Offer` 또는 `Article` 스키마를 선택 생성. 비커머스 콘텐츠에 가격/재고 같은 허위 구조화 데이터가 붙는 것을 방지 |

---

## 🏗️ 5. 기술 스택 & 아키텍처

```
geo-generator/
├── prisma/                          # SQLite(Prisma) 계정/인증 DB - schema, migrations, seed.ts(부트스트랩 관리자)
├── src/
├── app/                            # Next.js 16 App Router (Pure RSC Architecture)
│   ├── api/
│   │   ├── extract/
│   │   │   ├── route.ts            # providerId 기준 동적 디스패처
│   │   │   ├── claude/route.ts     # web_fetch 서버 툴 연동
│   │   │   ├── gemini/route.ts     # urlContext 서버 툴 연동
│   │   │   ├── openai/route.ts
│   │   │   └── ollama/route.ts
│   │   ├── auth/                   # login/logout/change-password
│   │   ├── admin/users/            # 관리자 전용 계정 생성/관리 API
│   │   ├── providers/status/       # AI 프로바이더 헬스체크 (Ollama 핑 포함)
│   │   ├── reevaluate/             # 에디터 수동편집 후 AI 재평가 엔드포인트
│   │   └── scrape/                 # Cheerio + Headless Chrome(puppeteer-core) 크롤러
│   ├── (no-layout)/login, change-password/  # 인증 없이 접근 가능한 페이지
│   ├── (with-layout)/admin/users/  # 관리자 전용 페이지
│   ├── layout.tsx
│   └── page.tsx                    # 순수 RSC 진입점 (Client 로직은 전부 하위로 위임)
├── proxy.ts                         # 인증 미들웨어 - 세션/역할 기반 라우트 보호
├── components/
│   ├── generator/
│   │   ├── GeoGeneratorClient.tsx   # 최상위 컨테이너: 세션 복원 게이트 + 모드 탭
│   │   ├── ModeTabBar.tsx           # 신규프로젝트/운영용 상위 탭 (엔진 탭과 동일 뎁스)
│   │   ├── GeneratorModePanel.tsx   # 모드별 독립 useGeoPipeline 인스턴스, <Activity>로 상태 보존
│   │   ├── EngineTabBar.tsx         # AI 엔진별 결과 대조 탭
│   │   ├── AiAuditConsole.tsx       # GeoScoreCard + AiSearchSimulator 컨테이너
│   │   ├── ResultViewerSection.tsx  # 프리뷰/에디터/내보내기 뷰 전환(자체 Activity 중첩)
│   │   └── DiagnosticModal.tsx
│   ├── MultiInputPanel.tsx          # 이미지 + URL + 직접기입(HTML DOM 자동감지) 통합 패널
│   ├── ProductDetailPreview.tsx     # 결과 프리뷰(원본 이미지 갤러리 + placeholder 포함)
│   ├── GeoScoreCard.tsx / AiSearchSimulator.tsx
│   ├── CodeExportPanel.tsx          # 100% 인라인 HTML & JSON-LD 복사 패널
│   ├── DataEditor.tsx               # 스펙/블록/태그 실시간 편집기
│   ├── Header.tsx / Footer.tsx / ImageUploader.tsx
│   └── ui/icons.tsx
├── hooks/
│   ├── useGeoPipeline.ts            # 모드별 입력/생성/세션복원/재생성한도 전체 파이프라인
│   ├── useSessionRestoreGate.ts     # "새 브라우저 세션인지" 판단 + IndexedDB 정리 게이트
│   ├── useProviderStatus.ts         # 서버 API 키 상태 조회 & 로컬 캐시 동기화(SSR-safe)
│   └── useVlmConfig.ts              # 로컬 스토리지 기반 AI Provider 설정 동기화
├── lib/
│   ├── ai/
│   │   ├── providers.ts             # VLM Strategy Pattern (Provider Factory)
│   │   └── route-helpers.ts         # SYSTEM_PROMPT, buildCompositePrompt(모드/URL fetch 분기)
│   ├── auth/                        # JWT 세션(jwt.ts), 비밀번호 해시(password.ts), 관리자 권한 가드
│   ├── db/prisma.ts                 # Prisma Client 싱글턴
│   ├── storage/session-store.ts     # sessionStorage(텍스트·결과) + IndexedDB(이미지 File) 영속화
│   ├── diagnostic/                  # 파이프라인 에러 자가 진단 헬퍼
│   ├── generator/                   # 파이프라인 오케스트레이션 헬퍼
│   ├── geo/                         # GEO 스코어러, 시맨틱 HTML/JSON-LD 빌더(SITE_THEME_PALETTE 고정 테마)
│   ├── image/                       # 캔버스 분할 슬라이서
│   └── scraper/                     # SSRF 가드 & Puppeteer 기반 헤드리스 크롤러, Schema.org 파서
└── types/product.d.ts               # ExtractedProductData, GeneratorMode 등 표준 스키마
```

* **Core Framework:** Next.js 16.3, React 19.2, TypeScript (Strict, Zero-`any`)
* **Styling:** Tailwind CSS v4, 100% Inline Style Generator, WCAG AA 색상 대비
* **Data & Scraping:** Cheerio, `puppeteer-core`(로컬 Chrome/Edge 재사용, `networkidle0` 대기 기반 SPA/CSR 렌더링), SSRF 방어 가드
* **Architecture Principles:**
  * **RSC Boundary:** `page.tsx`는 순수 React Server Component로 유지, 클라이언트 상태는 `components/`와 `hooks/`로 완벽 분리.
  * **모드별 상태 격리:** 신규프로젝트/운영용 두 탭은 완전히 독립된 `useGeoPipeline` 인스턴스를 가지며, React 19 `<Activity>`로 마운트를 유지한 채 숨김 전환.
  * **Zero External DB (상세페이지 생성 파이프라인):** 브라우저의 `sessionStorage`/IndexedDB를 활용한 무상태(Stateless) 고성능 파이프라인 — 상품 데이터는 서버에 저장하지 않음. (계정/로그인 정보는 별도로 SQLite(Prisma) 기반 자체 DB에 저장됩니다.)
  * **Memory Safety:** `URL.revokeObjectURL` 생명주기 관리 + IndexedDB 삭제 동기화로 대용량 이미지 처리 시 브라우저 메모리 누수 원천 방지.
  * **Fail-Fast, No Hallucination:** 스크래핑/AI URL 방문이 실패하면 추측 대신 명시적 폴백 안내. 이미지 인식 실패 시 무관한 대체 이미지 대신 placeholder 표시.

> ⚠️ **Next.js 16 / React 19는 학습 데이터와 다른 breaking change가 있을 수 있습니다.** 코드 작성 전 `node_modules/next/dist/docs/`와 `AGENTS.md`를 먼저 확인하세요.

---

## ⚡ 6. 시작 가이드 (Quick Start)

### 6-1. 필수 요구사항
* Node.js 20.x 이상
* (선택) Google Gemini, OpenAI, Anthropic API Key 또는 Local Ollama

### 6-2. 설치 및 환경 설정
```bash
# 1. 저장소 클론 및 패키지 설치
git clone git@github.com:jaeryeol2/geo-generator.git
cd geo-generator
npm install
```

`.env`는 git에 포함되지 않습니다. `cp .env.example .env` 후 사용할 AI 모델의 API 키를 채웁니다:
```env
# Google Gemini (기본 권장 — web_fetch/urlContext 등 URL 직접 방문 지원)
GEMINI_API_KEY="your-gemini-api-key"
GEMINI_MODEL="gemini-3.8-flash"

# OpenAI
OPENAI_API_KEY="your-openai-api-key"
OPENAI_MODEL="gpt-5.6"

# Anthropic Claude (URL 직접 방문 지원)
ANTHROPIC_API_KEY="your-anthropic-api-key"
ANTHROPIC_MODEL="claude-sonnet-5"

# Local Ollama (선택)
OLLAMA_ENDPOINT="http://localhost:11434"
OLLAMA_MODEL="llama3.2-vision"

# 계정 인증 (필수 - 값을 채우지 않으면 관리자 계정 시딩이 실패합니다)
AUTH_JWT_SECRET="충분히 긴 무작위 문자열"
ADMIN_PASSWORD="admin@example.com 계정용 임시 비밀번호"
ADMIN2_PASSWORD="admin2@example.com 계정용 임시 비밀번호"
```

부트스트랩 관리자 2명의 이메일(`admin@example.com`, `admin2@example.com`)은 `prisma/seed.ts`에 고정돼 있습니다 - 비밀번호만 위 두 환경변수로 채웁니다.

(선택) 값을 채운 뒤 `npx dotenvx encrypt` 실행 — `.env`의 값들이 암호화되고 복호화용 개인키가 담긴 `.env.keys`가 새로 생성됩니다. `npm run dev`/`build`/`start`는 이미 `dotenvx run --`으로 감싸져 있어 실행 시 자동 복호화됩니다. `.env`와 `.env.keys`는 둘 다 `.gitignore`에 등록돼 있으며, 암호화돼 있더라도 커밋하지 않습니다.

### 6-3. 개발 서버 실행
```bash
npm run dev
```
`npm run dev`/`npm run start`는 Next.js를 띄우기 전에 `prisma migrate deploy`(대기 중인 마이그레이션 적용, 없으면 스킵)와 `prisma db seed`(부트스트랩 관리자 계정 upsert)를 자동으로 먼저 실행합니다 — 둘 다 반복 실행해도 안전(idempotent)하므로 매번 실행돼도 중복 생성되지 않습니다. 별도로 `npx prisma migrate` 등을 직접 돌릴 필요 없습니다.

브라우저에서 [http://localhost:3010](http://localhost:3010) 로 접속하면 로그인 화면으로 이동합니다 — `admin@example.com`/`ADMIN_PASSWORD` 또는 `admin2@example.com`/`ADMIN2_PASSWORD`로 로그인하세요. `mustChangePassword`가 기본 `true`라 최초 로그인 시 비밀번호 변경 화면으로 이동합니다.

> 💡 `chrome-devtools` MCP는 별도 포트(3001)로 디버깅 Chrome을 자동 연결하도록 설정되어 있어(`.mcp.json`), 앱 기본 포트(3010)와 겹치지 않습니다. 별도 포트로 띄우는 작업 없이 `npm run dev`만 실행하면 됩니다.

---

## 💡 7. 사용 워크플로우

1. **로그인:** 관리자에게 발급받은 계정으로 로그인합니다(임시 비밀번호는 최초 로그인 시 변경 강제). `ADMIN`/`SUPER_ADMIN` 계정은 헤더에서 새 계정을 발급할 수 있습니다.
2. **모드 선택:** 상단에서 **신규프로젝트(진단하기)** 또는 **운영용(최적화하기)** 탭을 선택합니다. (전환해도 서로의 입력 draft는 유지됩니다)
3. **입력:** 기존 상세페이지 **통 이미지(JPG/PNG)**를 업로드하거나, 판매 페이지 URL을 스크래핑하거나, 텍스트를 직접 붙여넣습니다.
4. **생성:** 하단의 남은 횟수 배지를 확인하고 **[생성하기]** 버튼을 클릭합니다(동일 입력 기준 엔진당 최대 3회). 생성이 진행되는 동안에는 관리자 페이지 이동/로그아웃이 비활성화됩니다.
5. **확인 & 편집:**
   * **미리보기 탭:** 원본 이미지 갤러리 + 구조화 블록이 결합된 세련된 하이브리드 상세페이지 및 (신규프로젝트 모드라면) AS-IS/TO-BE 진단 리포트 확인.
   * **에디터 탭:** 스펙 표의 키/값 수정, FAQ 추가, 모듈 배치 위치 변경 및 AI 재평가.
6. **내보내기:** **[코드 내보내기]** 탭에서 원하는 테마의 인라인 HTML 또는 Schema.org JSON-LD(입력이 상품이면 `Product`+`Offer`, 순수 콘텐츠면 `Article`)를 복사하여 스마트스토어/쿠팡 상세설명 HTML 에디터에 붙여넣습니다.
7. **결과가 나온 뒤에는 새로고침해도 안전합니다:** 입력·결과가 세션 동안 자동 복원되며, 브라우저를 완전히 닫으면 정리됩니다. 단, 결과가 아직 없는 입력 중에 새로고침하면 그 draft는 유지되지 않고 초기 화면으로 초기화됩니다.

---

## 📄 License
Private & Proprietary. All rights reserved.
