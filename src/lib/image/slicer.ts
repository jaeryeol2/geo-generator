import { SegmentedImage } from '@/types/product';

export interface SliceOptions {
  maxChunkHeight?: number;
  overlapBuffer?: number;
}

const MAX_VLM_IMAGE_WIDTH = 1200;
const SEARCH_WINDOW_PX = 300;

const getSectionByIndex = (
  index: number,
  total: number,
): SegmentedImage['section'] => {
  if (index === 0) return 'hero';
  if (index === 1) return 'feature';
  if (index === total - 1) return 'notice';
  if (index === total - 2) return 'spec';
  return 'detail';
};

interface RowAnalysis {
  variance: number;
  isWhiteOrSolid: boolean;
}

const analyzeRow = (
  data: Uint8ClampedArray,
  relY: number,
  width: number,
  sampleStepX: number,
): RowAnalysis => {
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let count = 0;

  for (let x = 0; x < width; x += sampleStepX) {
    const offset = (relY * width + x) * 4;
    rSum += data[offset];
    gSum += data[offset + 1];
    bSum += data[offset + 2];
    count++;
  }

  const rAvg = rSum / count;
  const gAvg = gSum / count;
  const bAvg = bSum / count;

  let variance = 0;
  for (let x = 0; x < width; x += sampleStepX) {
    const offset = (relY * width + x) * 4;
    const dr = data[offset] - rAvg;
    const dg = data[offset + 1] - gAvg;
    const db = data[offset + 2] - bAvg;
    variance += dr * dr + dg * dg + db * db;
  }
  variance /= count;

  const isWhiteOrSolid =
    (rAvg > 240 && gAvg > 240 && bAvg > 240 && variance < 30) || variance < 12;

  return { variance, isWhiteOrSolid };
};

/**
 * Finds the optimal split Y-coordinate by detecting horizontal whitespace or solid background bands.
 */
const findOptimalSplitY = (
  img: HTMLImageElement,
  width: number,
  height: number,
  targetY: number,
  searchWindow: number = SEARCH_WINDOW_PX,
): number => {
  const startY = Math.max(0, targetY - searchWindow);
  const endY = Math.min(height - 1, targetY + searchWindow);
  const searchHeight = endY - startY;

  if (searchHeight <= 10) return targetY;

  try {
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = width;
    tempCanvas.height = searchHeight;
    const tempCtx = tempCanvas.getContext('2d', { willReadFrequently: true });
    if (!tempCtx) return targetY;

    tempCtx.drawImage(
      img,
      0,
      startY,
      width,
      searchHeight,
      0,
      0,
      width,
      searchHeight,
    );
    const imgData = tempCtx.getImageData(0, 0, width, searchHeight);
    const data = imgData.data;

    const sampleStepX = Math.max(1, Math.floor(width / 24));
    let bestY = targetY;
    let minRowVariance = Infinity;
    let longestBlankRun = 0;
    let currentBlankRun = 0;
    let blankRunCenter = targetY;

    for (let relY = 0; relY < searchHeight; relY++) {
      const { variance, isWhiteOrSolid } = analyzeRow(
        data,
        relY,
        width,
        sampleStepX,
      );

      if (isWhiteOrSolid) {
        currentBlankRun++;
        if (currentBlankRun > longestBlankRun) {
          longestBlankRun = currentBlankRun;
          blankRunCenter = startY + relY - Math.floor(currentBlankRun / 2);
        }
      } else {
        currentBlankRun = 0;
      }

      if (variance < minRowVariance) {
        minRowVariance = variance;
        bestY = startY + relY;
      }
    }

    tempCanvas.width = 0;
    tempCanvas.height = 0;

    return longestBlankRun >= 6 ? blankRunCenter : bestY;
  } catch {
    return targetY;
  }
};

const renderSliceCanvas = async (
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  currentY: number,
  chunkHeight: number,
): Promise<{ base64: string; blob: Blob | null }> => {
  canvas.height = chunkHeight;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, chunkHeight);
  ctx.drawImage(img, 0, currentY, width, chunkHeight, 0, 0, width, chunkHeight);

  // High-res Blob for client preview
  const blob = await new Promise<Blob | null>((res) =>
    canvas.toBlob(res, 'image/jpeg', 0.85),
  );

  // Lightweight downscaled Base64 payload for fast AI transmission
  let base64 = '';
  if (width > MAX_VLM_IMAGE_WIDTH) {
    const scale = MAX_VLM_IMAGE_WIDTH / width;
    const scaledHeight = Math.max(1, Math.round(chunkHeight * scale));
    const compCanvas = document.createElement('canvas');
    compCanvas.width = MAX_VLM_IMAGE_WIDTH;
    compCanvas.height = scaledHeight;
    const compCtx = compCanvas.getContext('2d', { alpha: false });
    if (compCtx) {
      compCtx.fillStyle = '#ffffff';
      compCtx.fillRect(0, 0, MAX_VLM_IMAGE_WIDTH, scaledHeight);
      compCtx.drawImage(canvas, 0, 0, MAX_VLM_IMAGE_WIDTH, scaledHeight);
      base64 = compCanvas.toDataURL('image/jpeg', 0.75);
      compCanvas.width = 0;
      compCanvas.height = 0;
    }
  }

  base64 ||= canvas.toDataURL('image/jpeg', 0.75);

  return { base64, blob };
};

/**
 * @pattern Pipeline Pattern / Slicing Strategy
 * @description Smart high-performance slicer for long e-commerce canvas detail images. Slices canvas with smart whitespace boundary detection and overlap buffers.
 */
export const sliceLongImage = async (
  file: File,
  options: SliceOptions = {},
): Promise<SegmentedImage[]> => {
  const maxChunkHeight = options.maxChunkHeight ?? 2400;
  const overlapBuffer = options.overlapBuffer ?? 200;

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = async () => {
      try {
        const { naturalWidth: width, naturalHeight: height } = img;

        const canvas = document.createElement('canvas');
        canvas.width = width;
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) {
          throw new Error('Canvas 2D context creation failed');
        }

        if (height <= maxChunkHeight) {
          const { base64, blob } = await renderSliceCanvas(
            canvas,
            ctx,
            img,
            width,
            0,
            height,
          );
          const finalUrl = blob ? URL.createObjectURL(blob) : objectUrl;
          if (blob) {
            URL.revokeObjectURL(objectUrl);
          }
          return resolve([
            {
              id: `slice-${Date.now()}-0`,
              url: finalUrl,
              originalName: file.name,
              section: 'hero',
              alt: `${file.name.replace(/\.[^/.]+$/, '')} 전체 상세 이미지`,
              width,
              height,
              base64,
            },
          ]);
        }

        const segments: SegmentedImage[] = [];
        let currentY = 0;
        let index = 0;
        const estimatedTotal = Math.max(
          1,
          Math.ceil(height / (maxChunkHeight - overlapBuffer)),
        );

        while (currentY < height) {
          const remainingHeight = height - currentY;
          let chunkHeight: number;

          if (remainingHeight <= maxChunkHeight) {
            chunkHeight = remainingHeight;
          } else {
            const targetSplitY = currentY + maxChunkHeight;
            const optimalSplitY = findOptimalSplitY(
              img,
              width,
              height,
              targetSplitY,
              SEARCH_WINDOW_PX,
            );
            chunkHeight = Math.max(600, optimalSplitY - currentY);
          }

          const { base64, blob } = await renderSliceCanvas(
            canvas,
            ctx,
            img,
            width,
            currentY,
            chunkHeight,
          );

          if (blob) {
            segments.push({
              id: `slice-${Date.now()}-${index}`,
              url: URL.createObjectURL(blob),
              originalName: `${file.name.replace(/\.[^/.]+$/, '')}_part_${index + 1}.jpg`,
              section: getSectionByIndex(index, estimatedTotal),
              alt: `${file.name.replace(/\.[^/.]+$/, '')} 상세 섹션 ${index + 1}`,
              width,
              height: chunkHeight,
              base64,
            });
          }

          if (currentY + chunkHeight >= height) break;
          // Advance with overlap buffer safety
          currentY += Math.max(200, chunkHeight - overlapBuffer);
          index++;
        }

        canvas.width = 0;
        canvas.height = 0;
        URL.revokeObjectURL(objectUrl);
        resolve(segments);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to load image for slicing'));
    };

    img.src = objectUrl;
  });
};

/**
 * Memory cleanup helper to revoke Blob URLs when discarded
 */
export const revokeSegmentUrls = (segments: SegmentedImage[]): void => {
  for (const seg of segments) {
    if (seg.url.startsWith('blob:')) {
      URL.revokeObjectURL(seg.url);
    }
  }
};
