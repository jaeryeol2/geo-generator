import { ScrapeAttemptResult } from '@/lib/diagnostic/diagnostic-helpers';
import { internalApiFetch } from '@/lib/http/api-fetch';
import { sliceLongImage, SliceOptions } from '@/lib/image/slicer';
import {
  SegmentedImage,
  UploadedImageItem,
  VLMProviderConfig,
  VLMProviderId,
} from '@/types/product';

/** Mirrors the per-route caps: claude/route.ts `.slice(0, 20)`, ollama/route.ts `.slice(0, 8)`. */
const ENGINE_IMAGE_LIMITS: Partial<Record<VLMProviderId, number>> = {
  claude: 20,
  ollama: 8,
};

/** Confirm text when sliced segments exceed what the engine reads, else null. */
export const getImageLimitWarning = (
  providerId: VLMProviderId,
  segmentCount: number,
): string | null => {
  const limit = ENGINE_IMAGE_LIMITS[providerId];
  if (!limit || segmentCount <= limit) return null;
  return `${providerId.toUpperCase()}는 이미지 ${limit}장까지만 읽습니다. 지금 이미지는 분할 후 ${segmentCount}장이라 뒤쪽 ${segmentCount - limit}장(보통 고시정보·하단 스펙)은 빠집니다.\n\n그대로 진행할까요? (취소 후 이미지를 줄이거나 Gemini·OpenAI로 바꾸면 전부 읽습니다)`;
};

export const sliceUploadedImages = async (
  images: UploadedImageItem[],
): Promise<SegmentedImage[]> => {
  const sliceOptions: SliceOptions = {
    maxChunkHeight: 2500,
    overlapBuffer: 200,
  };
  const segments: SegmentedImage[] = [];
  for (const item of images) {
    const slices = await sliceLongImage(item.file, sliceOptions);
    segments.push(...slices);
  }
  return segments;
};

export const scrapeUrlIfNeeded = async (
  url: string,
  currentScrapedText: string,
  config?: VLMProviderConfig,
): Promise<ScrapeAttemptResult> => {
  if (!url.trim()) return { text: '' };
  if (currentScrapedText) return { text: currentScrapedText };
  try {
    const scrapeRes = await internalApiFetch('/api/scrape', {
      method: 'post',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url,
        providerId: config?.providerId,
      }),
    });
    const scrapeData = await scrapeRes.json().catch(() => ({}));
    if (scrapeRes.ok && scrapeData.extractedText) {
      return { text: scrapeData.extractedText };
    }
    return {
      text: '',
      error:
        scrapeData.error ||
        '해당 쇼핑몰의 보안 정책으로 웹페이지 본문 수집이 제한되었습니다.',
      solution: scrapeData.solution,
      technicalError: scrapeData.technicalError,
    };
  } catch (e) {
    const msg =
      e instanceof Error ? e.message : 'URL 자동 스크래핑 연결에 실패했습니다.';
    return { text: '', error: msg, technicalError: msg };
  }
};

export const prepareSegments = async (
  images: UploadedImageItem[],
  onStageChange: (stage: string) => void,
): Promise<{ segments: SegmentedImage[] | null; error?: string }> => {
  if (images.length === 0) return { segments: [] };
  onStageChange('고화질 이미지 스마트 분할 중...');
  try {
    const segments = await sliceUploadedImages(images);
    return { segments };
  } catch (err) {
    console.error('Image Slicing Error:', err);
    const msg =
      err instanceof Error
        ? err.message
        : '이미지 분할 처리 중 오류가 발생했습니다.';
    return { segments: null, error: msg };
  }
};

export const resolveScrapedContent = async (
  hasUrl: boolean,
  targetUrl: string,
  currentScraped: string,
  onStageChange: (stage: string) => void,
  config?: VLMProviderConfig,
): Promise<ScrapeAttemptResult> => {
  if (!hasUrl) return { text: '' };
  if (currentScraped) return { text: currentScraped };
  onStageChange(
    '웹페이지 팩트 스크래핑 중... (사이트 응답 속도에 따라 최대 30초 이상 소요될 수 있습니다)',
  );
  return scrapeUrlIfNeeded(targetUrl, currentScraped, config);
};
