import { requireUserSession } from '@/lib/auth/require-admin';
import { SegmentPayload } from '@/types/ai';
import {
  SYSTEM_PROMPT,
  CREATIVE_SYSTEM_PROMPT,
  aiProviderFetch,
  buildCompositePrompt,
  buildCreativePassPrompt,
  cleanBase64,
  extractFinalClaudeText,
  handleAiRouteError,
  parseCreativePassResponse,
  parseExtractRequestBody,
  parseJsonResponse,
  resolveShouldDiagnose,
  runCreativePass,
} from '@/lib/ai/route-helpers';
import {
  CreativePassFields,
  ExtractedProductData,
  GeneratorMode,
} from '@/types/product';
import { NextRequest, NextResponse } from 'next/server';

const WEB_FETCH_MAX_USES = 2;
const WEB_FETCH_MAX_CONTENT_TOKENS = 30000;

/**
 * Restricts Claude's web_fetch tool to only the target URL's own domain -
 * mitigates the data-exfiltration risk Anthropic's docs call out for this
 * tool. Falls back to no restriction if the URL doesn't parse (defensive
 * only; assertSafePublicUrl already validated it upstream in the scraper).
 */
const safeHostname = (url: string): string | undefined => {
  try {
    return new URL(url).hostname;
  } catch {
    return undefined;
  }
};

// Raises the serverless function's own execution ceiling (e.g. Vercel) so
// adaptive-thinking + multi-image requests aren't cut off mid-request by the
// platform before our own AI_REQUEST_TIMEOUT_MS (300s) even gets to fire.
export const maxDuration = 310;

const requestClaude = async (
  apiKey: string,
  modelName: string = 'claude-sonnet-5',
  promptText: string = '',
  segments: SegmentPayload[] = [],
  targetUrl?: string,
  shouldDiagnose: boolean = false,
  mode?: GeneratorMode,
): Promise<ExtractedProductData> => {
  const cleanModel =
    (process.env.ANTHROPIC_MODEL || process.env.CLAUDE_MODEL)?.trim() ||
    modelName ||
    'claude-sonnet-5';
  const userContents: Array<{
    type: string;
    text?: string;
    source?: { type: string; media_type: string; data: string };
  }> = [];

  // Claude API allows 100 images/request (200k-context models), but requests
  // over 20 images trigger a stricter 2000px per-image dimension limit that
  // our chunks (up to 2500px tall) would violate and fail the whole request.
  const validSegments = segments.filter((s) => Boolean(s.base64)).slice(0, 20);
  for (const s of validSegments) {
    const { mimeType, data } = cleanBase64(s.base64 as string);
    userContents.push({
      type: 'image',
      source: {
        type: 'base64',
        media_type: mimeType,
        data,
      },
    });
  }

  userContents.push({
    type: 'text',
    text: promptText,
  });

  const tools = targetUrl
    ? [
        {
          type: 'web_fetch_20260318',
          name: 'web_fetch',
          max_uses: WEB_FETCH_MAX_USES,
          max_content_tokens: WEB_FETCH_MAX_CONTENT_TOKENS,
          ...(safeHostname(targetUrl)
            ? { allowed_domains: [safeHostname(targetUrl)] }
            : {}),
        },
      ]
    : undefined;

  const res = await aiProviderFetch('https://api.anthropic.com/v1/messages', {
    method: 'post',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: cleanModel,
      max_tokens: 16000,
      // Adaptive thinking is already on by default for claude-sonnet-5, but
      // effort is stated explicitly (not left to the API's default) and tiered
      // by request shape: 'high' only for AS-IS/TO-BE diagnosis requests,
      // which genuinely need deeper judgment (multi-source consistency
      // checks, GEO scoring, consumer-query simulation against an existing
      // page). Plain extraction/optimization requests use 'medium'. The
      // generous AI_REQUEST_TIMEOUT_MS (300s) exists specifically so 'high'
      // has room to finish instead of routinely hitting the ceiling.
      output_config: { effort: shouldDiagnose ? 'high' : 'medium' },
      // SYSTEM_PROMPT is identical on every request - cache it so repeat calls
      // only pay full input-token cost once per TTL window instead of every time.
      system: [
        {
          type: 'text',
          text: SYSTEM_PROMPT,
          cache_control: { type: 'ephemeral' },
        },
      ],
      messages: [{ role: 'user', content: userContents }],
      ...(tools ? { tools } : {}),
    }),
  });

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
    throw new Error(`Claude API error (${res.status}): ${cleanMessage}`);
  }

  const data = await res.json();
  const text = extractFinalClaudeText(data.content);
  return parseJsonResponse(text, mode);
};

/**
 * Second ("creative") pass - see runCreativePass in route-helpers.ts. No
 * images/tools, grounded purely in the first pass's own verified facts.
 * Deliberately does NOT set "temperature": claude-sonnet-5 is a
 * reasoning-effort model and a non-default temperature alongside
 * output_config.effort is an unverified/likely-breaking combination for this
 * model family - the two passes are differentiated by system prompt and
 * grounding scope only, never sampling temperature, for Claude specifically.
 */
const requestClaudeCreativePass = async (
  apiKey: string,
  modelName: string,
  promptText: string,
): Promise<CreativePassFields> => {
  const cleanModel =
    (process.env.ANTHROPIC_MODEL || process.env.CLAUDE_MODEL)?.trim() ||
    modelName ||
    'claude-sonnet-5';

  const res = await aiProviderFetch('https://api.anthropic.com/v1/messages', {
    method: 'post',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: cleanModel,
      max_tokens: 4000,
      output_config: { effort: 'medium' },
      system: [
        {
          type: 'text',
          text: CREATIVE_SYSTEM_PROMPT,
          cache_control: { type: 'ephemeral' },
        },
      ],
      messages: [{ role: 'user', content: [{ type: 'text', text: promptText }] }],
    }),
  });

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
    throw new Error(`Claude API error (${res.status}): ${cleanMessage}`);
  }

  const data = await res.json();
  const text = extractFinalClaudeText(data.content);
  return parseCreativePassResponse(text);
};

export async function POST(req: NextRequest) {
  if (!(await requireUserSession(req))) {
    return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  }
  try {
    const body = await req.json();
    const parsed = parseExtractRequestBody(body);

    const apiKey = (
      process.env.ANTHROPIC_API_KEY || process.env.CLAUDE_API_KEY
    )?.trim();
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            '서버에 ANTHROPIC_API_KEY(또는 CLAUDE_API_KEY) 환경변수가 설정되지 않았습니다. 루트 디렉터리의 .env 파일에 키를 입력해주세요.',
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

    const parsedResult = await requestClaude(
      apiKey,
      parsed.modelName || 'claude-sonnet-5',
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
        requestClaudeCreativePass(
          apiKey,
          parsed.modelName || 'claude-sonnet-5',
          buildCreativePassPrompt(parsedResult),
        ),
      'Anthropic Claude',
    );

    return NextResponse.json(finalResult);
  } catch (error) {
    const { error: errMessage, status } = handleAiRouteError(
      error,
      'Anthropic Claude',
    );
    return NextResponse.json({ error: errMessage }, { status });
  }
}
