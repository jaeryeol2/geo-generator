'use client';

import {
  BotIcon,
  CheckCircleIcon,
  EditIcon,
  LinkIcon,
  Loader2Icon,
  SparklesIcon,
  TrashIcon,
  UploadCloudIcon,
  XIcon,
} from '@/components/ui/icons';
import { internalApiFetch } from '@/lib/http/api-fetch';
import {
  GeneratorMode,
  UploadedImageItem,
  VLMProviderConfig,
  VLMProviderId,
} from '@/types/product';
import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface MultiInputPanelProps {
  mode: GeneratorMode;
  uploadedImages: UploadedImageItem[];
  onUploadedImagesChange: (images: UploadedImageItem[]) => void;
  targetUrl: string;
  onTargetUrlChange: (url: string) => void;
  scrapedUrlContent: string;
  onScrapedUrlContentChange: (content: string) => void;
  urlScrapeError?: string | null;
  onUrlScrapeErrorChange?: (err: string | null) => void;
  onScrapeErrorTrigger?: (errorInfo: {
    message: string;
    solution?: string;
    technicalDetail?: string;
  }) => void;
  manualProductInfo: string;
  onManualProductInfoChange: (info: string) => void;
  /** Raw HTML pasted from an already-published detail page - optional,
   * reference-only for AI block placement guidance (never a product-fact
   * source, never rendered). See MultiSourceInputData.publishingDom. */
  publishingDom: string;
  onPublishingDomChange: (dom: string) => void;
  onGenerate: () => void;
  isProcessing: boolean;
  processingStageText?: string;
  config: VLMProviderConfig;
  onConfigChange: (config: VLMProviderConfig) => void;
  className?: string;
  availableProviders?: Record<VLMProviderId, boolean>;
  /** Generate-button presses left for the active engine on the current
   * input combination (images/URL/notes) - a token-cost guard, 0-3. */
  remainingGenerations: number;
}

const AI_ENGINE_OPTIONS: Array<{ id: VLMProviderId; label: string }> = [
  { id: 'gemini', label: 'Gemini' },
  { id: 'openai', label: 'ChatGPT' },
  { id: 'claude', label: 'Claude' },
  { id: 'ollama', label: 'Ollama' },
];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface ImageSectionProps {
  uploadedImages: UploadedImageItem[];
  onFilesSelect: (files: File[]) => void;
  onRemoveImage: (id: string) => void;
  onClearImages: () => void;
}

function getEngineChipStyle(isAvailable: boolean, isActive: boolean): string {
  if (!isAvailable) {
    return 'opacity-40 cursor-not-allowed text-zinc-400 dark:text-zinc-600 line-through';
  }
  if (isActive) {
    return 'bg-white dark:bg-zinc-900 text-blue-600 dark:text-blue-400 shadow-2xs cursor-pointer';
  }
  return 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 cursor-pointer';
}

function getManualBadgeStyle(hasError: boolean, hasInfo: boolean): string {
  if (hasError) {
    return 'bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 border-red-200 dark:border-red-900/60';
  }
  if (hasInfo) {
    return 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-900/60';
  }
  return 'bg-zinc-100 dark:bg-zinc-800/60 text-zinc-600 dark:text-zinc-500 border-zinc-200 dark:border-zinc-800';
}

function getManualBadgeIcon(hasError: boolean, hasInfo: boolean): string {
  if (hasError) return '⛔';
  if (hasInfo) return '✓';
  return '';
}

function ImageSourceSection({
  uploadedImages,
  onFilesSelect,
  onRemoveImage,
  onClearImages,
}: Readonly<ImageSectionProps>) {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const hasImages = uploadedImages.length > 0;

  // Document-level so a capture pastes anywhere in the panel. <Activity>
  // runs this cleanup on hide, so only the visible mode receives it.
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) =>
        f.type.startsWith('image/'),
      );
      if (files.length === 0) return;
      e.preventDefault();
      onFilesSelect(files);
    };
    document.addEventListener('paste', handlePaste);
    return () => document.removeEventListener('paste', handlePaste);
  }, [onFilesSelect]);

  const handleDrop = (e: React.DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files).filter((f) =>
      f.type.startsWith('image/'),
    );
    if (files.length > 0) {
      onFilesSelect(files);
    }
  };

  return (
    <div className="bg-zinc-50 dark:bg-zinc-800/40 rounded-apple-lg border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
          <span>📸 1. 상세 이미지 / 통이미지 캡처</span>
          {hasImages && (
            <span className="text-xs text-blue-600 dark:text-blue-400 font-semibold bg-blue-50 dark:bg-blue-950/50 px-2 py-0.5 rounded-full border border-blue-100 dark:border-blue-900/60 whitespace-nowrap shrink-0">
              {uploadedImages.length}장 첨부됨
            </span>
          )}
        </div>
        {hasImages && (
          <button
            type="button"
            onClick={onClearImages}
            className="text-xs text-red-700 hover:text-red-800 dark:text-red-400 hover:underline font-semibold cursor-pointer"
          >
            전체 비우기
          </button>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          if (files.length > 0) {
            onFilesSelect(files);
          }
        }}
        className="hidden"
      />

      <button
        type="button"
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`w-full rounded-apple-sm p-5 text-center cursor-pointer transition-all border-2 border-dashed ${
          isDragging
            ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/20'
            : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-blue-400 dark:hover:border-blue-600'
        }`}
      >
        <div className="flex flex-col items-center justify-center gap-1.5 text-zinc-500 dark:text-zinc-400">
          <UploadCloudIcon
            size={24}
            className="text-zinc-400 dark:text-zinc-500"
          />
          <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
            클릭하거나 상세 이미지를 드래그하여 업로드 (원본 유지)
          </span>
          <span className="text-xs text-zinc-600 dark:text-zinc-400">
            화면 캡처는 Ctrl+V(⌘V)로 바로 붙여넣기
          </span>
          <span className="text-xs text-zinc-600 dark:text-zinc-500">
            PNG, JPG, WebP 지원 &bull; 무손실 고해상도 시각 요소 자동 분석
          </span>
        </div>
      </button>

      {hasImages && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 pt-1 max-h-[420px] overflow-y-auto geo-custom-scroll">
          {uploadedImages.map((imgItem, idx) => (
            <div
              key={imgItem.id}
              className="relative group bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-apple-sm p-1.5 space-y-1.5"
            >
              <div className="relative aspect-3/4 w-full rounded-lg overflow-hidden bg-zinc-100 dark:bg-zinc-800">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imgItem.previewUrl}
                  alt={imgItem.name}
                  className="w-full h-full object-cover object-top"
                />
                <div className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/60 text-[11px] font-bold text-white backdrop-blur-xs">
                  #{idx + 1}
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveImage(imgItem.id)}
                  className="absolute top-1 right-1 p-1 bg-red-600/80 text-white rounded-md hover:bg-red-700 transition-colors cursor-pointer"
                  title="이미지 삭제"
                >
                  <TrashIcon size={12} />
                </button>
              </div>

              <div className="text-xs text-zinc-600 dark:text-zinc-400 px-1">
                <p
                  className="font-semibold text-zinc-800 dark:text-zinc-200 truncate"
                  title={imgItem.name}
                >
                  {imgItem.name}
                </p>
                <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                  {formatFileSize(imgItem.size)}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface UrlSectionProps {
  mode: GeneratorMode;
  targetUrl: string;
  onTargetUrlChange: (url: string) => void;
  scrapedUrlContent: string;
  onScrape: () => void;
  isScraping: boolean;
  scrapedTitle: string;
  scrapeError: string | null;
  onClearError?: () => void;
  detailImageCount: number;
  onImportImages: () => void;
  isImportingImages: boolean;
  importNote: string | null;
}

function UrlSourceSection({
  mode,
  targetUrl,
  onTargetUrlChange,
  scrapedUrlContent,
  onScrape,
  isScraping,
  scrapedTitle,
  scrapeError,
  onClearError,
  detailImageCount,
  onImportImages,
  isImportingImages,
  importNote,
}: Readonly<UrlSectionProps>) {
  return (
    <div className="bg-zinc-50 dark:bg-zinc-800/40 rounded-apple-lg border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <label
          htmlFor="target-url-input"
          className="text-xs font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2"
        >
          <LinkIcon size={14} className="text-zinc-500" />
          <span>🔗 2. 대상 상세 URL</span>
        </label>
        {scrapedUrlContent && (
          <span className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-900/50 whitespace-nowrap shrink-0">
            <CheckCircleIcon size={12} className="text-emerald-500 shrink-0" />
            <span>스크래핑 완료 ({scrapedUrlContent.length}자)</span>
          </span>
        )}
      </div>

      <div className="flex gap-2">
        <div className="relative flex-1">
          <input
            id="target-url-input"
            type="url"
            value={targetUrl}
            onChange={(e) => {
              onTargetUrlChange(e.target.value);
              onClearError?.();
            }}
            placeholder="예: https://smartstore.naver.com/brand/products/123456"
            className="w-full text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-apple-sm pl-3 pr-8 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
          />
          {targetUrl && (
            <button
              type="button"
              aria-label="URL 전체 삭제"
              onClick={() => {
                onTargetUrlChange('');
                onClearError?.();
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <XIcon size={14} />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onScrape}
          disabled={isScraping || !targetUrl?.trim()}
          className="px-4 py-2 text-xs font-bold bg-zinc-800 text-white dark:bg-zinc-200 dark:text-zinc-900 rounded-apple-sm hover:opacity-90 disabled:opacity-50 transition-opacity shrink-0 cursor-pointer"
        >
          {isScraping ? (
            <span className="flex items-center gap-1.5">
              <Loader2Icon size={14} className="animate-spin" />
              <span>추출 중...</span>
            </span>
          ) : (
            'URL 스크래핑'
          )}
        </button>
      </div>

      {mode === 'diagnose' && !targetUrl.trim() && (
        <p className="text-xs text-amber-700 dark:text-amber-400 leading-relaxed bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-apple-sm p-2.5">
          ⚠️ URL 없이 이미지만으로는 기존 페이지 진단(AS-IS)이 나오지 않습니다.
          기존 페이지 진단이 필요하면 대상 URL을 입력해주세요.
        </p>
      )}

      {scrapedTitle && (
        <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400 bg-white dark:bg-zinc-900 p-2 rounded-lg border border-zinc-200 dark:border-zinc-800">
          <p className="line-clamp-1 flex-1">
            <strong className="text-zinc-700 dark:text-zinc-300">
              타이틀:
            </strong>{' '}
            {scrapedTitle}
          </p>
          {onClearError && (
            <button
              type="button"
              onClick={onClearError}
              aria-label="타이틀 닫기"
              className="p-0.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
            >
              <XIcon size={12} />
            </button>
          )}
        </div>
      )}

      {detailImageCount > 0 && (
        <div className="flex items-center justify-between gap-2 text-xs bg-white dark:bg-zinc-900 p-2 rounded-lg border border-zinc-200 dark:border-zinc-800">
          <p className="flex-1 text-zinc-600 dark:text-zinc-400 leading-relaxed">
            페이지에서 상세 이미지 {detailImageCount}장을 찾았습니다. 이미지 속
            텍스트까지 추출하려면 1번 이미지 목록에 추가하세요.
          </p>
          <button
            type="button"
            onClick={onImportImages}
            disabled={isImportingImages}
            className="px-3 py-1.5 text-xs font-bold bg-blue-600 text-white rounded-apple-sm hover:bg-blue-700 disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
          >
            {isImportingImages ? (
              <span className="flex items-center gap-1.5">
                <Loader2Icon size={12} className="animate-spin" />
                <span>가져오는 중...</span>
              </span>
            ) : (
              '이미지 가져오기'
            )}
          </button>
        </div>
      )}

      {importNote && (
        <p className="text-xs text-zinc-600 dark:text-zinc-400">{importNote}</p>
      )}

      {scrapeError && (
        <div className="flex items-start justify-between gap-2 p-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-apple-sm text-xs text-red-600 dark:text-red-400">
          <p className="leading-relaxed flex-1">* {scrapeError}</p>
          {onClearError && (
            <button
              type="button"
              onClick={onClearError}
              aria-label="오류 메시지 닫기"
              className="p-0.5 text-red-400 hover:text-red-700 dark:hover:text-red-200 rounded-md hover:bg-red-100 dark:hover:bg-red-900/50 transition-colors shrink-0 cursor-pointer"
            >
              <XIcon size={13} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function isLocalFilePath(str: string): boolean {
  if (!str) return false;
  const isDrivePath =
    str.length > 2 &&
    /^[a-zA-Z]$/.test(str[0]) &&
    str[1] === ':' &&
    (str[2] === '/' || str[2] === '\\');

  const isPrefixPath =
    str.startsWith('/') ||
    str.startsWith('\\') ||
    str.startsWith('./') ||
    str.startsWith('.\\') ||
    str.startsWith('../') ||
    str.startsWith('..\\') ||
    str.startsWith('file://');

  if (isDrivePath || isPrefixPath) {
    return true;
  }

  return /\.(png|jpe?g|webp|gif|svg|pdf|html?|txt|json|zip)$/i.test(str);
}

function checkInvalidManualInput(text: string): {
  type: 'none' | 'url' | 'path';
  matched?: string;
} {
  const trimmed = text.trim();
  if (!trimmed) return { type: 'none' };

  // URL detection
  const urlMatch = /(https?:\/\/[^\s]+|www\.[^\s]+)/i.exec(trimmed);
  if (urlMatch) {
    return { type: 'url', matched: urlMatch[0] };
  }

  // Local File Path detection
  if (isLocalFilePath(trimmed)) {
    return { type: 'path', matched: trimmed };
  }

  return { type: 'none' };
}

interface ManualSectionProps {
  manualProductInfo: string;
  onManualProductInfoChange: (info: string) => void;
  onTransferUrl?: (url: string) => void;
}

function ManualInfoSection({
  manualProductInfo,
  onManualProductInfoChange,
  onTransferUrl,
}: Readonly<ManualSectionProps>) {
  const inputCheck = checkInvalidManualInput(manualProductInfo);

  return (
    <div className="bg-zinc-50 dark:bg-zinc-800/40 rounded-apple-lg border border-zinc-200 dark:border-zinc-800 p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <label
            htmlFor="manual-info-textarea"
            className="text-xs font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2"
          >
            <EditIcon size={14} className="text-zinc-500" />
            <span>✍️ 3. 추가 팩트 정보 및 소구점 메모</span>
          </label>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-zinc-600 dark:text-zinc-400">
            {manualProductInfo.length}자
          </span>
          {manualProductInfo && (
            <button
              type="button"
              onClick={() => onManualProductInfoChange('')}
              aria-label="입력 내용 전체 삭제"
              className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-md hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
              title="전체 지우기"
            >
              <XIcon size={13} />
            </button>
          )}
        </div>
      </div>

      {inputCheck.type === 'url' && (
        <div className="flex items-center justify-between gap-2 p-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 rounded-apple-sm text-xs text-amber-800 dark:text-amber-300 animate-in fade-in-0 duration-150">
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            <span className="shrink-0 text-sm">⛔</span>
            <span className="truncate">
              <strong>URL(웹주소) 입력 불가:</strong> 본문 자동 수집은 상단{' '}
              <strong>&apos;2. 상세 URL&apos;</strong>에 넣고 [URL 스크래핑]을
              실행해 주세요.
            </span>
          </div>
          {onTransferUrl && inputCheck.matched && (
            <button
              type="button"
              onClick={() => onTransferUrl(inputCheck.matched!)}
              className="px-2.5 py-1 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-lg transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              2번 URL로 이동
            </button>
          )}
        </div>
      )}

      {inputCheck.type === 'path' && (
        <div className="flex items-center justify-between gap-2 p-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-apple-sm text-xs text-red-800 dark:text-red-300 animate-in fade-in-0 duration-150">
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            <span className="shrink-0 text-sm">⛔</span>
            <span className="truncate">
              <strong>로컬 파일 경로 입력 불가:</strong> 이미지 파일은 상단{' '}
              <strong>&apos;1. 상세 이미지&apos;</strong> 영역에 직접 업로드해
              주세요.
            </span>
          </div>
        </div>
      )}

      <textarea
        id="manual-info-textarea"
        rows={12}
        value={manualProductInfo}
        onChange={(e) => onManualProductInfoChange(e.target.value)}
        placeholder='스펙/소구점 메모를 직접 적어주세요.&#10;&#10;[주의: 웹 URL은 2번에 입력 / 이미지 파일은 1번에 업로드]&#10;&#10;[입력 예시]&#10;- 제품명: 헤어드라이기 / 에센스 등&#10;- 핵심 팩트: 소비전력 1800W, BLDC 모터 탑재 등&#10;- 주요 스펙: 3단계 풍속 조절, 무게 450g'
        className={`w-full h-[280px] text-xs bg-white dark:bg-zinc-900 border rounded-apple-sm p-3.5 text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:ring-1 leading-relaxed font-sans resize-none ${
          inputCheck.type !== 'none'
            ? 'border-red-400 dark:border-red-600 focus:border-red-500 focus:ring-red-500 bg-red-50/20 dark:bg-red-950/10'
            : 'border-zinc-300 dark:border-zinc-700 focus:border-blue-500 focus:ring-blue-500'
        }`}
      />
    </div>
  );
}

interface PublishingDomSectionProps {
  publishingDom: string;
  onPublishingDomChange: (dom: string) => void;
}

function PublishingDomSection({
  publishingDom,
  onPublishingDomChange,
}: Readonly<PublishingDomSectionProps>) {
  // Optional, rarely used input - collapsed unless it already has content.
  const [isExpanded, setIsExpanded] = useState(false);
  const isOpen = isExpanded || publishingDom.length > 0;

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => setIsExpanded(true)}
        aria-expanded={false}
        className="text-xs font-bold text-zinc-700 dark:text-zinc-300 hover:underline cursor-pointer text-left"
      >
        ▸ 4. 기존 상세페이지 HTML (선택 · 배치 참고용)
      </button>
    );
  }

  return (
    <div className="bg-zinc-50 dark:bg-zinc-800/40 rounded-apple-lg border border-zinc-200 dark:border-zinc-800 p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <label
          htmlFor="publishing-dom-textarea"
          className="text-xs font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2"
        >
          <span>🧩 4. 기존 상세페이지 HTML (선택 · 배치 참고용)</span>
        </label>
        <div className="flex items-center gap-2">
          <span className="text-xs text-zinc-600 dark:text-zinc-400">
            {publishingDom.length.toLocaleString()}자
          </span>
          {publishingDom && (
            <button
              type="button"
              onClick={() => onPublishingDomChange('')}
              aria-label="입력 내용 전체 삭제"
              className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-md hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
              title="전체 지우기"
            >
              <XIcon size={13} />
            </button>
          )}
        </div>
      </div>

      <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
        이미 올라가 있는 상세페이지의 HTML(원본 소스 보기 결과)을 붙여넣으면, AI가
        실제 페이지 구조를 참고하여 각 GEO 블록을 어디에 배치하면 좋을지 더
        구체적으로 안내합니다. 결과 데이터(스펙/문구)에는 반영되지 않으며,
        비워두면 기존과 동일한 배치 가이드가 출력됩니다.
      </p>

      <textarea
        id="publishing-dom-textarea"
        rows={8}
        value={publishingDom}
        onChange={(e) => onPublishingDomChange(e.target.value)}
        placeholder="예: 브라우저에서 '페이지 소스 보기'로 복사한 <html>...</html> 전체 또는 상세페이지 본문 루트 <div> HTML"
        spellCheck={false}
        className="w-full h-[160px] text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-apple-sm p-3.5 text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-blue-500 focus:ring-1 focus:ring-blue-500 leading-relaxed font-mono resize-none"
      />
    </div>
  );
}

export function MultiInputPanel({
  mode,
  uploadedImages,
  onUploadedImagesChange,
  targetUrl,
  onTargetUrlChange,
  scrapedUrlContent,
  onScrapedUrlContentChange,
  urlScrapeError,
  onUrlScrapeErrorChange,
  onScrapeErrorTrigger,
  manualProductInfo,
  onManualProductInfoChange,
  publishingDom,
  onPublishingDomChange,
  onGenerate,
  isProcessing,
  processingStageText,
  config,
  onConfigChange,
  className,
  availableProviders,
  remainingGenerations,
}: Readonly<MultiInputPanelProps>) {
  const [isScraping, setIsScraping] = useState(false);
  const [localScrapeError, setLocalScrapeError] = useState<string | null>(null);
  const [scrapedTitle, setScrapedTitle] = useState<string>('');
  const [detailImageUrls, setDetailImageUrls] = useState<string[]>([]);
  const [isImportingImages, setIsImportingImages] = useState(false);
  const [importNote, setImportNote] = useState<string | null>(null);
  const [scrapedPageUrl, setScrapedPageUrl] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);

  // Generation takes 1-2 minutes; a ticking counter tells the MD it is alive.
  useEffect(() => {
    if (!isProcessing) return;
    const startedAt = Date.now();
    const id = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => {
      clearInterval(id);
      setElapsedSec(0);
    };
  }, [isProcessing]);

  const currentScrapeError = urlScrapeError ?? localScrapeError;

  const updateScrapeError = useCallback(
    (err: string | null) => {
      setLocalScrapeError(err);
      onUrlScrapeErrorChange?.(err);
    },
    [onUrlScrapeErrorChange],
  );

  const processFiles = useCallback(
    (files: File[]) => {
      const imageFiles = files.filter((f) => f.type.startsWith('image/'));
      if (imageFiles.length === 0) {
        alert('이미지 파일만 업로드할 수 있습니다.');
        return;
      }

      const newItems: UploadedImageItem[] = imageFiles.map((file) => ({
        id: `img-${Date.now()}-${crypto.randomUUID()}`,
        file,
        previewUrl: URL.createObjectURL(file),
        name: file.name,
        size: file.size,
      }));

      onUploadedImagesChange([...uploadedImages, ...newItems]);
    },
    [uploadedImages, onUploadedImagesChange],
  );

  const handleRemoveImage = useCallback(
    (id: string) => {
      const target = uploadedImages.find((img) => img.id === id);
      if (target?.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(target.previewUrl);
      }
      onUploadedImagesChange(uploadedImages.filter((s) => s.id !== id));
    },
    [uploadedImages, onUploadedImagesChange],
  );

  const handleClearImages = useCallback(() => {
    for (const img of uploadedImages) {
      if (img.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(img.previewUrl);
      }
    }
    onUploadedImagesChange([]);
  }, [uploadedImages, onUploadedImagesChange]);

  const runScrape = useCallback(
    async (body: Record<string, string>): Promise<boolean> => {
      setIsScraping(true);
      updateScrapeError(null);
      setDetailImageUrls([]);
      setImportNote(null);
      try {
        const res = await internalApiFetch('/api/scrape', {
          method: 'post',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.extractedText) {
          const errorMsg = data.error || 'URL 스크래핑에 실패했습니다.';
          updateScrapeError(errorMsg);
          onScrapeErrorTrigger?.({
            message: errorMsg,
            solution: data.solution,
            technicalDetail: data.technicalError,
          });
          return false;
        }

        setScrapedPageUrl(typeof data.url === 'string' ? data.url : targetUrl);
        setScrapedTitle(data.title || '');
        setDetailImageUrls(
          Array.isArray(data.detailImageUrls) ? data.detailImageUrls : [],
        );
        onScrapedUrlContentChange(data.extractedText);
        updateScrapeError(null);
        return true;
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'URL 스크래핑 중 오류 발생';
        updateScrapeError(msg);
        onScrapeErrorTrigger?.({
          message: msg,
        });
        return false;
      } finally {
        setIsScraping(false);
      }
    },
    [
      targetUrl,
      onScrapedUrlContentChange,
      updateScrapeError,
      onScrapeErrorTrigger,
    ],
  );

  const handleScrapeUrl = useCallback(async () => {
    if (!targetUrl?.trim()) {
      alert('스크래핑할 대상 URL을 입력해주세요.');
      return;
    }
    await runScrape({ url: targetUrl, providerId: config.providerId });
  }, [targetUrl, config.providerId, runScrape]);

  const handleImportDetailImages = useCallback(async () => {
    setIsImportingImages(true);
    const results = await Promise.allSettled(
      detailImageUrls.map(async (url, index) => {
        const res = await internalApiFetch('/api/scrape/image', {
          method: 'post',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url, referer: scrapedPageUrl }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        const ext = blob.type.split('/')[1]?.split(';')[0] || 'jpg';
        return new File([blob], `url-detail-${index + 1}.${ext}`, {
          type: blob.type,
        });
      }),
    );
    const files = results
      .filter((r): r is PromiseFulfilledResult<File> => r.status === 'fulfilled')
      .map((r) => r.value);
    if (files.length > 0) processFiles(files);
    setImportNote(
      `상세 이미지 ${files.length}/${detailImageUrls.length}장을 이미지 목록에 추가했습니다.`,
    );
    setDetailImageUrls([]);
    setIsImportingImages(false);
  }, [detailImageUrls, scrapedPageUrl, processFiles]);

  const manualCheck = checkInvalidManualInput(manualProductInfo);
  const isManualValid =
    Boolean(manualProductInfo.trim()) && manualCheck.type === 'none';

  const hasImages = uploadedImages.length > 0;
  const hasUrl = Boolean(targetUrl.trim());
  const hasManualInfo = isManualValid;
  const hasPublishingDom = Boolean(publishingDom.trim());

  const activeSourcesCount = [hasImages, hasUrl, hasManualInfo].filter(
    Boolean,
  ).length;
  const canGenerate =
    activeSourcesCount > 0 &&
    !isProcessing &&
    !isScraping &&
    remainingGenerations > 0;

  const getCombinationLabel = () => {
    const labels = [
      hasImages && '이미지',
      hasUrl && 'URL',
      hasManualInfo && '직접 기입',
    ].filter((label): label is string => Boolean(label));

    if (labels.length === 0) return '입력 대기 중';
    if (labels.length === 1) return `[${labels[0]} 단독]`;
    return `[${labels.join(' + ')}]`;
  };

  return (
    <div
      className={`relative bg-white dark:bg-zinc-900 rounded-apple-lg border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 flex flex-col justify-between gap-4 overflow-hidden ${className || ''}`}
    >
      {/* Dimmed Loading Overlay across entire input console while generating */}
      {isProcessing && (
        <div className="absolute inset-0 z-40 bg-white/75 dark:bg-zinc-950/80 backdrop-blur-[3px] flex flex-col items-center justify-center space-y-4 p-6 text-center animate-in fade-in duration-200">
          <div className="relative flex items-center justify-center">
            <div className="w-12 h-12 rounded-apple-lg bg-blue-600/10 dark:bg-blue-400/20 text-blue-600 dark:text-blue-400 flex items-center justify-center animate-spin">
              <Loader2Icon size={24} />
            </div>
            <div className="absolute">
              <SparklesIcon
                size={14}
                className="text-blue-600 dark:text-blue-400"
              />
            </div>
          </div>

          <div className="space-y-1.5 max-w-sm">
            <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              상품 정보 분석 중...
            </p>
            <p className="text-xs text-blue-600 dark:text-blue-400 font-semibold leading-relaxed">
              {processingStageText ||
                `[${config.providerId.toUpperCase()}] 통합 GEO 구조화 분석 중...`}
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              경과 {elapsedSec}초 &bull; 창을 닫지 마세요.
            </p>
          </div>
        </div>
      )}

      {/* Header with AI Engine Selector */}
      <div className="flex items-center justify-between pb-3 border-b border-zinc-100 dark:border-zinc-800 gap-2 flex-wrap shrink-0">
        <div>
          <h2 className="text-base font-extrabold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
            <span>🚀 다중 소스 입력 콘솔</span>
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            상세 이미지, 상품 URL, 텍스트/HTML 메모를 자유롭게 결합하여 AI에
            제공합니다.
          </p>
        </div>

        {/* AI Engine Switcher Chips */}
        <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800 p-1 rounded-apple-sm border border-zinc-200 dark:border-zinc-700">
          <BotIcon
            size={14}
            className="text-blue-600 dark:text-blue-400 mx-1 shrink-0"
          />
          {AI_ENGINE_OPTIONS.map((opt) => {
            const isActive = config.providerId === opt.id;
            const isAvailable = availableProviders
              ? Boolean(availableProviders[opt.id])
              : true;

            return (
              <div key={opt.id} className="relative group/chip">
                <button
                  type="button"
                  disabled={!isAvailable || isProcessing}
                  onClick={() =>
                    isAvailable && onConfigChange({ providerId: opt.id })
                  }
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${getEngineChipStyle(
                    isAvailable,
                    isActive,
                  )}`}
                >
                  {opt.label}
                </button>

                {!isAvailable && (
                  <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 hidden group-hover/chip:block z-50 px-2 py-1 bg-zinc-900 text-white text-[11px] font-medium rounded-lg whitespace-nowrap shadow-md pointer-events-none">
                    미설정
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Active Status Badges */}
      <div className="flex items-center gap-2 flex-wrap shrink-0">
        <span
          className={`text-xs font-bold px-2.5 py-1 rounded-full border transition-all whitespace-nowrap shrink-0 ${
            hasImages
              ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-900/60'
              : 'bg-zinc-100 dark:bg-zinc-800/60 text-zinc-600 dark:text-zinc-500 border-zinc-200 dark:border-zinc-800'
          }`}
        >
          📸 원본 이미지 {hasImages ? `(${uploadedImages.length}장)` : ''}
        </span>
        <span
          className={`text-xs font-bold px-2.5 py-1 rounded-full border transition-all whitespace-nowrap shrink-0 ${
            hasUrl
              ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-900/60'
              : 'bg-zinc-100 dark:bg-zinc-800/60 text-zinc-600 dark:text-zinc-500 border-zinc-200 dark:border-zinc-800'
          }`}
        >
          🔗 URL {scrapedUrlContent ? '✓' : ''}
        </span>
        <span
          className={`text-xs font-bold px-2.5 py-1 rounded-full border transition-all whitespace-nowrap shrink-0 ${getManualBadgeStyle(
            manualCheck.type !== 'none',
            hasManualInfo,
          )}`}
        >
          ✍️ 직접 기입{' '}
          {getManualBadgeIcon(manualCheck.type !== 'none', hasManualInfo)}
        </span>
        <span
          className={`text-xs font-bold px-2.5 py-1 rounded-full border transition-all whitespace-nowrap shrink-0 ${
            hasPublishingDom
              ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-900/60'
              : 'bg-zinc-100 dark:bg-zinc-800/60 text-zinc-600 dark:text-zinc-500 border-zinc-200 dark:border-zinc-800'
          }`}
        >
          🧩 기존 HTML {hasPublishingDom ? '✓' : '(선택)'}
        </span>
      </div>

      {/* All 3 Input Sections rendered directly in one stream without scroll */}
      <div className="space-y-3.5 flex-1">
        <ImageSourceSection
          uploadedImages={uploadedImages}
          onFilesSelect={processFiles}
          onRemoveImage={handleRemoveImage}
          onClearImages={handleClearImages}
        />

        <UrlSourceSection
          mode={mode}
          targetUrl={targetUrl}
          onTargetUrlChange={(url) => {
            onTargetUrlChange(url);
            setDetailImageUrls([]);
            setImportNote(null);
          }}
          scrapedUrlContent={scrapedUrlContent}
          onScrape={handleScrapeUrl}
          isScraping={isScraping}
          // Local scrape state outlives a session reset; show it only while
          // the pipeline still holds the scraped content.
          scrapedTitle={scrapedUrlContent ? scrapedTitle : ''}
          scrapeError={currentScrapeError}
          onClearError={() => {
            updateScrapeError(null);
            setScrapedTitle('');
          }}
          detailImageCount={scrapedUrlContent ? detailImageUrls.length : 0}
          onImportImages={handleImportDetailImages}
          isImportingImages={isImportingImages}
          importNote={importNote}
        />

        <ManualInfoSection
          manualProductInfo={manualProductInfo}
          onManualProductInfoChange={onManualProductInfoChange}
          onTransferUrl={(url) => {
            onTargetUrlChange(url);
            onManualProductInfoChange(
              manualProductInfo.replace(url, '').trim(),
            );
          }}
        />

        <PublishingDomSection
          publishingDom={publishingDom}
          onPublishingDomChange={onPublishingDomChange}
        />
      </div>

      {/* Main Generation Trigger Bar */}
      <div className="pt-2 shrink-0 space-y-2">
        <div className="flex justify-end">
          {remainingGenerations > 0 ? (
            <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-500">
              🔄 재생성 가능 {remainingGenerations}/3 (동일 입력 기준, 성공
              시에만 차감)
            </span>
          ) : (
            <span className="text-xs font-bold text-amber-700 dark:text-amber-400">
              ⚠️ 재생성 한도 도달 — 입력을 변경하면 다시 생성할 수 있습니다
            </span>
          )}
        </div>
        <div className="flex justify-center">
          <button
            type="button"
            onClick={onGenerate}
            disabled={!canGenerate}
            className={`px-8 py-4 rounded-pill text-sm font-extrabold text-white flex items-center justify-center gap-2 transition-all active:scale-[0.97] ${
              canGenerate
                ? 'bg-blue-600 hover:bg-blue-700 cursor-pointer'
                : 'bg-zinc-400 dark:bg-zinc-700 cursor-not-allowed opacity-60'
            }`}
          >
            <span className="flex items-center gap-2">
              <SparklesIcon size={18} />
              <span>
                {getCombinationLabel()} &bull; {config.providerId.toUpperCase()}{' '}
                엔진으로 생성하기
              </span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
