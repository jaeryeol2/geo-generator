import { requireUserSession } from '@/lib/auth/require-admin';
import {
  aiProviderFetch,
  buildCompositePrompt,
  buildCreativePassPrompt,
  cleanBase64,
  CREATIVE_SYSTEM_PROMPT,
  CREATIVE_TEMPERATURE,
  extractFinalGeminiText,
  FACT_EXTRACTION_TEMPERATURE,
  handleAiRouteError,
  parseCreativePassResponse,
  parseExtractRequestBody,
  parseJsonResponse,
  resolveShouldDiagnose,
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
import { RetryContext, RetryStrategyObject } from 'app-fetch';

// Raises the serverless function's own execution ceiling (e.g. Vercel) so
// thinking-enabled + multi-image requests aren't cut off mid-request by the
// platform before our own AI_REQUEST_TIMEOUT_MS (300s) even gets to fire.
export const maxDuration = 310;

/**
 * @pattern Strategy Pattern
 * @description Plugs into appFetch's built-in retry Strategy Pattern: retry
 * once (context.attempt is 1-indexed per completed attempt) only on 503
 * (high-demand) or 429 (rate limit), with a fixed 1.2s backoff.
 */
const shouldRetryGemini = (context: RetryContext): boolean => {
  if (context.attempt >= 2) return false;
  const status = context.response?.status;
  return status === 503 || status === 429;
};

const GEMINI_RETRY_STRATEGY: RetryStrategyObject = {
  shouldRetry: shouldRetryGemini,
  getDelay: () => 1200,
};

const callGeminiApi = async (
  model: string,
  apiKey: string,
  parts: Array<Record<string, unknown>>,
  systemInstructionText?: string,
  targetUrl?: string,
  shouldDiagnose: boolean = false,
  temperature: number = FACT_EXTRACTION_TEMPERATURE,
  mode?: GeneratorMode,
): Promise<ExtractedProductData> => {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  // Empirically verified (2026-08-31 live test): combining a forced
  // `responseMimeType: 'application/json'` with the `urlContext` tool makes
  // the API hang indefinitely (no response within 100s+, not even an error) -
  // undocumented incompatibility, not a rate limit (503s return immediately).
  // Dropping responseMimeType when the tool is enabled and relying on the
  // SYSTEM_PROMPT's own "respond ONLY with valid JSON" instruction + the
  // brace-matching fallback in parseJsonResponse() fixes it (verified: same
  // request returns valid JSON text in ~20-30s once responseMimeType is gone).
  const usesUrlTool = Boolean(targetUrl);

  const requestBody: Record<string, unknown> = {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      ...(usesUrlTool ? {} : { responseMimeType: 'application/json' }),
      temperature,
      // A fixed, tiered budget instead of -1 (fully dynamic/unbounded
      // thinking). This task mixes cheap literal extraction with harder
      // judgment work (multi-source consistency checks, AS-IS/TO-BE
      // diagnosis, GEO scoring, consumer-query simulation), so thinking
      // shouldn't be disabled - but leaving it uncapped let occasional hard
      // cases think well past our own AI_REQUEST_TIMEOUT_MS (300s) with no
      // ceiling. Diagnosis requests get a larger budget for that deeper
      // judgment work; plain extraction/optimization requests get a smaller
      // one. The generous timeout exists specifically so the larger budget
      // has room to finish instead of routinely hitting the ceiling.
      thinkingConfig: {
        thinkingBudget: shouldDiagnose ? 16000 : 8000,
      },
    },
  };

  if (systemInstructionText) {
    requestBody.systemInstruction = {
      parts: [{ text: systemInstructionText }],
    };
  }

  if (usesUrlTool) {
    requestBody.tools = [{ urlContext: {} }];
  }

  const res = await aiProviderFetch(url, {
    method: 'post',
    headers: {
      'Content-Type': 'application/json',
      'X-goog-api-key': apiKey,
    },
    body: JSON.stringify(requestBody),
    retryStrategy: GEMINI_RETRY_STRATEGY,
  });

  if (res.ok) {
    const data = await res.json();
    const text = extractFinalGeminiText(data.candidates?.[0]?.content?.parts);
    return parseJsonResponse(text, mode);
  }

  let errorText = await res.text();
  try {
    const parsed = JSON.parse(errorText);
    if (parsed.error?.message) {
      errorText = parsed.error.message;
    }
  } catch {
    // keep raw string
  }

  throw new Error(`[${model}] HTTP ${res.status}: ${errorText}`);
};

const requestGemini = async (
  apiKey: string,
  modelName: string = 'gemini-3.8-flash',
  promptText: string = '',
  segments: SegmentPayload[] = [],
  targetUrl?: string,
  shouldDiagnose: boolean = false,
  mode?: GeneratorMode,
): Promise<ExtractedProductData> => {
  const imageParts = segments
    .filter((s) => Boolean(s.base64))
    .map((s) => {
      const { mimeType, data } = cleanBase64(s.base64 as string);
      return { inlineData: { mimeType, data } };
    });

  const parts = [{ text: promptText }, ...imageParts];
  const targetModel =
    process.env.GEMINI_MODEL?.trim() || modelName || 'gemini-3.8-flash';

  return callGeminiApi(
    targetModel,
    apiKey,
    parts,
    SYSTEM_PROMPT,
    targetUrl,
    shouldDiagnose,
    FACT_EXTRACTION_TEMPERATURE,
    mode,
  );
};

/**
 * Second ("creative") pass - see runCreativePass in route-helpers.ts. No
 * images/urlContext tool, so responseMimeType:'application/json' is always
 * safe here (the hang bug documented above only affects urlContext).
 */
const requestGeminiCreativePass = async (
  apiKey: string,
  modelName: string,
  promptText: string,
): Promise<CreativePassFields> => {
  const targetModel =
    process.env.GEMINI_MODEL?.trim() || modelName || 'gemini-3.8-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent`;

  const res = await aiProviderFetch(url, {
    method: 'post',
    headers: {
      'Content-Type': 'application/json',
      'X-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: promptText }] }],
      systemInstruction: { parts: [{ text: CREATIVE_SYSTEM_PROMPT }] },
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: CREATIVE_TEMPERATURE,
        thinkingConfig: { thinkingBudget: 8000 },
      },
    }),
    retryStrategy: GEMINI_RETRY_STRATEGY,
  });

  if (!res.ok) {
    let errorText = await res.text();
    try {
      const parsedErr = JSON.parse(errorText);
      if (parsedErr.error?.message) {
        errorText = parsedErr.error.message;
      }
    } catch {
      // keep raw string
    }
    throw new Error(`[${targetModel}] HTTP ${res.status}: ${errorText}`);
  }

  const data = await res.json();
  const text = extractFinalGeminiText(data.candidates?.[0]?.content?.parts);
  return parseCreativePassResponse(text);
};

export async function POST(req: NextRequest) {
  if (!(await requireUserSession(req))) {
    return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  }
  try {
    const body = await req.json();
    const parsed = parseExtractRequestBody(body);

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            '서버에 GEMINI_API_KEY 환경변수가 설정되지 않았습니다. 루트 디렉터리의 .env 파일에 GEMINI_API_KEY를 입력해주세요.',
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
      supportsDirectUrlFetch: true,
      mode: parsed.mode,
      domainBlockSchema: parsed.domainBlockSchema,
    });
    const shouldDiagnose = resolveShouldDiagnose(parsed.mode, Boolean(parsed.finalTargetUrl));

    const parsedResult = await requestGemini(
      apiKey,
      parsed.modelName || 'gemini-3.8-flash',
      promptText,
      parsed.segments || [],
      parsed.finalTargetUrl,
      shouldDiagnose,
      parsed.mode,
    );

    parsedResult.id ||= `prod-${Date.now()}`;
    parsedResult.originalImages = (parsed.segments || []).map(
      (s: { url?: string }) => s.url || '',
    );

    const finalResult = await runCreativePass(
      parsedResult,
      () =>
        requestGeminiCreativePass(
          apiKey,
          parsed.modelName || 'gemini-3.8-flash',
          buildCreativePassPrompt(parsedResult),
        ),
      'Google Gemini',
    );

    return NextResponse.json(finalResult);
  } catch (error) {
    const { error: errMessage, status } = handleAiRouteError(
      error,
      'Google Gemini',
    );
    return NextResponse.json({ error: errMessage }, { status });
  }
}
