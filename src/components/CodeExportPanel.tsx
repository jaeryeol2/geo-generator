'use client';

import {
  generateInlineSemanticHtml,
  HtmlGeneratorOptions,
} from '@/lib/geo/generator';
import { formatJsonLdScript } from '@/lib/geo/jsonld';
import { ExtractedProductData } from '@/types/product';
import { useMemo, useState } from 'react';
import { CheckIcon, CodeIcon, CopyIcon, LayersIcon } from './ui/icons';

export type ThemeKey = NonNullable<HtmlGeneratorOptions['theme']>;

interface CodeExportPanelProps {
  data: ExtractedProductData;
  // Lifted to ResultViewerSection so its always-visible "HTML 복사" button
  // copies the same theme the MD picked here.
  selectedTheme: ThemeKey;
  onThemeChange: (theme: ThemeKey) => void;
}

interface ThemeOption {
  id: ThemeKey;
  label: string;
  badge?: string;
  desc: string;
  isDefault?: boolean;
}

const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'modern',
    label: '스마트스토어 · 쿠팡 (표준)',
    badge: '기본 / 100% 인라인',
    desc: '네이버 스마트스토어, 쿠팡, 11번가 등 오픈마켓 에디터 표준 모던 스타일',
    isDefault: true,
  },
  {
    id: 'minimal',
    label: '자사몰 · 카페24 (모노)',
    badge: '100% 인라인',
    desc: '카페24, 고도몰, 독립 브랜드몰에 적합한 깔끔한 흑백 모노톤 인라인 스타일',
  },
  {
    id: 'warm',
    label: '푸드 · 뷰티몰 (웜톤)',
    badge: '100% 인라인',
    desc: '식품, 화장품, 라이프스타일 상품에 어울리는 따뜻한 웜톤 인라인 스타일',
  },
  {
    id: 'pure',
    label: '개발자 커스텀 (노스타일)',
    badge: '순수 시맨틱',
    desc: '인라인 CSS 없는 순수 태그 (자사몰 전용 CSS 클래스로 직접 디자인할 때)',
  },
];

export function CodeExportPanel({
  data,
  selectedTheme,
  onThemeChange,
}: Readonly<CodeExportPanelProps>) {
  const [copied, setCopied] = useState(false);

  // Memoize generated HTML string
  const inlineHtml = useMemo(() => {
    return generateInlineSemanticHtml(data, {
      theme: selectedTheme,
    });
  }, [data, selectedTheme]);

  const jsonLdScript = useMemo(() => {
    return formatJsonLdScript(data.jsonLd);
  }, [data.jsonLd]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inlineHtml);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      alert('클립보드 복사에 실패했습니다.');
    }
  };

  const selectedThemeInfo =
    THEME_OPTIONS.find((t) => t.id === selectedTheme) || THEME_OPTIONS[0];

  return (
    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-apple-lg space-y-5 p-5 sm:p-6">
      {/* 1. Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-zinc-100 dark:border-zinc-800">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-apple-sm bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
              <CodeIcon size={16} />
            </span>
            <h2 className="text-base font-extrabold text-zinc-900 dark:text-zinc-100 tracking-tight">
              백오피스 복사용 HTML 코드
            </h2>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/60 whitespace-nowrap shrink-0">
              CMS 100% 호환
            </span>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            원하는 스타일 테마를 선택하고 복사하여 스마트스토어, 카페24, 쿠팡
            등의 HTML 소스 에디터에 바로 붙여넣으세요.
          </p>
        </div>

        {/* Primary One-Click Copy Button */}
        <button
          type="button"
          onClick={handleCopy}
          className={`flex items-center justify-center gap-2 px-5 py-3 rounded-apple-sm text-sm font-extrabold text-white transition-all cursor-pointer shrink-0 whitespace-nowrap ${
            copied
              ? 'bg-emerald-600 hover:bg-emerald-700'
              : 'bg-blue-600 hover:bg-blue-700 active:scale-98'
          }`}
        >
          {copied ? (
            <>
              <CheckIcon size={18} className="text-white" />
              <span>클립보드 복사 완료!</span>
            </>
          ) : (
            <>
              <CopyIcon size={18} />
              <span>원클릭 코드 전체 복사</span>
            </>
          )}
        </button>
      </div>

      {/* 2. Style Theme Preset Selector Cards */}
      <div className="space-y-2.5 bg-zinc-50 dark:bg-zinc-800/40 p-4 rounded-apple-sm border border-zinc-200/80 dark:border-zinc-800">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <LayersIcon size={14} className="text-zinc-500" />
            <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
              백오피스 에디터별 최적화 테마:
            </span>
          </div>
          <span className="text-xs text-zinc-400">
            * 자사몰 전용 CSS가 있으시면 <strong>[개발자 커스텀]</strong>을
            권장합니다.
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
          {THEME_OPTIONS.map((theme) => {
            const isSelected = selectedTheme === theme.id;
            return (
              <button
                type="button"
                key={theme.id}
                onClick={() => onThemeChange(theme.id)}
                className={`p-3 rounded-apple-sm text-left transition-all border flex flex-col justify-between gap-1.5 cursor-pointer relative ${
                  isSelected
                    ? 'bg-white dark:bg-zinc-900 border-blue-500 ring-2 ring-blue-500/20'
                    : 'bg-white/60 dark:bg-zinc-900/60 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`text-xs font-bold ${isSelected ? 'text-blue-600 dark:text-blue-400' : 'text-zinc-800 dark:text-zinc-200'}`}
                  >
                    {theme.label}
                  </span>
                  {theme.badge && (
                    <span
                      className={`text-[11px] font-semibold px-1.5 py-0.5 rounded whitespace-nowrap shrink-0 ${
                        theme.isDefault
                          ? 'bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-300'
                          : 'bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400'
                      }`}
                    >
                      {theme.badge}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-tight">
                  {theme.desc}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Code Textarea & Terminal Bar */}
      <div className="rounded-apple-sm overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-900">
        <div className="flex items-center justify-between px-4 py-2.5 bg-zinc-950 border-b border-zinc-800 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-red-500/80 inline-block" />
            <span className="w-3 h-3 rounded-full bg-yellow-500/80 inline-block" />
            <span className="w-3 h-3 rounded-full bg-green-500/80 inline-block" />
            <span className="font-mono font-bold text-zinc-300 ml-2 text-xs">
              export-product-detail.html ({selectedThemeInfo.label})
            </span>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px] text-zinc-400">
            <span>{inlineHtml.length.toLocaleString()} 글자</span>
            <span>&bull;</span>
            <span>UTF-8 ReadOnly</span>
          </div>
        </div>

        <div className="relative">
          <textarea
            readOnly
            value={inlineHtml}
            className="w-full h-[600px] text-xs font-mono bg-zinc-900 text-zinc-200 p-4 focus:outline-hidden leading-relaxed resize-none overflow-y-auto geo-custom-scroll selection:bg-blue-600 selection:text-white"
          />
        </div>
      </div>

      {/* 3-1. JSON-LD reference - for the dev team, so collapsed by default */}
      <details className="group rounded-apple-sm border border-zinc-200 dark:border-zinc-800">
        <summary className="px-4 py-2.5 text-xs font-bold text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
          개발팀 전달용: JSON-LD 구조 예시 (복사용 아님)
        </summary>
        <div className="space-y-5 p-3">
      {/* 3-1. Schema.org JSON-LD Reference Structure (Read-Only, Not For Static Copy) */}
      <div className="rounded-apple-sm overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-900">
        <div className="flex items-center justify-between px-4 py-2.5 bg-zinc-950 border-b border-zinc-800 text-xs gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-3 h-3 rounded-full bg-red-500/80 inline-block shrink-0" />
            <span className="w-3 h-3 rounded-full bg-yellow-500/80 inline-block shrink-0" />
            <span className="w-3 h-3 rounded-full bg-green-500/80 inline-block shrink-0" />
            <span className="font-mono font-bold text-zinc-300 ml-2 text-xs truncate">
              schema.jsonld.example (참고용 구조 예시)
            </span>
          </div>
          <span className="font-mono text-[11px] text-zinc-400 shrink-0 whitespace-nowrap">
            참고용 · ReadOnly
          </span>
        </div>

        <div className="relative">
          <textarea
            readOnly
            value={jsonLdScript}
            className="w-full h-[420px] text-xs font-mono bg-zinc-900 text-zinc-200 p-4 focus:outline-hidden leading-relaxed resize-none overflow-y-auto geo-custom-scroll selection:bg-blue-600 selection:text-white"
          />
        </div>
      </div>

      {/* 3-2. JSON-LD Usage Notice */}
      <div className="p-3.5 bg-blue-50/70 dark:bg-blue-950/30 rounded-apple-lg border border-blue-200 dark:border-blue-900/50 text-xs flex items-start gap-2.5">
        <span className="text-base leading-none">📎</span>
        <div className="space-y-0.5 text-zinc-700 dark:text-zinc-300 text-xs leading-relaxed">
          <strong className="text-blue-950 dark:text-blue-200 font-bold block">
            위 JSON-LD는 복사용이 아닌 구조 참고용입니다
          </strong>
          <p>
            실제 자사몰(카페24, 고도몰 등) 개발 시 JSON-LD는 페이지 렌더링
            시점의 상품 DB 값으로 <strong>서버에서 동적으로 생성</strong>해야
            합니다. 특히{' '}
            <code>price</code>, <code>availability</code>,{' '}
            <code>aggregateRating</code>처럼 계속 바뀌는 값을 지금처럼
            정적으로 그대로 삽입하면, 가격 변경이나 품절 이후에도 옛 값이 그대로
            남아 오히려 검색엔진에 잘못된 정보로 신고될 수 있습니다. 개발팀에는
            위 필드 구조와 계층만 전달하고, 값 자체는 반드시 실제 데이터와
            연동해 렌더링하도록 안내하세요.
          </p>
        </div>
      </div>

        </div>
      </details>

      {/* 4. Backoffice Usage Guide Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
        <div className="p-3 bg-zinc-50 dark:bg-zinc-800/40 rounded-apple-sm border border-zinc-200 dark:border-zinc-800 text-xs space-y-1">
          <strong className="text-zinc-900 dark:text-zinc-100 flex items-center gap-1">
            🟢 네이버 스마트스토어
          </strong>
          <p className="text-zinc-600 dark:text-zinc-400">
            SmartEditor ONE에서 <strong>[HTML] 모드</strong> 클릭 후
            붙여넣으세요.
          </p>
        </div>

        <div className="p-3 bg-zinc-50 dark:bg-zinc-800/40 rounded-apple-sm border border-zinc-200 dark:border-zinc-800 text-xs space-y-1">
          <strong className="text-zinc-900 dark:text-zinc-100 flex items-center gap-1">
            🔵 카페24 / 고도몰
          </strong>
          <p className="text-zinc-600 dark:text-zinc-400">
            상품 상세 설명 편집기에서 <strong>[소스(Source)]</strong> 버튼 클릭
            후 삽입하세요.
          </p>
        </div>

        <div className="p-3 bg-zinc-50 dark:bg-zinc-800/40 rounded-apple-sm border border-zinc-200 dark:border-zinc-800 text-xs space-y-1">
          <strong className="text-zinc-900 dark:text-zinc-100 flex items-center gap-1">
            🟠 쿠팡 WING
          </strong>
          <p className="text-zinc-600 dark:text-zinc-400">
            상세페이지 등록 에디터에서 <strong>HTML 작성</strong> 모드로
            등록하세요.
          </p>
        </div>
      </div>

      {/* 5. GEO Aria-Label Guide Notice */}
      <div className="p-3.5 bg-indigo-50/70 dark:bg-indigo-950/30 rounded-apple-lg border border-indigo-200 dark:border-indigo-900/50 text-xs flex items-start gap-2.5">
        <span className="text-base leading-none">💡</span>
        <div className="space-y-0.5 text-zinc-700 dark:text-zinc-300 text-xs leading-relaxed">
          <strong className="text-indigo-950 dark:text-indigo-200 font-bold block">
            섹션 이름(aria-label)은 가능하면 그대로 두세요
          </strong>
          <p>
            생성된 HTML의{' '}
            <code>&lt;section aria-label=&quot;...&quot;&gt;</code> 속성은 각
            섹션이 무슨 내용인지 알려주는 접근성 이름입니다. 스크린리더와 기계가
            섹션을 구분하는 데 도움이 되지만, AI 검색 인용을 보장하는 값은
            아닙니다.
          </p>
        </div>
      </div>
    </div>
  );
}
