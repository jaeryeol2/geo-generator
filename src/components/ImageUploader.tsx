'use client';

import { UploadedImageItem } from '@/types/product';
import { ChangeEvent, DragEvent, useRef, useState } from 'react';
import {
  LayersIcon,
  RefreshCwIcon,
  SparklesIcon,
  TrashIcon,
  UploadCloudIcon,
} from './ui/icons';

interface ImageUploaderProps {
  uploadedImages: UploadedImageItem[];
  onUploadedImagesChange: (images: UploadedImageItem[]) => void;
  onGenerate: () => void;
  isProcessing: boolean;
  processingStageText?: string;
  customImageUrl: string;
  onCustomImageUrlChange: (url: string) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getDropzoneClasses(isBusy: boolean, isDragging: boolean): string {
  const base =
    'w-full border-2 border-dashed rounded-apple-sm p-8 text-center transition-all flex flex-col items-center justify-center gap-3';
  if (isBusy) {
    return `${base} opacity-60 cursor-not-allowed border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/20`;
  }
  if (isDragging) {
    return `${base} border-blue-500 bg-blue-50/50 dark:bg-blue-950/20 cursor-pointer`;
  }
  return `${base} border-zinc-300 dark:border-zinc-700 hover:border-zinc-400 dark:hover:border-zinc-600 bg-zinc-50/50 dark:bg-zinc-800/30 cursor-pointer`;
}

export function ImageUploader({
  uploadedImages,
  onUploadedImagesChange,
  onGenerate,
  isProcessing,
  processingStageText,
  customImageUrl,
  onCustomImageUrlChange,
}: Readonly<ImageUploaderProps>) {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0 || isProcessing) return;

    const validFiles = Array.from(files).filter((file) =>
      file.type.startsWith('image/'),
    );
    if (validFiles.length === 0) return;

    const newItems: UploadedImageItem[] = validFiles.map((file) => ({
      id: `img-${Date.now()}-${crypto.randomUUID()}`,
      file,
      previewUrl: URL.createObjectURL(file),
      name: file.name,
      size: file.size,
    }));

    onUploadedImagesChange([...uploadedImages, ...newItems]);
  };

  const handleDrop = (e: DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isProcessing) return;
    handleFiles(e.dataTransfer.files);
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleFiles(e.target.files);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleZoneClick = () => {
    if (!isProcessing) {
      fileInputRef.current?.click();
    }
  };

  const handleClearAll = () => {
    if (isProcessing) return;
    for (const img of uploadedImages) {
      if (img.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(img.previewUrl);
      }
    }
    onUploadedImagesChange([]);
  };

  const handleRemoveImage = (idToRemove: string) => {
    if (isProcessing) return;
    const target = uploadedImages.find((img) => img.id === idToRemove);
    if (target?.previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(target.previewUrl);
    }
    onUploadedImagesChange(
      uploadedImages.filter((img) => img.id !== idToRemove),
    );
  };

  return (
    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-apple-lg p-5 sm:p-6 space-y-6">
      {/* Header Title */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <LayersIcon size={20} className="text-blue-600 dark:text-blue-400" />
          <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
            상품 상세 원본 이미지 업로드
          </h2>
        </div>
        {uploadedImages.length > 0 && !isProcessing && (
          <button
            type="button"
            onClick={handleClearAll}
            className="flex items-center gap-1 text-xs text-red-500 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
          >
            <TrashIcon size={14} />
            <span>전체 초기화</span>
          </button>
        )}
      </div>

      {/* Drag & Drop Upload Zone */}
      <button
        type="button"
        disabled={isProcessing}
        onClick={handleZoneClick}
        onDragOver={(e) => {
          e.preventDefault();
          if (!isProcessing) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={getDropzoneClasses(isProcessing, isDragging)}
      >
        <div className="w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
          <UploadCloudIcon size={24} />
        </div>
        <div>
          <p className="text-xs sm:text-sm font-bold text-zinc-800 dark:text-zinc-200">
            클릭하여 상품 상세 이미지를 선택하거나 드래그하세요
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            JPG, PNG, WEBP 지원 &bull; 업로드 시 원본 그대로 유지되며 생성 시
            스마트 자동 분할됩니다
          </p>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          disabled={isProcessing}
          onChange={handleFileInputChange}
          className="hidden"
        />
      </button>

      {/* Original Image Preview Cards */}
      {uploadedImages.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400">
            <span>업로드된 원본 이미지 ({uploadedImages.length}개)</span>
            <span className="text-xs text-zinc-400">
              생성 시 200px 안전 버퍼 자동 분할 적용
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 p-1">
            {uploadedImages.map((imgItem, idx) => (
              <div
                key={imgItem.id}
                className="group relative rounded-apple-sm border border-zinc-200 dark:border-zinc-700 overflow-hidden bg-zinc-100 dark:bg-zinc-800 p-2 space-y-2 flex flex-col"
              >
                <div className="relative aspect-3/4 w-full rounded-lg overflow-hidden bg-zinc-200 dark:bg-zinc-900">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imgItem.previewUrl}
                    alt={imgItem.name}
                    className="w-full h-full object-cover object-top"
                  />
                  <div className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/60 text-[11px] font-bold text-white">
                    #{idx + 1}
                  </div>
                  {!isProcessing && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveImage(imgItem.id);
                      }}
                      className="absolute top-1.5 right-1.5 p-1 bg-red-600 text-white rounded-md hover:bg-red-700 transition-colors cursor-pointer"
                      title="이미지 삭제"
                    >
                      <TrashIcon size={12} />
                    </button>
                  )}
                </div>
                <div className="text-xs text-zinc-700 dark:text-zinc-300">
                  <p className="font-semibold truncate" title={imgItem.name}>
                    {imgItem.name}
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    {formatFileSize(imgItem.size)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CDN Image URL Replacement Input for Backoffice */}
      <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800">
        <label
          htmlFor="cdn-url-input"
          className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5"
        >
          백오피스 호스팅/CDN 이미지 기본 URL (선택)
        </label>
        <input
          id="cdn-url-input"
          type="text"
          placeholder="예: https://my-store.cafe24.com/web/product/detail.jpg"
          value={customImageUrl}
          disabled={isProcessing}
          onChange={(e) => onCustomImageUrlChange(e.target.value)}
          className="w-full text-xs bg-zinc-50 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-apple-sm px-3 py-2.5 text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:ring-2 focus:ring-blue-500 font-mono disabled:opacity-60"
        />
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
          * 스마트스토어/카페24에 올릴 원본 이미지 URL이 있으면 입력하세요.
          미입력 시 <code>&#123;&#123;IMAGE_URL&#125;&#125;</code> 치환자로
          출력됩니다.
        </p>
      </div>

      {/* Primary Action Button */}
      <button
        type="button"
        disabled={uploadedImages.length === 0 || isProcessing}
        onClick={onGenerate}
        className={`w-full flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl font-bold text-xs sm:text-sm text-white shadow-md transition-all ${
          uploadedImages.length === 0 || isProcessing
            ? 'bg-zinc-300 dark:bg-zinc-800 cursor-not-allowed text-zinc-500 dark:text-zinc-500 shadow-none'
            : 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 hover:shadow-lg active:scale-[0.99] cursor-pointer'
        }`}
      >
        {isProcessing ? (
          <RefreshCwIcon size={18} className="animate-spin" />
        ) : (
          <SparklesIcon size={18} />
        )}
        <span>
          {isProcessing
            ? processingStageText || 'AI 분석 및 GEO 최적화 중...'
            : 'AI GEO 상세페이지 자동 생성'}
        </span>
      </button>
    </div>
  );
}
