'use client';

import { CodeExportPanel, type ThemeKey } from '@/components/CodeExportPanel';
import { DataEditor } from '@/components/DataEditor';
import { ExternalContentPanel } from '@/components/ExternalContentPanel';
import { ProductDetailPreview } from '@/components/ProductDetailPreview';
import {
  CheckIcon,
  CodeIcon,
  CopyIcon,
  EditIcon,
  MegaphoneIcon,
  RefreshCwIcon,
} from '@/components/ui/icons';
import { AI_ENGINES } from '@/lib/diagnostic/diagnostic-helpers';
import { getChannelNotice } from '@/lib/geo/channel-notice';
import { generateInlineSemanticHtml } from '@/lib/geo/generator';
import {
  ExtractedProductData,
  VLMProviderConfig,
  VLMProviderId,
} from '@/types/product';
import { Activity, useState } from 'react';

export type ResultViewTab = 'preview' | 'export' | 'editor' | 'external';

interface ResultViewerSectionProps {
  config: VLMProviderConfig;
  resultsByEngine: Record<VLMProviderId, ExtractedProductData | null>;
  activeViewTab: ResultViewTab;
  onActiveViewTabChange: (tab: ResultViewTab) => void;
  onUpdateActiveData: (updated: ExtractedProductData) => void;
  onReset: () => void;
  isProcessing: boolean;
  sourceUrl: string;
}

export function ResultViewerSection({
  config,
  resultsByEngine,
  activeViewTab,
  onActiveViewTabChange,
  onUpdateActiveData,
  onReset,
  isProcessing,
  sourceUrl,
}: Readonly<ResultViewerSectionProps>) {
  const [selectedTheme, setSelectedTheme] = useState<ThemeKey>('modern');
  const [copied, setCopied] = useState(false);

  const currentData = resultsByEngine[config.providerId];
  if (!currentData) return null;

  const isConsistent = currentData.isInputConsistent !== false;
  const channelNotice = getChannelNotice(sourceUrl);

  // The MD's daily deliverable, reachable from every tab without opening
  // the code view first.
  const handleCopyHtml = async () => {
    try {
      await navigator.clipboard.writeText(
        generateInlineSemanticHtml(currentData, { theme: selectedTheme }),
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      alert('클립보드 복사에 실패했습니다.');
    }
  };

  return (
    <div className="relative space-y-4 pt-4 border-t border-zinc-200 dark:border-zinc-800 transition-all duration-300">
      {/* Dimmed Loading Overlay on Re-generation for Bottom Panel */}
      {isProcessing && (
        <div className="absolute inset-0 z-30 bg-white/70 dark:bg-zinc-950/75 backdrop-blur-[2px] rounded-apple-lg flex flex-col items-center justify-center space-y-2 p-8 text-center animate-in fade-in duration-200">
          <div className="w-8 h-8 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
          <p className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
            구조화 상세페이지 다시 생성 중...
          </p>
        </div>
      )}

      {/* View Switcher Tabs */}
      <div className="bg-white dark:bg-zinc-900 p-2 rounded-apple-lg border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onActiveViewTabChange('preview')}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-apple-sm text-xs font-bold transition-all cursor-pointer ${
              activeViewTab === 'preview'
                ? 'bg-blue-600 text-white'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            <span>미리보기</span>
          </button>

          {isConsistent && (
            <>
              <button
                type="button"
                onClick={() => onActiveViewTabChange('export')}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-apple-sm text-xs font-bold transition-all cursor-pointer ${
                  activeViewTab === 'export'
                    ? 'bg-blue-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <CodeIcon size={14} />
                <span>HTML 코드</span>
              </button>

              <button
                type="button"
                onClick={() => onActiveViewTabChange('editor')}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-apple-sm text-xs font-bold transition-all cursor-pointer ${
                  activeViewTab === 'editor'
                    ? 'bg-blue-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <EditIcon size={14} />
                <span>내용 수정</span>
              </button>

              <button
                type="button"
                onClick={() => onActiveViewTabChange('external')}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-apple-sm text-xs font-bold transition-all cursor-pointer ${
                  activeViewTab === 'external'
                    ? 'bg-blue-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <MegaphoneIcon size={14} />
                <span>외부 채널용 문구</span>
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onReset}
            disabled={isProcessing}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-apple-sm text-xs font-bold text-red-700 dark:text-red-400 hover:text-red-800 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            <RefreshCwIcon size={13} />
            <span>처음부터 다시 시작</span>
          </button>
        </div>
      </div>

      {channelNotice && (
        <p className="px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-apple-sm leading-relaxed">
          📢 {channelNotice}
        </p>
      )}

      {/* Tab Views with React 19 Activity Preservation */}
      <div className="min-h-[500px]">
        {AI_ENGINES.map((engine) => {
          const engineData = resultsByEngine[engine.id];
          if (!engineData) return null;
          const isCurrent = config.providerId === engine.id;
          const isEngineConsistent = engineData.isInputConsistent !== false;

          return (
            <Activity
              key={`activity-tab-engine-${engine.id}`}
              mode={isCurrent ? 'visible' : 'hidden'}
            >
              <div className={isCurrent ? 'block' : 'hidden'}>
                <Activity
                  mode={activeViewTab === 'preview' ? 'visible' : 'hidden'}
                >
                  <div
                    className={activeViewTab === 'preview' ? 'block' : 'hidden'}
                  >
                    <ProductDetailPreview data={engineData} />
                  </div>
                </Activity>

                {isEngineConsistent && (
                  <>
                    <Activity
                      mode={activeViewTab === 'export' ? 'visible' : 'hidden'}
                    >
                      <div
                        className={
                          activeViewTab === 'export' ? 'block' : 'hidden'
                        }
                      >
                        <CodeExportPanel
                          data={engineData}
                          selectedTheme={selectedTheme}
                          onThemeChange={setSelectedTheme}
                        />
                      </div>
                    </Activity>

                    <Activity
                      mode={activeViewTab === 'editor' ? 'visible' : 'hidden'}
                    >
                      <div
                        className={
                          activeViewTab === 'editor' ? 'block' : 'hidden'
                        }
                      >
                        <DataEditor
                          data={engineData}
                          onChange={onUpdateActiveData}
                          provider={engine.id}
                        />
                      </div>
                    </Activity>

                    <Activity
                      mode={activeViewTab === 'external' ? 'visible' : 'hidden'}
                    >
                      <div
                        className={
                          activeViewTab === 'external' ? 'block' : 'hidden'
                        }
                      >
                        <ExternalContentPanel data={engineData} />
                      </div>
                    </Activity>
                  </>
                )}
              </div>
            </Activity>
          );
        })}
      </div>

      {isConsistent && (
        <div className="sticky bottom-4 z-20 flex justify-end pointer-events-none">
          <button
            type="button"
            onClick={handleCopyHtml}
            disabled={isProcessing}
            className={`pointer-events-auto flex items-center gap-2 px-5 py-3 rounded-pill text-sm font-extrabold text-white shadow-lg transition-colors cursor-pointer disabled:opacity-50 ${
              copied
                ? 'bg-emerald-700 hover:bg-emerald-800'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {copied ? <CheckIcon size={18} /> : <CopyIcon size={18} />}
            <span>{copied ? '복사 완료' : '상세페이지 HTML 복사'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
