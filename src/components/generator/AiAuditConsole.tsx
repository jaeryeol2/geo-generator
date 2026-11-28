'use client';

import { AiSearchSimulator } from '@/components/AiSearchSimulator';
import { GeoScoreCard } from '@/components/GeoScoreCard';
import { SparklesIcon } from '@/components/ui/icons';
import { ExtractedProductData, VLMProviderId } from '@/types/product';

interface AiAuditConsoleProps {
  activeData: ExtractedProductData | null;
  providerId: VLMProviderId;
  isProcessing: boolean;
  processingStageText: string;
}

export function AiAuditConsole({
  activeData,
  providerId,
  isProcessing,
  processingStageText,
}: Readonly<AiAuditConsoleProps>) {
  if (!activeData) return null;

  return (
    // Reference material, not the MD's deliverable - collapsed below the
    // preview/HTML section (docs/improve/blocked-output-ux-debate.md, 주제 3).
    <details className="relative bg-white dark:bg-zinc-900 rounded-apple-lg border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 transition-all duration-300 overflow-hidden">
      {/* Dimmed Loading Overlay on Re-generation */}
      {isProcessing && (
        <div className="absolute inset-0 z-30 bg-white/70 dark:bg-zinc-950/75 backdrop-blur-[2px] flex flex-col items-center justify-center space-y-3 p-6 text-center animate-in fade-in duration-200">
          <div className="w-10 h-10 rounded-apple-lg bg-blue-600/10 dark:bg-blue-400/20 text-blue-600 dark:text-blue-400 flex items-center justify-center animate-spin">
            <SparklesIcon size={20} />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              새로운 데이터로 GEO 분석 중...
            </p>
            <p className="text-xs text-blue-600 dark:text-blue-400 font-medium">
              {processingStageText || '실시간 시맨틱 구조화 진행 중'}
            </p>
          </div>
        </div>
      )}

      {/* Frame Header */}
      <summary className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer select-none">
        <div>
          <h2 className="text-base font-extrabold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
            <span className="text-purple-600 dark:text-purple-400">▸</span>
            <span>점수 · 진단 · AI 답변 가상 예시</span>
          </h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
            구조화 점수와 기존 페이지 진단(참고용)을 펼쳐서 확인합니다.
          </p>
        </div>

        <span className="text-xs font-bold text-blue-700 dark:text-blue-400 px-3 py-1 bg-blue-50 dark:bg-blue-950/40 rounded-apple-sm border border-blue-100 dark:border-blue-900/60 whitespace-nowrap shrink-0 uppercase tracking-wider">
          {providerId}
        </span>
      </summary>

      <div className="mt-4 pt-4 border-t border-zinc-100 dark:border-zinc-800">
        <div className="space-y-5">
          {activeData.isInputConsistent === false ? (
            <div className="bg-red-50/60 dark:bg-red-950/30 rounded-apple-lg border border-red-200 dark:border-red-900/60 p-6 flex flex-col items-center justify-center text-center space-y-3 h-full min-h-[350px]">
              <div className="w-12 h-12 rounded-apple-lg bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center text-xl font-bold">
                ⚠️
              </div>
              <div className="space-y-1 max-w-md">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  입력 소스 불일치로 점수 산출 불가
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  입력된 다중 소스(이미지, URL, 메모)가 서로 상이한 상품을
                  가리키고 있습니다. AI 환각 및 잘못된 GEO 점수 왜곡을 방지하기
                  위해 점수 산출 및 검색 시뮬레이션이 비활성화되었습니다.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              <GeoScoreCard
                score={activeData.geoScore}
                geoAudit={activeData.geoAudit}
              />
              <AiSearchSimulator data={activeData} />
            </div>
          )}
        </div>
      </div>
    </details>
  );
}
