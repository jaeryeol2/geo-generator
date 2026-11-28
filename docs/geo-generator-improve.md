# geo-generator 개선 or 리뉴얼

## 결정사항 요약 (논의 완료, 확정)
- **URL 자체분석 — 정정 및 재확정 (2026-08-31 재검토)**: 이전 회차에서 "AI는 URL을 절대 방문할 수 없다"고 확정했던 것은 **틀린 판단**이었음을 공식 문서 확인 후 정정한다(당시엔 코드 구조만 보고 판단, 프로바이더별 실제 API 기능은 검증 안 함). 검증 결과:
  - **Claude(`claude-sonnet-5`)**: `web_fetch` 서버 툴 지원 확인(`docs.anthropic.com` 최신 문서). `tools: [{type:"web_fetch_20260318", name:"web_fetch"}]`를 요청에 추가하면 **클라이언트 왕복 없이 단일 API 호출 안에서** 실제로 URL을 fetch해서 응답에 포함시켜준다. 추가 과금 없음(가져온 콘텐츠의 토큰만 과금). 단, **JS로 렌더링되는 페이지는 지원 안 함**(정적 HTML/PDF만) — 즉 WAF/캡차로 막힌 사이트나 우리 Puppeteer도 못 뚫는 케이스는 이것도 똑같이 실패할 가능성이 높다. 만능 해결책이 아니라 "추가 시도 경로" 정도로 취급.
  - **Gemini(`gemini-3.6-flash`)**: `urlContext` 툴 지원 확인(`ai.google.dev` 공식 문서, GA 상태). `tools: [{urlContext: {}}]`만 추가하면 모델이 자동으로 판단해서 URL을 방문(내부 인덱스 캐시 우선, 없으면 실시간 fetch). 요청당 URL 최대 20개, URL당 최대 34MB, HTML/JSON/PDF/이미지 지원.
  - **OpenAI(`gpt-5.6`)**: 검증 결과 `web_search` 툴은 개방형 검색 전용이고, 개발자가 특정 URL을 강제로 fetch하게 만드는 공식 툴은 없음(`open_page`는 추론 모델 내부 동작이라 직접 제어 불가). **이 방식 미지원.**
  - **Ollama(로컬 모델)**: 인터넷 접근 자체가 없는 로컬 추론이라 원천적으로 **미지원.**
  - **최종 결정**: 스크래핑이 부족/실패했을 때, **Claude·Gemini 엔진에 한해서만** 해당 서버 툴을 켜서 URL을 실제 방문한다. OpenAI·Ollama 엔진은 이 경로 미지원이라 기존처럼 "직접 텍스트/HTML 입력" 폴백 안내만 제공. (참고: raw URL 문자열만 프롬프트에 던지고 정식 툴 없이 "분석하라"고 시키는 건 여전히 환각이므로 절대 금지 — 이번에 확정한 건 정식 서버 툴 사용이라는 점이 다름.)
  - **역할 정정(최초 의도 재확인)**: 방문 결과는 "스크래핑이 없을 때 쓰는 대체물"이 아니라, **스크래핑으로 얻은 데이터(부분적이더라도)와 대조 분석하는 용도**가 최초 의도였다. 즉 스크래핑이 일부라도 성공했다면 그 텍스트와 AI가 직접 방문해 얻은 내용을 서로 비교해서(가격/재고/스펙 변경 여부, 스크래퍼가 놓친 섹션 등) 더 정확하고 완전한 쪽으로 합치거나 불일치를 표시해야 한다 — 이미 `SYSTEM_PROMPT`에 있는 이미지/URL/직접기입 3소스 간 `isInputConsistent`(Cross-Source Consistency Check) 패턴과 동일한 방식으로, [Source B: 스크래핑 텍스트]와 [AI 직접 방문 결과]를 한 쌍의 소스로 놓고 같은 대조 검증을 적용한다. `buildCompositePrompt()`의 URL 모드 지시문에 이 대조 요구사항을 명시해야 함(스크래핑 완전 실패 시엔 대조할 대상이 없으니 방문 결과만 단독 사용).
  - **구현 완료 (2026-08-31)**: `hooks/useGeoPipeline.ts`(스크래핑 실패해도 Claude/Gemini는 계속 진행), `lib/ai/route-helpers.ts`(`buildCompositePrompt`에 `supportsDirectUrlFetch` 분기 + `extractFinalClaudeText`/`extractFinalGeminiText` 헬퍼), `app/api/extract/claude/route.ts`(`web_fetch_20260318` 툴 + `allowed_domains` 자동 제한), `app/api/extract/gemini/route.ts`(`urlContext` 툴)에 반영 완료.
  - **라이브 테스트로 발견한 실제 버그(중요)**: Gemini에서 `responseMimeType:'application/json'` 강제 JSON 모드와 `urlContext` 툴을 동시에 켜면 **응답이 100초 이상 무한 대기(0바이트, 에러조차 없음)** 하는 미문서화 비호환 현상을 직접 API 호출로 확인했다(503 쿼터 초과와는 다른, 진짜 hang). 해결: 툴이 켜질 때는 `responseMimeType`을 아예 빼고 `SYSTEM_PROMPT`의 "JSON만 응답하라" 지시 + 기존 `parseJsonResponse()`의 중괄호 매칭 폴백 파서에 맡긴다 — 수정 후 실제 앱 라우트로 재현 테스트해서 15초대 정상 응답 확인. 또한 `urlContextMetadata.urlRetrievalStatus`가 실패(`URL_RETRIEVAL_STATUS_ERROR`)여도 모델이 유명 도메인에 대한 사전지식으로 그럴듯하게 답변하는 환각 사례를 실제로 목격 — "fetch 자체가 실패하면 사전지식에 의존하지 말라"는 지시를 프롬프트에 추가로 명시함.
  - **검증 한계**: `.env`에 `GEMINI_API_KEY`만 채워져 있어 Gemini는 라이브 API 호출로 직접 검증(성공)했지만, Claude는 `ANTHROPIC_API_KEY`가 비어있어 공식 문서 대조 + lint/tsc까지만 검증하고 라이브 호출은 못 했다. Claude 쪽에 실제 API 키가 생기면 한 번 더 라이브 검증 권장.
  - **본문만 좁히기(header/nav/footer 제외) — 확정**: 두 툴 모두 공식 문서에 "본문만 자동 추출"한다는 보장이 없다(Claude 문서엔 "retrieves the full text content"라고만 명시, Gemini 문서엔 관련 언급 자체 없음). 이 두 툴은 Anthropic/Google 서버에서 실행되는 server tool이라, 우리 스크래퍼(`lib/scraper/url-scraper.ts`의 `cleanHtmlToText()` + `NOISE_SELECTORS`)처럼 fetch 결과를 가로채 Cheerio로 물리적으로 걸러낼 지점이 없다. 그래서 가능한 수단은 **프롬프트 지시뿐**: `buildCompositePrompt()`의 URL 모드 블록에 "URL을 직접 방문해 분석할 경우 네비게이션/헤더/푸터/쿠키배너/광고/추천상품 캐러셀은 무시하고 실제 상품 상세 본문만 근거로 삼아라"를 명시(기존 `NOISE_SELECTORS` 카테고리를 자연어로 옮긴 것). Claude는 `web_fetch_20260209` 이상의 dynamic filtering(코드실행 기반 필터링)을 같이 켜면 이 지시를 기준으로 걸러내는 효과를 볼 수 있으나, 이 역시 자동 boilerplate 감지가 아니라 프롬프트 지시에 의존한다. **한계 인지**: 이 방식은 Cheerio 기반 제거보다 확실성이 떨어진다(모델이 지시를 따르는 정도에 좌우). 스크래핑 성공 시 쓰는 메인 경로(Source B)는 지금처럼 Cheerio로 완전히 걸러지므로 리스크는 실패 시 보조 경로에 한정된다.
- **세션 복원 아키텍처**: 결과 JSON은 `sessionStorage`, 업로드 원본 이미지(`File`)는 IndexedDB에 저장. 슬라이싱된 청크(2000-3000px+버퍼)는 저장하지 않고 복원 시 원본에서 재슬라이싱한다. IndexedDB는 브라우저를 완전히 닫아도 남아있는 영구 저장소라 "브라우저 종료 시 세션 삭제" 요구와 충돌하므로, `sessionStorage`의 세션ID 플래그로 "이 세션이 살아있는지"를 관리하고 플래그가 없으면(새로 브라우저를 켠 경우) 로드 시점에 IndexedDB의 잔여 데이터를 정리한다. IndexedDB는 동기 읽기가 불가능하므로 마운트 후 비동기 복원 + 로딩 스켈레톤이 필요하며(8/28 세션에서 겪은 `useProviderStatus` 하이드레이션 불일치 버그와 같은 종류의 함정이니 동일하게 주의), `handleRemoveImage`/`handleClearImages`의 기존 `URL.revokeObjectURL()` 호출 옆에 IndexedDB delete 호출도 나란히 추가한다.
- **상위 탭 구조**: 신규프로젝트/운영용 두 탭은 중첩이 아니라 동일 뎁스로 배치(엔진 탭과 나란한 레벨). 각 탭은 자체 `MultiInputPanel` 상태(업로드 이미지/URL/직접기입 draft)를 들고 있으므로, React 19의 `<Activity mode="visible"|"hidden">`로 감싸서 탭 전환 시에도 서로의 입력 draft가 날아가지 않게 한다(`next.config.ts`의 `cacheComponents` 설정은 불필요 — 컴포넌트에서 직접 쓰는 경우엔 상관없음). Activity가 hidden 전환 시 effect cleanup을 언마운트처럼 실행하므로, 앞으로 "언마운트 시 정리" 성격의 effect를 추가할 때는 탭 전환마다 잘못 발동하지 않도록 주의(현재 revoke 로직은 명시적 사용자 액션 기반이라 안전).
  - **구현 완료**: `components/generator/ModeTabBar.tsx`(신규), `components/generator/GeneratorModePanel.tsx`(신규, 기존 `<main>` 로직 이동), `components/generator/GeoGeneratorClient.tsx`(재구성), `hooks/useGeoPipeline.ts`(언마운트 cleanup effect 제거 — Activity hidden 전환 시 잘못 발동하던 버그 수정). 브라우저에서 한쪽 탭에 이미지+URL+텍스트 입력 → 다른 탭 전환 → 복귀 시 그대로 남아있는지(같은 blob URL 유지) 실제 확인 완료.

## 개선사항
- 기존 첨부파일(이미지), 스크래핑, 추가정보를 **신규프로젝트용, 운영용**으로 상위 두가지 탭으로 구분
- 두가지 탭은 서로 목적이 다르고 영향이 없다.

### 신규프로젝트
- 신규프로젝트용은 **가칭** '진단하기'로 현재 운영사이트 url, 추가정보 데이터 기반으로 geo에 인용하기에 부족한 부분을 ai api로 진단 및 출력물을 받는다.
  - **구현 완료 (2026-08-31)**: "퍼블리싱 DOM을 넣으면 GEO 최적화 추천을 준다"의 실체는 원본 페이지의 실제 시각적 DOM에 물리적으로 병합하는 게 아니라, 이미 있던 `blocks`(구조화 테이블/그리드+배치가이드) + `geoAudit`(AS-IS/TO-BE 진단) + `ProductDetailPreview.tsx` 렌더링 + 백오피스 복사용 인라인 HTML이 그대로 "추천 결과물"임을 재확인. 다만 실제 빠져있던 조각 하나 발견·수정: `buildCompositePrompt`(`lib/ai/route-helpers.ts`)가 AS-IS 진단(`geoAudit`) 트리거를 오직 `targetUrl` 유무로만 판단해서, URL 없이 "직접 기입"란에 퍼블리싱 DOM만 붙여넣은 경우엔 진단이 아예 안 켜졌음 → `mode`(신규프로젝트/운영용)를 처음으로 프론트(`useGeoPipeline.ts`)→백엔드(`MultiSourceInputData`→`providers.ts`→4개 route.ts)까지 스레딩. Gemini 라이브 테스트로 (1) URL 없이 DOM만 넣고 진단모드 → `geoAudit` 채워짐, (2) 같은 입력을 운영용 모드로 → `geoAudit` 안 채워짐(회귀 방지 확인), (3) 기존 URL 기반 진단모드 → 그대로 정상 동작, 3가지 다 확인 완료.
- ai api로 데이터를 보낼때 단순 스크래핑 뿐만아니라 url을 같이 보내어 ai가 스크래핑 데이터 및 직접 url을 반드시 우선 대조 분석 이후 추가정보가 존재하면 같이 조합하여 분석한다. **(확정, 엔진별 분기 — 원문 그대로 채택)**: Claude·Gemini는 스크래핑 데이터가 불충분할 때 `web_fetch`/`urlContext` 서버 툴로 URL을 실제 방문하고, 그 결과를 스크래핑 데이터와 **대조 분석**(불일치 시 플래그, 더 완전한 쪽으로 보강 — 기존 3소스 `isInputConsistent` 체크와 동일 패턴)한 뒤 추가정보와 조합한다(단, JS 렌더링 페이지는 여전히 실패 가능). OpenAI·Ollama는 이 경로 미지원이라 스크래핑 성공 시 본문만 사용. 상세는 상단 "결정사항 요약" 참고.
- 결과데이터는 geo-guide.md + 요청데이터 기반으로 종합 진단내용, 개선시 예상 인용률(as-is, to-be), 예상 시뮬레이터, 제공된 데이터 기반으로 원칙에(url 스크래핑 + [Claude/Gemini 한정] ai url 방문분석 + 추가정보) 해당하는 핵심 단어 또는 문장 추출, 각 원칙의 테이블의 위치 가이드, 각 원칙에 대한 결과물을 출력한다.
- 현재 프로젝트에 있던 직접수정도 결과물에 포함한다.
- 최종 결과물: 종합 진단표 및 진단내용, 예상 시뮬레이터, 각 원칙별 핵심 단어 또는 문장, 각 원칙 테이블이 해당 화면에 위치(배치) 가이드, 예상 결과 html table dom(실질 뷰어 + 복사용 코드), 직접수정
- 종합 진단표 및 진단내용은 부족한데이터, 화면의 구조 geo-guide.md에 해당하는 미흡한부분을 기본으로한다.(추가내용 추천받기)
- 고려사항: ai api가 url 스프래핑 또는 분석한 url의 이미지를 인식 또는 가져오지 못한다면 결과물에 대체할 이미지? 아니면 영역만 나타낼건가? **(확정)**: 제품과 무관한 진짜처럼 보이는 대체 사진은 넣지 않는다(환각 금지 원칙 위반, 실사용 리스크). 대신 범용 플레이스홀더(깨진 이미지 아이콘/회색 박스류)에 **"기존 이미지 영역"** 라벨을 표시한다("이미지 없음"보다 오류처럼 안 읽히고 이해하기 쉬움 — `ProductDetailPreview.tsx`의 `[확인 필요]` 배지 톤과 통일). alt 텍스트는 AI가 추정한 설명을 그대로 유지한다(시각 요소가 없어도 GEO 구조화 데이터로는 남는 게 이득이라 비용 없이 유지).
  - **구현 완료 (2026-08-31, 최소 범위)**: 구현 전 확인해보니 `ProductDetailPreview.tsx`에는 이미지 렌더링이 아예 없었고(`segmentedImages`도 `lib/ai/route-helpers.ts`의 `parseJsonResponse`가 항상 빈 배열로 고정해 실제로 채워지지 않음) 사용자에게 범위를 확인받음 → **결과 프리뷰에 원본 업로드 이미지(`originalImages`) 갤러리 최소 구현**으로 확정(segmentedImages는 이번 스코프 제외). `components/ui/icons.tsx`에 `ImageIcon` 추가, `ProductDetailPreview.tsx`에 `ImageThumbnail` 컴포넌트(`<img onError>`로 로드 실패 감지 → "기존 이미지 영역" placeholder로 교체, alt는 `{title} 상세 이미지 {n}`)와 갤러리 섹션 추가. 실제 이미지 업로드 후 생성 → 정상 렌더링 확인, `URL.revokeObjectURL()` + `error` 이벤트로 강제 실패시켜 placeholder 전환도 확인(새로고침 후 세션 복원된 `originalImages`의 blob URL은 실제로 죽어있어 이 경로가 실제로 발생하는 케이스임).
- 이외의 추천받기

> **후속 정리 (같은 날 후속 세션)**: 위에서 언급된 퍼블리싱 DOM 붙여넣기 입력란과, 그 결과를 원본 DOM에 실제로 물리적으로 병합해 보여주는 미리보기 뷰어는 이후 세션에서 실제로 구현됐다가, 붙여넣은 원본 DOM에 대응하는 CSS가 전혀 없어 미리보기가 항상 레이아웃이 깨진 채로 렌더링되는 구조적 결함이 확인되어 완전히 제거됐다(입력란, `MultiSourceInputData.publishingDom`/`ExtractedProductData.mergedPublishingHtml` 타입, `lib/geo/dom-merge.ts`, `PublishingDomMergeViewer.tsx`, 관련 API 파라미터 전부 삭제). 신규프로젝트 모드의 AS-IS 진단은 이제 URL 존재 여부만으로 트리거된다.

### 운영용
- 운영용은 **가칭** '최적화하기'로(추천받기) 이미지에 있는 텍스트, 현재 운영사이트 url, 추가정보 데이터를 기반으로 추천 출력물을 받는다.
- 운영용은 **절대 진단하지 않고** 오직 데이터 기반으로 개선 및 최적화에 집중한다.
  - **구현 완료 (2026-08-31)**: 위 신규프로젝트 항목과 같은 작업에서 `mode` 스레딩을 넣으면서 `buildCompositePrompt`가 `mode === 'optimize'`일 땐 URL이 있어도 `geoAudit`를 무조건 null로 강제하도록 코드로 보장(전에는 두 탭이 백엔드에 동일한 프롬프트를 썼어서 이 규칙이 실제로 강제되지 않고 있었음). 라이브 테스트로 확인 완료.
- 결과데이터는 geo-guide.md + 요청데이터 기반으로 예상 인용률, geo 각 원칙에 해당하는 핵심단어 및 문장추출, 추출된 데이터가 화면에 위치(배치)가이드, 기존에 있던 결과 뷰어
- 현재 프로젝트에 있던 직접수정도 결과물에 포함한다.
- 최종 결과물: geo 각 원칙별 핵심 단어 및 문장, 예상 인용률(to-be), 예상 시뮬레이터, 위치(배치) 가이드, 결과뷰어, 직접수정
- 이외의 추천받기

## UI/UX
- 현재 프로젝트에 필요한 기능은 사용한다.(ai선택 이미지 분할 등등)
- 개선하면서 필요없는 코드및 기능들은 삭제한다. (삭제전 보고 후 승인받고 삭제)
- 개선하면서 코드작성시 코드 지침서를 준수하면서 작성 그리고 메모리 최적화도 주의한다.
- 개선하면서 클라이언트 화면 구조설계시 기능의 사용자(UI/UX)를 생각하면서 배치한다.
- 이전 프로젝트에는 글자의 가시성이 떨어지는데 개선에 포함한다.
  - **구현 완료 (2026-08-31)**: 추측 대신 `chrome-devtools` MCP의 Lighthouse 접근성 감사(`color-contrast`)로 실제 위반 항목을 측정 후 수정. 빈 입력 화면 1건("AI 엔진:" 라벨) + 실제 생성 결과 화면 15건(업로드 배지, 글자수 카운터, 업로드 안내문, 재생성 배지, "AI 엔진:" 라벨, GEO 점수/등급 배지, 5개 지표 중 2개(비교분석·Schema.org) 색상, "[GEO 인용 표준]" 서브타이틀, "100% 인라인 스타일" 배지, 배치가이드 "상세페이지 최하단" 배지) 총 16건을 `MultiInputPanel.tsx`/`Header.tsx`/`GeoScoreCard.tsx`/`ProductDetailPreview.tsx`/`CodeExportPanel.tsx`/`AiSearchSimulator.tsx`에서 수정(`text-zinc-400`→`zinc-600`, `text-zinc-500`→`zinc-600`, `emerald-600`/`amber-600`→`700`, 등급 배지 5종 `bg-*-500`→`bg-*-600`; 다크모드 값은 근거 없이 안 건드림). 수정 전/후 Lighthouse 재측정으로 Accessibility 95→100(빈 화면), 96→100(결과 화면) 확인, `color-contrast` 위반 0건. (참고: 등급 배지 중 D만 실측 확인, S/A/B/C는 동일 팔레트 패턴 근거로 함께 수정 — B/C의 `yellow-500`/`orange-500`는 Tailwind 기본 팔레트에서 흰 글자와 대비가 취약한 걸로 잘 알려진 조합이라 실측 없이도 근거가 충분하다고 판단.)
- ai api 토큰비용 절약을 위해 출력한 데이터는 세션스토리지에 저장하고 새로고침했을때 해당 데이터가 있으면 출력한다.(처음으로 버튼이나 브라우저를 껐을때는 세션삭제.)
  - **확정**: 결과 JSON은 `sessionStorage`, 업로드 원본 이미지는 IndexedDB(원본 `File`만, 슬라이스 조각은 재생성). 세션 생존 여부는 `sessionStorage` 세션ID 플래그로 판단하고, 플래그가 없으면 로드 시 IndexedDB 잔여 데이터를 정리. 비동기 복원이라 로딩 스켈레톤 필요. 상세는 상단 "결정사항 요약" 참고.
- 상위 두 탭(신규프로젝트/운영용)은 중첩이 아닌 동일 뎁스로 배치하고, React 19 `<Activity>`로 각 탭의 입력 draft(이미지/URL/직접기입)를 탭 전환 시에도 보존한다. **(확정)**
- 결과 데이터에 직접수정해서 다시 해당 데이터를 가칭 '진단하기', '최적화하기' 할 경우(기존에 있는버튼) 토큰을 위해 **3번으로 제한 (확정)**.
  - **판별/스코프 (확정)**: 카운트는 provider(엔진)별로 개별 관리(멀티엔진 비교 구조상). 별도의 "리셋" 버튼/로직은 두지 않는다 — 입력 소스(이미지 세트/URL/직접기입 텍스트)를 처음부터 다시 넣어서 새로 요청하면 그 자체로 새로운 카운트 사이클이 시작된다(입력 소스 조합의 해시가 바뀌지 않는 한 기존 카운트 유지, 바뀌면 리셋). 하드 블록 대신 "남은 횟수 N회" 배지로 UI에 노출.
  - **구현 완료 (2026-08-31)**: `hooks/useGeoPipeline.ts`(입력 시그니처 계산 + 엔진별 카운트/시그니처 state + `handleGenerate` 방어 체크 + `remainingGenerations` 파생값), `lib/diagnostic/diagnostic-helpers.ts`(`createRegenLimitDiagnostic`), `components/MultiInputPanel.tsx`(배지 UI + 버튼 disabled), `lib/storage/session-store.ts`(`SESSION_PAYLOAD_VERSION` 1→2로 올려 `regenCounts`/`regenSignatures`도 세션 복원 대상에 포함 — 안 그러면 새로고침이 한도 우회 수단이 됨). 브라우저에서 Gemini로 동일 입력 3회 생성 → 4번째 버튼 비활성화 → 입력(메모) 변경 시 3/3로 리셋 → 새로고침 후에도 한도 유지 → 원래 입력으로 되돌리면 한도가 다시 걸리는 것까지 실제 확인. OpenAI/Claude/Ollama는 이 환경에 API 키가 없어 버튼 자체가 비활성이라 클릭 검증은 못 했지만, `sessionStorage`에 저장된 `regenCounts`가 `{gemini:3, openai:0, claude:0, ollama:0}`으로 엔진별 격리가 코드/데이터 상으로 정상 확인됨.

## 시스템프롬프트 작성
- 기존의 시스템프롬프트에 필요한 내용을 베이스로 작성한다.
- 시스템프롬프트 구성할때 반드시 토큰 최적화 생각하면서 작성한다.
- 시스템프롬프트 작성시 생성형 AI 사용자가 해당 내용 및 데이터를 **모른다**는 가정 또는 상태에서 생성형 AI 사용자 질문에 체택될 인용률을 생각한 데이터를 출력해한다라고 명시.
- 그 상태에서 생성형 AI가 제공한 데이터를 기반으로 인용률을 최대로 높이는 결과물을 출력해야한다.
- 기존에 포함된 텍스트가 없는 이미지, 서로 상관된 데이터(이미지랑 추가정보, url)이 맞지 않으면 진단 및 개선하지 않는 환각현상을 막는 내용을 포함한다.
- 무조건적 데이터 출력, 결과(환각) **금지**.
- 질문사항: 스크래핑 데이터를 못가져오거나 해당 사이트가 봇으로 막았을 경우 ai한테 분석하라고 url던지면 자체 분석가능한지 → **확정(정정됨, 상단 "결정사항 요약" 참고)**: 그냥 프롬프트에 URL 텍스트만 던지는 건 여전히 환각이라 금지. 다만 Claude(`web_fetch`)·Gemini(`urlContext`)는 정식 서버 툴을 켜면 실제로 URL을 방문해 분석 가능(단일 API 호출, 왕복 불필요, 무료). OpenAI(`gpt-5.6`)·Ollama는 이런 툴이 없어 미지원. 모든 경우에서 JS 렌더링 페이지·강한 봇 차단은 여전히 실패할 수 있어 "직접 텍스트/HTML 입력" 폴백 안내는 그대로 유지한다.

## ai api 코드작성
- 각 ai api 레퍼런스를 반드시 참고하여 토큰 최적화 및 ai api가 인식률 높은 설정을한다.
