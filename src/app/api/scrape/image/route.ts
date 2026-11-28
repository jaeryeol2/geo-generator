import { requireUserSession } from '@/lib/auth/require-admin';
import { fetchPublicImage, ImageFetchError } from '@/lib/scraper/image-fetch';
import { SsrfBlockedError } from '@/lib/scraper/ssrf-guard';
import { NextRequest, NextResponse } from 'next/server';

/**
 * Same-origin image proxy for importing a scraped page's detail images into
 * the upload list - the browser can't read cross-origin image bytes for the
 * canvas slicer itself (CORS).
 */
export async function POST(req: NextRequest) {
  if (!(await requireUserSession(req))) {
    return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  }
  try {
    const { url, referer } = await req.json();
    if (!url || typeof url !== 'string') {
      return NextResponse.json({ error: '이미지 URL이 필요합니다.' }, { status: 400 });
    }

    const image = await fetchPublicImage(
      url,
      typeof referer === 'string' ? referer : undefined,
    );
    return new NextResponse(image.body, {
      headers: {
        'Content-Type': image.contentType,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    const known =
      error instanceof ImageFetchError || error instanceof SsrfBlockedError;
    return NextResponse.json(
      { error: known ? error.message : '이미지를 가져오지 못했습니다.' },
      { status: known ? 422 : 500 },
    );
  }
}
