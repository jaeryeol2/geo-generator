'use client';

import { GeneratorModePanel } from '@/components/generator/GeneratorModePanel';
import { ModeTabBar } from '@/components/generator/ModeTabBar';
import { Loader2Icon } from '@/components/ui/icons';
import { useGenerationStatus } from '@/hooks/useGenerationStatus';
import { useProviderStatus } from '@/hooks/useProviderStatus';
import { useSessionRestoreGate } from '@/hooks/useSessionRestoreGate';
import { useVlmConfig } from '@/hooks/useVlmConfig';
import { GeneratorMode } from '@/types/product';
import { Activity, useEffect, useState } from 'react';

export function GeoGeneratorClient() {
  const { config, handleConfigChange } = useVlmConfig();
  const { availableProviders } = useProviderStatus(config, handleConfigChange);
  const { status: sessionGateStatus } = useSessionRestoreGate();
  const { setIsProcessing, setIsAnyModeProcessing } = useGenerationStatus();

  const [activeMode, setActiveMode] = useState<GeneratorMode>('diagnose');
  const [diagnoseProcessing, setDiagnoseProcessing] = useState(false);
  const [optimizeProcessing, setOptimizeProcessing] = useState(false);

  const isProcessing =
    activeMode === 'diagnose' ? diagnoseProcessing : optimizeProcessing;
  // Unlike isProcessing above (active-tab only, drives the engine selector),
  // this covers BOTH mode panels regardless of which tab is visible - admin
  // nav/logout must not be usable while a hidden-tab generation is still
  // in flight either, or its in-progress request/result gets abandoned.
  const isAnyModeProcessing = diagnoseProcessing || optimizeProcessing;

  // Reports this page's live processing state up to `Header` (rendered by
  // the group layout, outside this component) via context. Resets both
  // flags on unmount so a stale "processing" state can never survive a
  // navigation away from this page.
  useEffect(() => {
    setIsProcessing(isProcessing);
  }, [isProcessing, setIsProcessing]);

  useEffect(() => {
    setIsAnyModeProcessing(isAnyModeProcessing);
  }, [isAnyModeProcessing, setIsAnyModeProcessing]);

  useEffect(() => {
    return () => {
      setIsProcessing(false);
      setIsAnyModeProcessing(false);
    };
  }, [setIsProcessing, setIsAnyModeProcessing]);

  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {sessionGateStatus === 'checking' ? (
        <div className="flex items-center justify-center gap-2.5 py-24 text-zinc-400 dark:text-zinc-500">
          <Loader2Icon size={18} className="animate-spin" />
          <span className="text-sm font-semibold">세션 확인 중...</span>
        </div>
      ) : (
        <>
          {/* Top-level Diagnose/Optimize Mode Tab Bar - same depth as the AI engine tab bar */}
          <ModeTabBar activeMode={activeMode} onModeChange={setActiveMode} />

          {/* Each mode keeps its own useGeoPipeline state alive (mounted-but-hidden)
              via Activity, so switching tabs never loses in-progress input/results. */}
          <Activity mode={activeMode === 'diagnose' ? 'visible' : 'hidden'}>
            <GeneratorModePanel
              mode="diagnose"
              config={config}
              onConfigChange={handleConfigChange}
              availableProviders={availableProviders}
              onProcessingChange={setDiagnoseProcessing}
            />
          </Activity>

          <Activity mode={activeMode === 'optimize' ? 'visible' : 'hidden'}>
            <GeneratorModePanel
              mode="optimize"
              config={config}
              onConfigChange={handleConfigChange}
              availableProviders={availableProviders}
              onProcessingChange={setOptimizeProcessing}
            />
          </Activity>
        </>
      )}
    </main>
  );
}
