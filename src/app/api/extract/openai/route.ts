import { requireUserSession } from '@/lib/auth/require-admin';
import {
  SYSTEM_PROMPT,
  CREATIVE_SYSTEM_PROMPT,
  FACT_EXTRACTION_TEMPERATURE,
  CREATIVE_TEMPERATURE,
  aiProviderFetch,
  buildCompositePrompt,
  buildCreativePassPrompt,
  handleAiRouteError,
  parseCreativePassResponse,
  parseExtractRequestBody,
  parseJsonResponse,
  runCreativePass,
} from '@/lib/ai/route-helpers';
import { SegmentPayload } from '@/types/ai';
import {
  CreativePassFields,
  ExtractedProductData,
  GeneratorMode,
} from '@/types/product';
import { NextRequest, NextResponse } from 'next/server';

// Raises the serverless function's own execution ceiling (e.g. Vercel) so
// large multi-image requests aren't cut off mid-request by the platform
// before our own AI_REQUEST_TIMEOUT_MS (300s) even gets to fire.
export const maxDuration = 310;

const requestOpenAI = async (
  apiKey: string,
  modelName: string = 'gpt-4o',
  promptText: string = '',
  segments: SegmentPayload[] = [],
  mode?: GeneratorMode,
): Promise<ExtractedProductData> => {
  const cleanModel = process.env.OPENAI_MODEL?.trim() || modelName || 'gpt-5.6';
  const userContents: Array<{
    type: string;
    text?: string;
    image_url?: { url: string };
  }> = [
    {
      type: 'text',
      text: promptText,
    },
  ];

  const validSegments = segments.filter((s) => Boolean(s.base64));
  for (const s of validSegments) {
    userContents.push({
      type: 'image_url',
      image_url: { url: s.base64 as string },
    });
  }

  const res = await aiProviderFetch(
    'https://api.openai.com/v1/chat/completions',
    {
      method: 'post',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: cleanModel,
        response_format: { type: 'json_object' },
        temperature: FACT_EXTRACTION_TEMPERATURE,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userContents },
        ],
      }),
    },
  );

  if (!res.ok) {
    const errorText = await res.text();
    let cleanMessage = errorText;
    try {
      const parsed = JSON.parse(errorText);
      if (parsed.error?.message) {
        cleanMessage = parsed.error.message;
      }
    } catch {
      // keep raw string
    }
    throw new Error(`OpenAI API error (${res.status}): ${cleanMessage}`);
  }

  const data = await res.json();
  const text = data.choices?.[0]?.message?.content || '{}';
  return parseJsonResponse(text, mode);
};

/**
 * Second ("creative") pass - see runCreativePass in route-helpers.ts. Text-only
 * (no images), higher temperature, grounded purely in the first pass's own
 * verified facts.
 */
const requestOpenAICreativePass = async (
  apiKey: string,
  modelName: string,
  promptText: string,
): Promise<CreativePassFields> => {
  const cleanModel = process.env.OPENAI_MODEL?.trim() || modelName || 'gpt-5.6';

  const res = await aiProviderFetch(
    'https://api.openai.com/v1/chat/completions',
    {
      method: 'post',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: cleanModel,
        response_format: { type: 'json_object' },
        temperature: CREATIVE_TEMPERATURE,
        messages: [
          { role: 'system', content: CREATIVE_SYSTEM_PROMPT },
          { role: 'user', content: promptText },
        ],
      }),
    },
  );

  if (!res.ok) {
    const errorText = await res.text();
    let cleanMessage = errorText;
    try {
      const parsed = JSON.parse(errorText);
      if (parsed.error?.message) {
        cleanMessage = parsed.error.message;
      }
    } catch {
      // keep raw string
    }
    throw new Error(`OpenAI API error (${res.status}): ${cleanMessage}`);
  }

  const data = await res.json();
  const text = data.choices?.[0]?.message?.content || '{}';
  return parseCreativePassResponse(text);
};

export async function POST(req: NextRequest) {
  if (!(await requireUserSession(req))) {
    return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  }
  try {
    const body = await req.json();
    const parsed = parseExtractRequestBody(body);

    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            '서버에 OPENAI_API_KEY 환경변수가 설정되지 않았습니다. 루트 디렉터리의 .env 파일에 OPENAI_API_KEY를 입력해주세요.',
        },
        { status: 400 },
      );
    }

    const promptText = buildCompositePrompt({
      hasImages: parsed.hasImages,
      targetUrl: parsed.finalTargetUrl,
      scrapedUrlContent: parsed.scrapedUrlContent,
      manualProductInfo: parsed.manualProductInfo,
      publishingDom: parsed.publishingDom,
      mode: parsed.mode,
      domainBlockSchema: parsed.domainBlockSchema,
    });

    const parsedResult = await requestOpenAI(
      apiKey,
      parsed.modelName || 'gpt-5.6',
      promptText,
      parsed.segments || [],
      parsed.mode,
    );
    parsedResult.id ||= `prod-${Date.now()}`;
    parsedResult.originalImages = (parsed.segments || []).map(
      (s: { url?: string }) => s.url || '',
    );

    const finalResult = await runCreativePass(
      parsedResult,
      () =>
        requestOpenAICreativePass(
          apiKey,
          parsed.modelName || 'gpt-5.6',
          buildCreativePassPrompt(parsedResult),
        ),
      'OpenAI ChatGPT',
    );

    return NextResponse.json(finalResult);
  } catch (error) {
    const { error: errMessage, status } = handleAiRouteError(
      error,
      'OpenAI ChatGPT',
    );
    return NextResponse.json({ error: errMessage }, { status });
  }
}
