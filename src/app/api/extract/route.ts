import { requireUserSession } from '@/lib/auth/require-admin';
import { internalApiFetch } from '@/lib/http/api-fetch';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  if (!(await requireUserSession(req))) {
    return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { providerId = 'gemini' } = body;

    const targetUrl = new URL(`/api/extract/${providerId}`, req.url);

    const response = await internalApiFetch(targetUrl.toString(), {
      method: 'post',
      // Provider routes check the session too - forward the caller's cookie.
      headers: {
        'Content-Type': 'application/json',
        cookie: req.headers.get('cookie') ?? '',
      },
      body: JSON.stringify(body),
    });

    const data = await response.json();
    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    const errMessage =
      error instanceof Error
        ? error.message
        : 'AI 분석 요청 처리 중 오류가 발생했습니다.';
    return NextResponse.json({ error: errMessage }, { status: 500 });
  }
}
