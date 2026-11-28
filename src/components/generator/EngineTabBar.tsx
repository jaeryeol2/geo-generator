'use client';

import { AiProviderIcon, SparklesIcon } from '@/components/ui/icons';
import {
  AI_ENGINES,
  getEngineTabStyle,
} from '@/lib/diagnostic/diagnostic-helpers';
import {
  ExtractedProductData,
  VLMProviderConfig,
  VLMProviderId,
} from '@/types/product';

interface EngineTabBarProps {
  config: VLMProviderConfig;
  onConfigChange: (newConfig: VLMProviderConfig) => void;
  resultsByEngine: Record<VLMProviderId, ExtractedProductData | null>;
  availableProviders: Record<VLMProviderId, boolean>;
}

export function EngineTabBar({
  config,
  onConfigChange,
  resultsByEngine,
  availableProviders,
}: Readonly<EngineTabBarProps>) {
  const hasAnyEngineResult = Object.values(resultsByEngine).some(Boolean);

  if (!hasAnyEngineResult) return null;

  return (
    <div className="bg-white dark:bg-zinc-900 p-2 rounded-apple-lg border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
        <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400 px-3 shrink-0 flex items-center gap-1.5 whitespace-nowrap">
          <SparklesIcon
            size={14}
            className="text-blue-600 dark:text-blue-400"
          />
          <span>AI 엔진별 결과 대조:</span>
        </span>
        {AI_ENGINES.map((engine) => {
          const hasData = Boolean(resultsByEngine[engine.id]);
          const isActive = config.providerId === engine.id;
          const isAvailable = availableProviders[engine.id] !== false;

          return (
            <div key={`engine-tab-${engine.id}`} className="relative group/tab">
              <button
                type="button"
                disabled={!isAvailable}
                onClick={() =>
                  isAvailable &&
                  onConfigChange({ ...config, providerId: engine.id })
                }
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-pill text-xs font-bold transition-all active:scale-95 shrink-0 whitespace-nowrap ${getEngineTabStyle(
                  isAvailable,
                  isActive,
                )}`}
              >
                <AiProviderIcon
                  providerId={engine.id}
                  size={15}
                  className="shrink-0"
                />
                <span>{engine.name}</span>
                {hasData ? (
                  <span
                    className={`w-2 h-2 rounded-full ${isActive ? 'bg-white' : 'bg-emerald-500'}`}
                    title="결과 생성 완료"
                  />
                ) : (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-zinc-300 dark:bg-zinc-600"
                    title="결과 없음"
                  />
                )}
              </button>

              {!isAvailable && (
                <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 hidden group-hover/tab:block z-50 px-2.5 py-1 bg-zinc-900 text-white text-xs font-semibold rounded-apple-sm whitespace-nowrap pointer-events-none border border-zinc-700">
                  미설정
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
