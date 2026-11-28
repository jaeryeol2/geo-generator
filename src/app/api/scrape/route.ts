import { requireUserSession } from '@/lib/auth/require-admin';
import { diagnoseScrapeFailure } from '@/lib/ai/diagnose';
import {
  BOT_BLOCKED_SOLUTION,
  scrapeProductUrl,
  type ScrapeResult,
} from '@/lib/scraper/url-scraper';
import { NextRequest, NextResponse } from 'next/server';

// Raises the serverless function's own execution ceiling (e.g. Vercel) - a
// slow SPA render plus redirect retries can legitimately approach the
// platform's default limit before this route handler returns.
export const maxDuration = 120;

const failureResponse = async (
  result: ScrapeResult,
  url: string,
  providerId: string | undefined,
): Promise<NextResponse> => {
  // Anti-bot refusal: the cause is known and the fix is a static hint, so
  // no AI round trip (it also used to override the UI's guidance text).
  if (result.blocked) {
    return NextResponse.json(
      {
        error: result.error,
        solution: BOT_BLOCKED_SOLUTION,
        technicalError: result.error,
        blocked: true,
      },
      { status: 422 },
    );
  }
  const diagnosis = await diagnoseScrapeFailure({
    url,
    error: result.error,
    rawTitle: result.title,
    rawHtmlSnippet: result.extractedHtml,
    providerId,
  });
  return NextResponse.json(
    {
      error: diagnosis.friendlyMessage,
      solution: diagnosis.solution,
      technicalError: result.error,
    },
    { status: 422 },
  );
};

export async function POST(req: NextRequest) {
  if (!(await requireUserSession(req))) {
    return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  }
  try {
    const body = await req.json();
    const { url, providerId } = body;
    const pageUrl = typeof url === 'string' ? url.trim() : '';

    if (!pageUrl) {
      return NextResponse.json(
        { error: '유효한 URL을 입력해주세요.' },
        { status: 400 },
      );
    }

    const result = await scrapeProductUrl(pageUrl);
    if (!result.success) {
      return failureResponse(
        result,
        pageUrl,
        typeof providerId === 'string' ? providerId : undefined,
      );
    }

    return NextResponse.json(result);
  } catch (error) {
    const errMessage =
      error instanceof Error ? error.message : 'URL 스크래핑 처리 중 오류 발생';
    return NextResponse.json({ error: errMessage }, { status: 500 });
  }
}
