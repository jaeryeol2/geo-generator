'use client';

import { AiAuditConsole } from '@/components/generator/AiAuditConsole';
import { DiagnosticModal } from '@/components/generator/DiagnosticModal';
import { EngineTabBar } from '@/components/generator/EngineTabBar';
import { ResultViewerSection } from '@/components/generator/ResultViewerSection';
import { MultiInputPanel } from '@/components/MultiInputPanel';
import { Loader2Icon } from '@/components/ui/icons';
import { useGeoPipeline } from '@/hooks/useGeoPipeline';
import {
  GeneratorMode,
  VLMProviderConfig,
  VLMProviderId,
} from '@/types/product';
import { useEffect } from 'react';

interface GeneratorModePanelProps {
  mode: GeneratorMode;
  config: VLMProviderConfig;
  onConfigChange: (config: VLMProviderConfig) => void;
  availableProviders: Record<VLMProviderId, boolean>;
  onProcessingChange?: (isProcessing: boolean) => void;
}

/**
 * Renders one top-level generator mode's (신규프로젝트/운영용) full input+result
 * stack. Kept mounted-but-hidden via <Activity> at the call site so its own
 * useGeoPipeline state (uploaded images, URL, manual notes, results) survives
 * switching to the other mode tab and back.
 */
export function GeneratorModePanel({
  mode,
  config,
  onConfigChange,
  availableProviders,
  onProcessingChange,
}: Readonly<GeneratorModePanelProps>) {
  const {
    uploadedImages,
    setUploadedImages,
    targetUrl,
    handleTargetUrlChange,
    scrapedUrlContent,
    setScrapedUrlContent,
    urlScrapeError,
    setUrlScrapeError,
    manualProductInfo,
    setManualProductInfo,
    publishingDom,
    setPublishingDom,
    isProcessing,
    processingStageText,
    activeViewTab,
    setActiveViewTab,
    diagnosticError,
    setDiagnosticError,
    resultsByEngine,
    handleGenerate,
    handleUpdateActiveData,
    handleResetSession,
    isRestoring,
    remainingGenerations,
  } = useGeoPipeline(config, mode);

  useEffect(() => {
    onProcessingChange?.(isProcessing);
  }, [isProcessing, onProcessingChange]);

  // A draft without a result is discarded on refresh by design
  // (tech-stack.md), so warn before the tab closes instead of losing it
  // silently. Also covers an in-flight generation.
  const hasResult = Object.values(resultsByEngine).some(Boolean);
  const hasDraft =
    uploadedImages.length > 0 ||
    targetUrl.trim() !== '' ||
    manualProductInfo.trim() !== '' ||
    publishingDom.trim() !== '';
  const shouldWarnOnLeave = isProcessing || (hasDraft && !hasResult);
  useEffect(() => {
    if (!shouldWarnOnLeave) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [shouldWarnOnLeave]);

  const activeResult = resultsByEngine[config.providerId];

  if (isRestoring) {
    return (
      <div className="flex items-center justify-center gap-2.5 py-20 text-zinc-400 dark:text-zinc-500">
        <Loader2Icon size={18} className="animate-spin" />
        <span className="text-sm font-semibold">이전 세션 복원 중...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Multi-AI Model Cross-Comparison Tab Bar */}
      <EngineTabBar
        config={config}
        onConfigChange={onConfigChange}
        resultsByEngine={resultsByEngine}
        availableProviders={availableProviders}
      />

      {/* Input, then the MD's deliverable (preview + HTML), then the
          collapsed score/diagnosis reference. */}
      <MultiInputPanel
        className="h-full flex flex-col justify-between"
        mode={mode}
        uploadedImages={uploadedImages}
        onUploadedImagesChange={setUploadedImages}
        targetUrl={targetUrl}
        onTargetUrlChange={handleTargetUrlChange}
        scrapedUrlContent={scrapedUrlContent}
        onScrapedUrlContentChange={setScrapedUrlContent}
        urlScrapeError={urlScrapeError}
        onUrlScrapeErrorChange={setUrlScrapeError}
        onScrapeErrorTrigger={(errInfo) => {
          const defaultSolution =
            '상세 이미지를 캡처해 1번에 올려주세요. 핵심 스펙만 3번 메모에 적어도 됩니다.';
          setDiagnosticError({
            type: 'url_scrape',
            title: 'URL 자동 수집 실패 안내',
            subtitle:
              '쇼핑몰 보안 정책으로 인한 본문 수집 실패',
            message: errInfo.message,
            solution: errInfo.solution || defaultSolution,
            technicalDetail: errInfo.technicalDetail,
          });
        }}
        manualProductInfo={manualProductInfo}
        onManualProductInfoChange={setManualProductInfo}
        publishingDom={publishingDom}
        onPublishingDomChange={setPublishingDom}
        onGenerate={handleGenerate}
        isProcessing={isProcessing}
        processingStageText={processingStageText}
        config={config}
        onConfigChange={onConfigChange}
        availableProviders={availableProviders}
        remainingGenerations={remainingGenerations}
      />

      <ResultViewerSection
        config={config}
        resultsByEngine={resultsByEngine}
        activeViewTab={activeViewTab}
        onActiveViewTabChange={setActiveViewTab}
        onUpdateActiveData={handleUpdateActiveData}
        onReset={handleResetSession}
        isProcessing={isProcessing}
        sourceUrl={targetUrl}
      />

      <AiAuditConsole
        activeData={activeResult}
        providerId={config.providerId}
        isProcessing={isProcessing}
        processingStageText={processingStageText}
      />

      {/* Comprehensive Categorized Diagnostic Error Modal */}
      <DiagnosticModal
        diagnosticError={diagnosticError}
        onClose={() => setDiagnosticError(null)}
      />
    </div>
  );
}
