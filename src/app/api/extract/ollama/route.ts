import { requireUserSession } from '@/lib/auth/require-admin';
import {
  aiProviderFetch,
  buildCompositePrompt,
  buildCreativePassPrompt,
  cleanBase64,
  CREATIVE_SYSTEM_PROMPT,
  CREATIVE_TEMPERATURE,
  FACT_EXTRACTION_TEMPERATURE,
  handleAiRouteError,
  parseCreativePassResponse,
  parseExtractRequestBody,
  parseJsonResponse,
  runCreativePass,
  SYSTEM_PROMPT,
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

const requestOllama = async (
  customEndpoint: string = 'http://localhost:11434',
  modelName: string = 'llama3.2-vision',
  promptText: string = '',
  segments: SegmentPayload[] = [],
  mode?: GeneratorMode,
): Promise<ExtractedProductData> => {
  const cleanModel =
    process.env.OLLAMA_MODEL?.trim() || modelName || 'llama3.2-vision';
  // No vendor-published image-count limit for local Ollama vision models;
  // 8 is a practical ceiling to limit local context/latency load.
  const images = segments
    .filter((s) => Boolean(s.base64))
    .slice(0, 8)
    .map((s) => cleanBase64(s.base64 as string).data);

  const res = await aiProviderFetch(`${customEndpoint}/api/generate`, {
    method: 'post',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: cleanModel,
      prompt: `${SYSTEM_PROMPT}\n\n${promptText}`,
      images,
      format: 'json',
      stream: false,
      options: { temperature: FACT_EXTRACTION_TEMPERATURE },
    }),
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Ollama API error (${res.status}): ${errorText}`);
  }

  const data = await res.json();
  return parseJsonResponse(data.response || '{}', mode);
};

/**
 * Second ("creative") pass - see runCreativePass in route-helpers.ts. No
 * images, higher temperature, grounded purely in the first pass's own
 * verified facts.
 */
const requestOllamaCreativePass = async (
  customEndpoint: string,
  modelName: string,
  promptText: string,
): Promise<CreativePassFields> => {
  const cleanModel =
    process.env.OLLAMA_MODEL?.trim() || modelName || 'llama3.2-vision';

  const res = await aiProviderFetch(`${customEndpoint}/api/generate`, {
    method: 'post',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: cleanModel,
      prompt: `${CREATIVE_SYSTEM_PROMPT}\n\n${promptText}`,
      format: 'json',
      stream: false,
      options: { temperature: CREATIVE_TEMPERATURE },
    }),
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Ollama API error (${res.status}): ${errorText}`);
  }

  const data = await res.json();
  return parseCreativePassResponse(data.response || '{}');
};

export async function POST(req: NextRequest) {
  if (!(await requireUserSession(req))) {
    return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  }
  try {
    const body = await req.json();
    const parsed = parseExtractRequestBody(body);

    const endpoint = (
      process.env.OLLAMA_ENDPOINT || 'http://localhost:11434'
    ).trim();

    const promptText = buildCompositePrompt({
      hasImages: parsed.hasImages,
      targetUrl: parsed.finalTargetUrl,
      scrapedUrlContent: parsed.scrapedUrlContent,
      manualProductInfo: parsed.manualProductInfo,
      publishingDom: parsed.publishingDom,
      mode: parsed.mode,
      domainBlockSchema: parsed.domainBlockSchema,
    });

    const parsedResult = await requestOllama(
      endpoint,
      parsed.modelName || 'llama3.2-vision',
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
        requestOllamaCreativePass(
          endpoint,
          parsed.modelName || 'llama3.2-vision',
          buildCreativePassPrompt(parsedResult),
        ),
      'Local Ollama',
    );

    return NextResponse.json(finalResult);
  } catch (error) {
    const { error: errMessage, status } = handleAiRouteError(
      error,
      'Local Ollama',
    );
    return NextResponse.json({ error: errMessage }, { status });
  }
}
