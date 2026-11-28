# 데이터시트 테마: 이미지별 AI/캔버스 추출 → 사이트 고정 테마 하나로 통일

## 배경
헤더 UX 개선(생성 중 관리자/로그아웃 비활성화) 작업 도중 논의 확장. 기존에는 상품마다 데이터시트(구조화 뷰어 + 백오피스 export HTML)의 색상 테마가 업로드된 이미지의 톤앤매너를 반영해 매번 달라졌다. 사용자 피드백:
- 상품 이미지와 어울리는 톤앤매너는 실사용에서 딱히 필요 없다고 판단.
- 실제로 써보니 이미지와 전혀 안 어울리는 색상이 나오는 경우가 있어 품질이 들쭉날쭉했다.
- 이 기능이 `SYSTEM_PROMPT`의 응답 스키마 일부라 AI가 매 응답마다 색상 8개 필드를 직접 생성해야 했음 - 제거하면 토큰(특히 출력 토큰) 절약도 됨.

## 결정: 사이트 고정 테마(`SITE_THEME_PALETTE`) 하나로 통일, 이미지별 추출 전면 제거
`ExtractedProductData.themeConfig`(및 `ProductThemeConfig` 타입) 필드 자체를 삭제하고, 모든 생성 결과(라이브 미리보기 + 백오피스 export)가 `lib/geo/generator.ts`의 고정 상수 `SITE_THEME_PALETTE`를 쓰도록 통일했다. 값은 이 프로젝트의 기존 디자인 시스템 문서(`.claude/skills/design-system/SKILL.md`, Apple-inspired, Action Blue 계열)의 토큰을 그대로 매핑:

| 필드 | 값 | 출처 |
|---|---|---|
| primary | `#0066cc` | `colors.primary` (Action Blue) |
| accent | `#0071e3` | `colors.primary-focus` |
| bg | `#f5f5f7` | `colors.canvas-parchment` |
| cardBg | `#ffffff` | `colors.canvas` |
| border | `#e0e0e0` | `colors.hairline` |
| text | `#1d1d1f` | `colors.ink` |
| muted | `#7a7a7a` | `colors.ink-muted-48` |

`generateInlineSemanticHtml`의 `theme: 'minimal' | 'warm'` 프리셋(둘 다 원래 고정값)은 그대로 유지 - 사용자가 명시적으로 고르는 백오피스 export 옵션이라 이번 결정과 무관.

## 제거된 것 (전체 목록)
- `src/lib/image/palette.ts` (canvas 픽셀 샘플링으로 이미지에서 실제 색상 추출) - 파일 삭제.
- `src/lib/image/palette.test.ts` - 파일 삭제.
- `src/lib/image/slicer.ts`의 `extractPaletteFromImage` 호출 및 각 세그먼트에 붙이던 `themeConfig`.
- `SYSTEM_PROMPT`(`lib/ai/route-helpers.ts`)의 JSON 스키마 예시에서 8필드 `"themeConfig"` 블록.
- `normalizeThemeConfig`/`toHexColor`/`isValidMood`/`THEME_MOODS`/`HEX_COLOR_REGEX` (전부 정규화 로직, 이제 죽은 코드).
- `SegmentPayload.themeConfig`, `ParsedExtractRequestBody.clientTheme` 필드.
- 4개 `app/api/extract/*/route.ts`의 `if (!parsedResult.themeConfig && parsed.clientTheme) {...}` 폴백 블록.
- `lib/ai/providers.ts`의 클라이언트단 폴백(`realTheme`/`result.themeConfig` 병합 로직).
- `lib/geo/generator.ts`의 `getThemePalette` - `config?: ProductThemeConfig` 파라미터와 AI 오버라이드 분기 삭제, 'modern' 케이스는 이제 `SITE_THEME_PALETTE` 고정 반환.
- `components/ProductDetailPreview.tsx`의 `data.themeConfig` 참조 및 "OOO 톤앤매너" 배지 UI.
- `types/product.d.ts`의 `ProductThemeConfig` 인터페이스, `SegmentedImage.themeConfig`, `ExtractedProductData.themeConfig` 필드.

## 발견한 버그 (제거 대상이라 별도 수정 없이 그대로 삭제됨)
`providers.ts`가 클라이언트→서버 요청 바디에 `clientTheme` 필드를 애초에 안 보내고 있었다(`segments`만 전송) - 그런데 서버 4개 route.ts는 전부 `parsed.clientTheme`으로 폴백을 걸어놨었음. 즉 이 서버측 폴백은 항상 `undefined`라 한 번도 실행된 적 없는 죽은 코드였다. 실제로 동작하던 폴백은 `providers.ts`가 응답을 받은 뒤 클라이언트에서 `segments[0].themeConfig`를 직접 병합하는 별도 경로였다. 이번 제거로 둘 다 사라졌으니 문제 없음.

## 검증
- 관련 테스트(`palette.test.ts` 1개, `route-helpers.test.ts`의 themeConfig 정규화 테스트 1개) 삭제 - 대상 기능 자체가 없어졌으므로.
- 남은 108개 테스트 전부 무변경으로 통과, `tsc --noEmit`/`eslint .` 전체 클린.
- `product-schema.md`(`.claude`/`.agents` 양쪽) 동기화, `vlm-extraction` 스킬 문서(양쪽)에서 "Visual Tone & Manner Harmonization" 스텝 제거.

## 스코프 밖 (건드리지 않음)
- `AGENTS.md`의 Core Principle 2번 "Visual Continuity"(업로드 원본 이미지를 갤러리로 통합)는 색상 테마와 무관한 별개 기능(`originalImages`/`segmentedImages` 갤러리)이라 그대로 유지.
- `generateInlineSemanticHtml`의 `minimal`/`warm` 고정 프리셋 테마 옵션 자체는 유지.
