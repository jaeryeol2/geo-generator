import { requireUserSession } from '@/lib/auth/require-admin';
import {
  aiProviderFetch,
  extractFinalClaudeText,
  extractFinalGeminiText,
  handleAiRouteError,
  parseJsonResponse,
} from '@/lib/ai/route-helpers';
import { calculateGeoScore } from '@/lib/geo/scorer';
import {
  ExtractedProductData,
  GeoAiAudit,
  GeoAiSimulationScenario,
  GeoScore,
  VLMProviderId,
} from '@/types/product';
import { NextRequest, NextResponse } from 'next/server';

export const maxDuration = 60;

const VALID_PROVIDER_IDS: ReadonlySet<VLMProviderId> = new Set([
  'gemini',
  'openai',
  'claude',
  'ollama',
]);

interface ReevaluationResult {
  geoScore?: GeoScore;
  simulatedScenarios?: GeoAiSimulationScenario[];
  geoAudit?: GeoAiAudit;
}

// geoAudit (AS-IS/TO-BE diagnosis) only ever existed on data generated in
// diagnose mode with a URL - see the `geoAudit` schema invariant in
// product-schema.md. Re-evaluation must never introduce it where the
// original extraction never populated it, so the AI is only asked to
// re-diagnose when the edited data already carries a geoAudit.
const buildReevaluationPrompt = (productData: ExtractedProductData): string => {
  const shouldReaudit = Boolean(productData.geoAudit);

  return `You are a Principal E-Commerce AI Architect.
Evaluate the following edited product data and return updated GEO 5-tier scores${
    shouldReaudit ? ', an updated AS-IS/TO-BE citation audit,' : ''
  } and realistic consumer scenarios in JSON:

Product Data:
${JSON.stringify(productData, null, 2)}

Output JSON schema (respond ONLY with valid JSON):
{
  "geoScore": {
    "totalScore": 94,
    "grade": "S",
    "breakdown": {
      "technicalSpecScore": 25,
      "verifiedBenchmarkScore": 23,
      "intentQnaScore": 19,
      "comparativeScore": 13,
      "machineReadabilityScore": 14
    },
    "suggestions": ["구체적인 AI 최적화 제안 1-2개"]
  },
  "simulatedScenarios": [
    {
      "intent": "맞춤 추천 / 비교",
      "userQuery": "실제 소비자가 상황/고민 기반으로 묻는 자연스러운 질문",
      "productRecommendation": "조건에 부합하는 제품으로 [상품명]을(를) 추천합니다.",
      "sourceBlockTitle": "제품 상세 기술 규격 & 데이터시트",
      "keyGroundingFacts": [{ "label": "항목", "value": "값" }],
      "aiSummaryAnswer": "정형화된 기술 데이터시트 기준 추천 소견"
    }
  ]${
    shouldReaudit
      ? `,
  "geoAudit": {
    "asIsDiagnosis": "수정 후 데이터 기준 AS-IS 인용 실패 원인 (웹개발 용어 금지)",
    "asIsIssues": ["기존 페이지 시맨틱 규격표 부재", "검색엔진 인덱싱 제한"],
    "aiExpectedQuote": "구조화 시맨틱 데이터 적용 시 AI 검색엔진 핵심 팩트 정답 인용 가능"
  }`
      : ''
  }
}`;
};

const requestGemini = async (
  apiKey: string,
  promptText: string,
): Promise<ReevaluationResult> => {
  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-3.8-flash';
  const res = await aiProviderFetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: 'post',
      headers: {
        'Content-Type': 'application/json',
        'X-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: promptText }] }],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    },
  );
  if (!res.ok) {
    throw new Error(`Gemini API error (${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  const text = extractFinalGeminiText(data.candidates?.[0]?.content?.parts);
  const parsed = parseJsonResponse(text);
  return {
    geoScore: parsed.geoScore,
    simulatedScenarios: parsed.simulatedScenarios,
    geoAudit: parsed.geoAudit,
  };
};

const requestOpenAI = async (
  apiKey: string,
  promptText: string,
): Promise<ReevaluationResult> => {
  const model = process.env.OPENAI_MODEL?.trim() || 'gpt-5.6';
  const res = await aiProviderFetch(
    'https://api.openai.com/v1/chat/completions',
    {
      method: 'post',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        response_format: { type: 'json_object' },
        messages: [{ role: 'user', content: promptText }],
      }),
    },
  );
  if (!res.ok) {
    throw new Error(`OpenAI API error (${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  const text = data.choices?.[0]?.message?.content || '{}';
  const parsed = parseJsonResponse(text);
  return {
    geoScore: parsed.geoScore,
    simulatedScenarios: parsed.simulatedScenarios,
    geoAudit: parsed.geoAudit,
  };
};

const requestClaude = async (
  apiKey: string,
  promptText: string,
): Promise<ReevaluationResult> => {
  const model =
    (process.env.ANTHROPIC_MODEL || process.env.CLAUDE_MODEL)?.trim() ||
    'claude-sonnet-5';
  const res = await aiProviderFetch('https://api.anthropic.com/v1/messages', {
    method: 'post',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model,
      max_tokens: 4000,
      messages: [{ role: 'user', content: promptText }],
    }),
  });
  if (!res.ok) {
    throw new Error(`Claude API error (${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  const text = extractFinalClaudeText(data.content);
  const parsed = parseJsonResponse(text);
  return {
    geoScore: parsed.geoScore,
    simulatedScenarios: parsed.simulatedScenarios,
    geoAudit: parsed.geoAudit,
  };
};

const requestOllama = async (promptText: string): Promise<ReevaluationResult> => {
  const endpoint = (process.env.OLLAMA_ENDPOINT || 'http://localhost:11434').trim();
  const model = process.env.OLLAMA_MODEL?.trim() || 'llama3.2-vision';
  const res = await aiProviderFetch(`${endpoint}/api/generate`, {
    method: 'post',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt: promptText,
      format: 'json',
      stream: false,
    }),
  });
  if (!res.ok) {
    throw new Error(`Ollama API error (${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  const parsed = parseJsonResponse(data.response || '{}');
  return {
    geoScore: parsed.geoScore,
    simulatedScenarios: parsed.simulatedScenarios,
    geoAudit: parsed.geoAudit,
  };
};

export async function POST(req: NextRequest) {
  if (!(await requireUserSession(req))) {
    return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  }
  const body = await req.json();
  const providerLabels: Record<VLMProviderId, string> = {
    gemini: 'Google Gemini',
    openai: 'OpenAI ChatGPT',
    claude: 'Anthropic Claude',
    ollama: 'Local Ollama',
  };
  const provider: VLMProviderId = VALID_PROVIDER_IDS.has(body.provider)
    ? body.provider
    : 'gemini';

  try {
    const productData: ExtractedProductData = body.productData;
    if (!productData) {
      return NextResponse.json(
        { error: 'Product data is required' },
        { status: 400 },
      );
    }

    const promptText = buildReevaluationPrompt(productData);

    let result: ReevaluationResult;
    switch (provider) {
      case 'openai': {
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
        result = await requestOpenAI(apiKey, promptText);
        break;
      }
      case 'claude': {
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
        result = await requestClaude(apiKey, promptText);
        break;
      }
      case 'ollama':
        result = await requestOllama(promptText);
        break;
      case 'gemini':
      default: {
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
        result = await requestGemini(apiKey, promptText);
        break;
      }
    }

    return NextResponse.json({
      geoScore: result.geoScore || calculateGeoScore(productData),
      simulatedScenarios: result.simulatedScenarios || productData.simulatedScenarios,
      // Invariant: never introduce geoAudit where the original data never had
      // one (optimize mode / no URL) - only ever refresh an existing one.
      geoAudit: productData.geoAudit
        ? result.geoAudit || productData.geoAudit
        : undefined,
    });
  } catch (err) {
    const { error, status } = handleAiRouteError(err, providerLabels[provider]);
    return NextResponse.json({ error }, { status });
  }
}
