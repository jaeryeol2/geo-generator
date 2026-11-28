'use client';

import type { ResultViewTab } from '@/components/generator/ResultViewerSection';
import { getVLMProvider } from '@/lib/ai/providers';
import {
  createImageProcessDiagnostic,
  createRegenLimitDiagnostic,
  createScrapeFailureDiagnostic,
  createValidationError,
  createVlmApiDiagnostic,
  validateManualInput,
} from '@/lib/diagnostic/diagnostic-helpers';
import { DiagnosticModalData } from '@/types/diagnostic';
import {
  getImageLimitWarning,
  prepareSegments,
  resolveScrapedContent,
} from '@/lib/generator/pipeline-helpers';
import {
  getDomainBlockSchema,
  getUrlDomain,
  mergeDomainBlockSchema,
} from '@/lib/storage/domain-block-schema-store';
import {
  deleteImageBlob,
  getImageBlob,
  putImageBlob,
  readModeSession,
  writeModeSession,
} from '@/lib/storage/session-store';
import {
  ExtractedProductData,
  GeneratorMode,
  GeoBlockSchemaEntry,
  MultiSourceInputData,
  UploadedImageItem,
  VLMProviderConfig,
  VLMProviderId,
} from '@/types/product';
import { useCallback, useEffect, useRef, useState } from 'react';

const EMPTY_RESULTS: Record<VLMProviderId, ExtractedProductData | null> = {
  gemini: null,
  openai: null,
  claude: null,
  ollama: null,
};

// A result's `originalImages` are the same blob: URLs created while slicing
// the uploaded images (see lib/image/slicer.ts) - the server route only
// echoes them back. Once a result is replaced (regeneration) or the session
// is reset, those URLs are no longer referenced by anything, so they must be
// revoked here or they leak for the rest of the tab's lifetime.
const revokeResultImageUrls = (result: ExtractedProductData | null): void => {
  for (const url of result?.originalImages || []) {
    if (url.startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }
  }
};

const EMPTY_REGEN_COUNTS: Record<VLMProviderId, number> = {
  gemini: 0,
  openai: 0,
  claude: 0,
  ollama: 0,
};

const EMPTY_REGEN_SIGNATURES: Record<VLMProviderId, string> = {
  gemini: '',
  openai: '',
  claude: '',
  ollama: '',
};

const SESSION_PERSIST_DEBOUNCE_MS = 400;

// Total generate-button presses allowed per engine for one unchanged input
// combination (images + URL + manual notes) - a token-cost guard. Includes
// the very first generation, not just re-generations after an edit. Changing
// any input source produces a different signature, which restarts the count.
const MAX_REGENERATIONS_PER_INPUT = 3;

const getInputSignature = (
  images: UploadedImageItem[],
  targetUrl: string,
  manualProductInfo: string,
  publishingDom: string,
): string => {
  const imageIds = images
    .map((img) => img.id)
    .slice()
    .sort((a, b) => a.localeCompare(b))
    .join(',');
  return `${imageIds}::${targetUrl.trim()}::${manualProductInfo.trim()}::${publishingDom.trim()}`;
};

// Engines whose API exposes a real server-side "fetch this URL" tool
// (Claude's web_fetch, Gemini's urlContext) - see lib/ai/route-helpers.ts.
// OpenAI/Ollama have no equivalent, so a scrape failure there still has to
// abort the request rather than let the model guess at the page's content.
const DIRECT_URL_FETCH_PROVIDERS: ReadonlySet<VLMProviderId> = new Set([
  'claude',
  'gemini',
]);

interface ScrapeStepResult {
  activeScrapedText: string;
  /** Present (including explicit null) only when the caller should call
   * setUrlScrapeError with this value. */
  newUrlScrapeError?: string | null;
  /** Present only when the caller should call setScrapedUrlContent. */
  newScrapedUrlContent?: string;
  /** Present only when the caller must abort generation with this diagnostic
   * (engine has no direct-fetch fallback and scraping failed). */
  abortDiagnostic?: DiagnosticModalData;
}

/**
 * Extracted out of handleGenerate to keep its cognitive complexity down -
 * resolves what URL text (if any) generation should proceed with, without
 * itself touching React state (the caller applies the returned state
 * updates and decides whether to abort).
 */
const resolveScrapeStep = async (params: {
  hasUrl: boolean;
  hasImages: boolean;
  hasManualInfo: boolean;
  targetUrl: string;
  scrapedUrlContent: string;
  providerId: VLMProviderId;
  config: VLMProviderConfig;
  onStageChange: (stage: string) => void;
}): Promise<ScrapeStepResult> => {
  const {
    hasUrl,
    hasImages,
    hasManualInfo,
    targetUrl,
    scrapedUrlContent,
    providerId,
    config,
    onStageChange,
  } = params;

  if (!hasUrl || scrapedUrlContent) {
    return { activeScrapedText: scrapedUrlContent };
  }

  const scrapeResult = await resolveScrapedContent(
    hasUrl,
    targetUrl,
    scrapedUrlContent,
    onStageChange,
    config,
  );

  if (scrapeResult.text) {
    return {
      activeScrapedText: scrapeResult.text,
      newScrapedUrlContent: scrapeResult.text,
      newUrlScrapeError: null,
    };
  }

  const errorMsg = scrapeResult.error || '웹페이지 본문 수집 제한';

  // Claude/Gemini can still attempt to fetch the URL themselves via their
  // own server-side tool (see route-helpers.ts) - only abort here for
  // engines with no such capability.
  if (DIRECT_URL_FETCH_PROVIDERS.has(providerId)) {
    return { activeScrapedText: '', newUrlScrapeError: errorMsg };
  }

  return {
    activeScrapedText: '',
    newUrlScrapeError: errorMsg,
    abortDiagnostic: createScrapeFailureDiagnostic(
      scrapeResult,
      !hasImages && !hasManualInfo,
    ),
  };
};

/**
 * Extracted out of handleGenerate to keep its cognitive complexity down -
 * same reasoning as resolveScrapeStep above. Resolves same-domain block
 * schema replay (see lib/storage/domain-block-schema-store.ts) for diagnose
 * mode only.
 */
const resolveDomainBlockSchema = (
  mode: GeneratorMode,
  hasUrl: boolean,
  targetUrl: string,
): {
  domain: string | null;
  domainBlockSchema: GeoBlockSchemaEntry[] | undefined;
} => {
  const domain = mode === 'diagnose' && hasUrl ? getUrlDomain(targetUrl) : null;
  const domainBlockSchema = domain
    ? (getDomainBlockSchema(domain) ?? undefined)
    : undefined;
  return { domain, domainBlockSchema };
};

/**
 * Extracted out of handleGenerate to keep its cognitive complexity down.
 * Caches this result's block schema (id/type/title/placement, not "items")
 * for the next product diagnosed on the same domain.
 */
const persistDomainBlockSchemaIfNeeded = (
  domain: string | null,
  result: ExtractedProductData,
): void => {
  if (!domain || result.blocks.length === 0) return;
  mergeDomainBlockSchema(
    domain,
    result.blocks.map(
      ({
        id,
        type,
        title,
        geoStandardTitle,
        recommendedPlacement,
        placementReason,
      }) => ({
        id,
        type,
        title,
        geoStandardTitle,
        recommendedPlacement,
        placementReason,
      }),
    ),
  );
};

// Extracted out of handleGenerate to keep its cognitive complexity down.
const nextRegenCount = (isSameInput: boolean, prevCount: number): number =>
  (isSameInput ? prevCount : 0) + 1;

export const useGeoPipeline = (config: VLMProviderConfig, mode: GeneratorMode) => {
  const [uploadedImages, setUploadedImages] = useState<UploadedImageItem[]>([]);
  const [targetUrl, setTargetUrl] = useState<string>('');
  const [scrapedUrlContent, setScrapedUrlContent] = useState<string>('');
  const [urlScrapeError, setUrlScrapeError] = useState<string | null>(null);
  const [manualProductInfo, setManualProductInfo] = useState<string>('');
  const [publishingDom, setPublishingDom] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [processingStageText, setProcessingStageText] = useState<string>('');
  const [activeViewTab, setActiveViewTab] =
    useState<ResultViewTab>('preview');
  const [diagnosticError, setDiagnosticError] =
    useState<DiagnosticModalData | null>(null);
  const [isRestoring, setIsRestoring] = useState<boolean>(true);

  const [resultsByEngine, setResultsByEngine] =
    useState<Record<VLMProviderId, ExtractedProductData | null>>(EMPTY_RESULTS);
  const [regenCounts, setRegenCounts] =
    useState<Record<VLMProviderId, number>>(EMPTY_REGEN_COUNTS);
  const [regenSignatures, setRegenSignatures] = useState<
    Record<VLMProviderId, string>
  >(EMPTY_REGEN_SIGNATURES);

  const hasRestoredRef = useRef(false);

  // One-time restore: sessionStorage for text/results, IndexedDB for the
  // actual image File blobs (must run in an effect, never during render or
  // a useState lazy initializer - IndexedDB can't be read synchronously, and
  // this codebase already learned that lesson the hard way, see
  // hooks/useProviderStatus.ts).
  // Guarded by hasRestoredRef so this only ever runs once per mode instance -
  // <Activity> tears down and re-fires effects on every hide/show (state is
  // kept, but effects are not), so without this guard, switching back to a
  // mode's tab re-ran this restore and overwrote its in-memory result (which
  // has real originalImages/segmentedImages) with the sessionStorage copy,
  // which writeModeSession always strips those two fields from.
  useEffect(() => {
    if (hasRestoredRef.current) {
      setIsRestoring(false);
      return;
    }
    let cancelled = false;

    (async () => {
      const session = readModeSession(mode);
      if (!session) {
        hasRestoredRef.current = true;
        setIsRestoring(false);
        return;
      }

      // A draft that never produced a result for any engine (images/URL/notes
      // entered, maybe even scraped, but "생성하기" never completed) is not
      // worth restoring across a refresh - discard it entirely, including its
      // image blobs, so a refresh before the first successful generation
      // always lands on the initial empty screen. Only a session that has at
      // least one real result is restored (existing behavior below).
      const hasAnyResult = Object.values(session.resultsByEngine || {}).some(
        Boolean,
      );
      if (!hasAnyResult) {
        await Promise.all(
          session.imageMeta.map((meta) => deleteImageBlob(meta.id)),
        );
        writeModeSession(mode, {
          targetUrl: '',
          scrapedUrlContent: '',
          urlScrapeError: null,
          manualProductInfo: '',
          publishingDom: '',
          resultsByEngine: EMPTY_RESULTS,
          imageMeta: [],
          regenCounts: EMPTY_REGEN_COUNTS,
          regenSignatures: EMPTY_REGEN_SIGNATURES,
        });
        if (!cancelled) {
          hasRestoredRef.current = true;
          setIsRestoring(false);
        }
        return;
      }

      const restoredImages: UploadedImageItem[] = [];
      for (const meta of session.imageMeta) {
        const file = await getImageBlob(meta.id);
        if (!file) {
          console.warn(
            `[useGeoPipeline] 저장된 이미지를 찾을 수 없어 복원을 건너뜁니다: ${meta.id}`,
          );
          continue;
        }
        restoredImages.push({
          id: meta.id,
          file,
          previewUrl: URL.createObjectURL(file),
          name: meta.name,
          size: meta.size,
        });
      }

      if (cancelled) return;

      setUploadedImages(restoredImages);
      setTargetUrl(session.targetUrl);
      setScrapedUrlContent(session.scrapedUrlContent);
      setUrlScrapeError(session.urlScrapeError);
      setManualProductInfo(session.manualProductInfo);
      setPublishingDom(session.publishingDom || '');
      setResultsByEngine({ ...EMPTY_RESULTS, ...session.resultsByEngine });
      setRegenCounts({ ...EMPTY_REGEN_COUNTS, ...session.regenCounts });
      setRegenSignatures({
        ...EMPTY_REGEN_SIGNATURES,
        ...session.regenSignatures,
      });
      hasRestoredRef.current = true;
      setIsRestoring(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [mode]);

  // Persist text/result fields (debounced) once the initial restore above
  // has completed - otherwise this would immediately overwrite the very
  // session it just read with the pre-restore empty defaults.
  useEffect(() => {
    if (!hasRestoredRef.current) return;
    const timeoutId = setTimeout(() => {
      writeModeSession(mode, {
        targetUrl,
        scrapedUrlContent,
        urlScrapeError,
        manualProductInfo,
        publishingDom,
        resultsByEngine,
        imageMeta: uploadedImages.map((img) => ({
          id: img.id,
          name: img.name,
          size: img.size,
        })),
        regenCounts,
        regenSignatures,
      });
    }, SESSION_PERSIST_DEBOUNCE_MS);
    return () => clearTimeout(timeoutId);
  }, [
    mode,
    targetUrl,
    scrapedUrlContent,
    urlScrapeError,
    manualProductInfo,
    publishingDom,
    resultsByEngine,
    uploadedImages,
    regenCounts,
    regenSignatures,
  ]);

  const setUploadedImagesPersisted = useCallback(
    (next: UploadedImageItem[]) => {
      setUploadedImages((prev) => {
        const prevIds = new Set(prev.map((img) => img.id));
        const nextIds = new Set(next.map((img) => img.id));
        for (const item of next) {
          if (!prevIds.has(item.id)) {
            void putImageBlob(mode, item);
          }
        }
        for (const id of prevIds) {
          if (!nextIds.has(id)) {
            void deleteImageBlob(id);
          }
        }
        return next;
      });
    },
    [mode],
  );

  const handleTargetUrlChange = useCallback((newUrl: string) => {
    setTargetUrl(newUrl);
    setScrapedUrlContent('');
    setUrlScrapeError(null);
    setDiagnosticError(null);
  }, []);

  const handleGenerate = useCallback(async () => {
    const hasImages = uploadedImages.length > 0;
    const hasUrl = Boolean(targetUrl.trim());
    const hasManualInfo = Boolean(manualProductInfo.trim());

    if (!hasImages && !hasUrl && !hasManualInfo) {
      setDiagnosticError(createValidationError());
      return;
    }

    const validationErr = validateManualInput(
      manualProductInfo,
      hasImages,
      hasUrl,
    );
    if (validationErr) {
      setDiagnosticError(validationErr);
      return;
    }

    // Defensive re-check of the per-engine regen limit (the generate button
    // is already disabled at 0 remaining - this only matters if state raced
    // ahead of that disabled prop).
    const currentInputSignature = getInputSignature(
      uploadedImages,
      targetUrl,
      manualProductInfo,
      publishingDom,
    );
    const isSameInputAsLastGeneration =
      regenSignatures[config.providerId] === currentInputSignature;
    const remainingGenerations = isSameInputAsLastGeneration
      ? Math.max(
          0,
          MAX_REGENERATIONS_PER_INPUT - regenCounts[config.providerId],
        )
      : MAX_REGENERATIONS_PER_INPUT;
    if (remainingGenerations <= 0) {
      setDiagnosticError(createRegenLimitDiagnostic());
      return;
    }

    setIsProcessing(true);
    setDiagnosticError(null);

    // 1. Scrape URL if provided
    const scrapeStep = await resolveScrapeStep({
      hasUrl,
      hasImages,
      hasManualInfo,
      targetUrl,
      scrapedUrlContent,
      providerId: config.providerId,
      config,
      onStageChange: setProcessingStageText,
    });
    if (scrapeStep.newUrlScrapeError !== undefined) {
      setUrlScrapeError(scrapeStep.newUrlScrapeError);
    }
    if (scrapeStep.newScrapedUrlContent !== undefined) {
      setScrapedUrlContent(scrapeStep.newScrapedUrlContent);
    }
    if (scrapeStep.abortDiagnostic) {
      setIsProcessing(false);
      setProcessingStageText('');
      setDiagnosticError(scrapeStep.abortDiagnostic);
      return;
    }
    const activeScrapedText = scrapeStep.activeScrapedText;

    // 2. Prepare Image Segments
    const imageResult = await prepareSegments(
      uploadedImages,
      setProcessingStageText,
    );
    if (imageResult.segments === null) {
      setIsProcessing(false);
      setProcessingStageText('');
      setDiagnosticError(createImageProcessDiagnostic(imageResult.error));
      return;
    }
    const limitWarning = getImageLimitWarning(
      config.providerId,
      imageResult.segments.length,
    );
    if (limitWarning && !globalThis.confirm(limitWarning)) {
      setIsProcessing(false);
      setProcessingStageText('');
      return;
    }

    // 3. Run VLM AI Extraction
    setProcessingStageText(
      `[${config.providerId.toUpperCase()}] AI가 상품 정보를 정리하는 중... (보통 1~2분, 이미지가 많으면 최대 4~5분)`,
    );

    try {
      // Same-site diagnose consistency: a second product diagnosed on a
      // domain already seen replays that domain's cached block schema back
      // into the prompt so the structured viewer's table/grid shape stays
      // identical across products on the same site - only "items" differ
      // (see lib/storage/domain-block-schema-store.ts).
      const { domain, domainBlockSchema } = resolveDomainBlockSchema(
        mode,
        hasUrl,
        targetUrl,
      );

      const inputPayload: MultiSourceInputData = {
        segments: imageResult.segments,
        targetUrl: hasUrl ? targetUrl : undefined,
        scrapedUrlContent: activeScrapedText || undefined,
        manualProductInfo: hasManualInfo ? manualProductInfo : undefined,
        publishingDom: publishingDom.trim() ? publishingDom : undefined,
        mode,
        domainBlockSchema,
      };

      const provider = getVLMProvider(config.providerId);
      const result = await provider.extract(inputPayload, config);

      persistDomainBlockSchemaIfNeeded(domain, result);

      revokeResultImageUrls(resultsByEngine[config.providerId]);
      setResultsByEngine((prev) => ({
        ...prev,
        [config.providerId]: result,
      }));
      setRegenSignatures((prev) => ({
        ...prev,
        [config.providerId]: currentInputSignature,
      }));
      setRegenCounts((prev) => ({
        ...prev,
        [config.providerId]: nextRegenCount(
          isSameInputAsLastGeneration,
          prev[config.providerId],
        ),
      }));
      setActiveViewTab('preview');
    } catch (err) {
      console.error('GEO 상세페이지 생성 실패:', err);
      setDiagnosticError(createVlmApiDiagnostic(err, config.providerId));
    } finally {
      setIsProcessing(false);
      setProcessingStageText('');
    }
  }, [
    uploadedImages,
    targetUrl,
    scrapedUrlContent,
    manualProductInfo,
    publishingDom,
    config,
    mode,
    regenCounts,
    regenSignatures,
    resultsByEngine,
  ]);

  const handleUpdateActiveData = useCallback(
    (updated: ExtractedProductData) => {
      setResultsByEngine((prev) => ({
        ...prev,
        [config.providerId]: updated,
      }));
    },
    [config.providerId],
  );

  const remainingGenerations =
    regenSignatures[config.providerId] ===
    getInputSignature(uploadedImages, targetUrl, manualProductInfo, publishingDom)
      ? Math.max(
          0,
          MAX_REGENERATIONS_PER_INPUT - regenCounts[config.providerId],
        )
      : MAX_REGENERATIONS_PER_INPUT;

  const handleResetSession = useCallback(() => {
    for (const img of uploadedImages) {
      if (img.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(img.previewUrl);
      }
      void deleteImageBlob(img.id);
    }
    for (const result of Object.values(resultsByEngine)) {
      revokeResultImageUrls(result);
    }
    setUploadedImages([]);
    setTargetUrl('');
    setScrapedUrlContent('');
    setUrlScrapeError(null);
    setManualProductInfo('');
    setPublishingDom('');
    setResultsByEngine(EMPTY_RESULTS);
    setRegenCounts(EMPTY_REGEN_COUNTS);
    setRegenSignatures(EMPTY_REGEN_SIGNATURES);
    setActiveViewTab('preview');
    setDiagnosticError(null);
  }, [uploadedImages, resultsByEngine]);

  return {
    uploadedImages,
    setUploadedImages: setUploadedImagesPersisted,
    targetUrl,
    setTargetUrl,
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
  };
};
