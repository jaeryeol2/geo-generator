import { appFetch } from 'app-fetch';
import { assertSafePublicUrl } from './ssrf-guard';
import { TOOL_FETCH_USER_AGENT } from './tool-identity';

const MAX_REDIRECTS = 5;
const IMAGE_FETCH_TIMEOUT_MS = 10000;
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

export class ImageFetchError extends Error {}

export interface FetchedImage {
  contentType: string;
  body: ArrayBuffer;
}

/**
 * Raster types only - SVG is excluded because it would be served back from
 * this app's own origin, where an SVG can carry script.
 */
export const isAllowedImageContentType = (contentType: string): boolean => {
  const ct = contentType.toLowerCase();
  return ct.startsWith('image/') && !ct.startsWith('image/svg');
};

/**
 * Downloads one public image for the client's "import detail images" step
 * (/api/scrape/image). Same SSRF discipline as the page scraper's fetch path:
 * every redirect hop is re-validated, since a public URL can redirect to an
 * internal address. `referer` is the product page - image CDNs commonly
 * refuse hotlinks without it.
 */
export const fetchPublicImage = async (
  imageUrl: string,
  referer: string | undefined,
): Promise<FetchedImage> => {
  let currentUrl = imageUrl;
  const headers: Record<string, string> = {
    'User-Agent': TOOL_FETCH_USER_AGENT,
    Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8',
  };
  if (referer && /^https?:\/\//.test(referer)) headers.Referer = referer;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertSafePublicUrl(currentUrl);

    const res = await appFetch(currentUrl, {
      timeout: IMAGE_FETCH_TIMEOUT_MS,
      headers,
      redirect: 'manual',
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) break;
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }

    return readImageResponse(res);
  }

  throw new ImageFetchError('이미지 리다이렉트가 너무 많습니다.');
};

/** Validates a final (non-redirect) response and reads its body within the size cap. */
const readImageResponse = async (
  res: Awaited<ReturnType<typeof appFetch>>,
): Promise<FetchedImage> => {
  if (!res.ok) throw new ImageFetchError(`이미지 응답 HTTP ${res.status}`);

  const contentType = res.headers.get('content-type') || '';
  if (!isAllowedImageContentType(contentType)) {
    throw new ImageFetchError('이미지 형식이 아닌 응답입니다.');
  }
  if (Number(res.headers.get('content-length')) > MAX_IMAGE_BYTES) {
    throw new ImageFetchError('이미지 용량이 너무 큽니다.');
  }

  const body = await res.arrayBuffer();
  if (body.byteLength > MAX_IMAGE_BYTES) {
    throw new ImageFetchError('이미지 용량이 너무 큽니다.');
  }
  return { contentType, body };
};
