import { aiProviderFetch } from '@/lib/ai/route-helpers';

export interface ScrapeDiagnosisParams {
  url: string;
  error?: string;
  rawTitle?: string;
  rawHtmlSnippet?: string;
  providerId?: string;
  apiKey?: string;
  modelName?: string;
}

export interface ScrapeDiagnosisResult {
  friendlyMessage: string;
  solution: string;
}

const buildDiagnosisPrompt = (params: ScrapeDiagnosisParams): string => {
  return `당신은 전자상거래 상세페이지 생성 서비스의 친절한 AI 어시스턴트입니다.
사용자가 상품 URL("${params.url}")을 입력하여 자동 정보 수집을 시도했으나 실패했습니다.

[수집 실패 기술 정보]
- 에러 원인: ${params.error || '알 수 없음'}
- 수집된 페이지 제목: ${params.rawTitle || '없음'}
- 수집된 원문 스니펫: ${params.rawHtmlSnippet ? params.rawHtmlSnippet.slice(0, 500) : '없음'}

[요청 사항]
개발자용 기술 용어(WAF, HTTP 429, Headless, DOM, CloudFront, CSS 등)를 전혀 모르는 일반 쇼핑몰 판매자(사용자)가 100% 이해할 수 있도록 왜 실패했는지와 어떻게 하면 되는지 설명해 주세요.

다음 JSON 형식으로만 응답하세요:
{
  "friendlyMessage": "실패 이유를 설명하는 정중하고 명확한 1~2문장 (예: 해당 쇼핑몰의 자동 수집 방지 보안 정책으로 인해 페이지를 불러오지 못했습니다.)",
  "solution": "사용자가 취할 수 있는 구체적인 대안 1문장 (예: 해당 쇼핑몰 상세페이지의 글을 복사하여 아래 '3. 추가 팩트 정보'란에 붙여넣어 주시면 정상적으로 생성이 가능합니다.)"
}`;
};

const diagnoseWithGemini = async (
  prompt: string,
  apiKey?: string,
): Promise<ScrapeDiagnosisResult | null> => {
  const key = apiKey || process.env.GEMINI_API_KEY;
  if (!key) return null;

  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-3.8-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const res = await aiProviderFetch(url, {
    method: 'post',
    headers: {
      'Content-Type': 'application/json',
      'X-goog-api-key': key,
    },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json' },
    }),
  });

  if (!res.ok) return null;
  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) return null;
  return JSON.parse(text) as ScrapeDiagnosisResult;
};

const diagnoseWithOpenAI = async (
  prompt: string,
  apiKey?: string,
): Promise<ScrapeDiagnosisResult | null> => {
  const key = apiKey || process.env.OPENAI_API_KEY;
  if (!key) return null;

  const model = process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini';
  const res = await aiProviderFetch(
    'https://api.openai.com/v1/chat/completions',
    {
      method: 'post',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        response_format: { type: 'json_object' },
        messages: [{ role: 'user', content: prompt }],
      }),
    },
  );

  if (!res.ok) return null;
  const data = await res.json();
  const text = data.choices?.[0]?.message?.content;
  if (!text) return null;
  return JSON.parse(text) as ScrapeDiagnosisResult;
};

const diagnoseWithClaude = async (
  prompt: string,
  apiKey?: string,
): Promise<ScrapeDiagnosisResult | null> => {
  const key =
    apiKey || process.env.ANTHROPIC_API_KEY || process.env.CLAUDE_API_KEY;
  if (!key) return null;

  const model =
    (process.env.ANTHROPIC_MODEL || process.env.CLAUDE_MODEL)?.trim() ||
    'claude-haiku-4-5';
  const res = await aiProviderFetch('https://api.anthropic.com/v1/messages', {
    method: 'post',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model,
      max_tokens: 1024,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!res.ok) return null;
  const data = await res.json();
  const text = data.content?.[0]?.text;
  if (!text) return null;
  return JSON.parse(text) as ScrapeDiagnosisResult;
};

const diagnoseWithOllama = async (
  prompt: string,
): Promise<ScrapeDiagnosisResult | null> => {
  const endpoint = (
    process.env.OLLAMA_ENDPOINT || 'http://localhost:11434'
  ).trim();
  const model = process.env.OLLAMA_MODEL?.trim() || 'llama3.2-vision';
  const res = await aiProviderFetch(`${endpoint}/api/generate`, {
    method: 'post',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt,
      format: 'json',
      stream: false,
    }),
  });

  if (!res.ok) return null;
  const data = await res.json();
  if (!data.response) return null;
  return JSON.parse(data.response) as ScrapeDiagnosisResult;
};

/**
 * Diagnoses scrape failure using the user's currently selected AI Provider.
 */
export const diagnoseScrapeFailure = async (
  params: ScrapeDiagnosisParams,
): Promise<ScrapeDiagnosisResult> => {
  const defaultFallback: ScrapeDiagnosisResult = {
    friendlyMessage:
      params.error ||
      '해당 쇼핑몰의 보안 정책 또는 비동기 페이지 특성으로 인해 내용을 자동으로 가져오지 못했습니다.',
    solution:
      "쇼핑몰 상세페이지의 주요 텍스트를 복사하여 '3. 추가 팩트 정보 및 소구점 메모'란에 직접 붙여넣거나 상세 이미지를 업로드해 주세요.",
  };

  try {
    const prompt = buildDiagnosisPrompt(params);
    const provider = (params.providerId || 'gemini').toLowerCase();

    let result: ScrapeDiagnosisResult | null = null;

    if (provider === 'gemini') {
      result = await diagnoseWithGemini(prompt, params.apiKey);
    } else if (provider === 'openai') {
      result = await diagnoseWithOpenAI(prompt, params.apiKey);
    } else if (provider === 'claude') {
      result = await diagnoseWithClaude(prompt, params.apiKey);
    } else if (provider === 'ollama') {
      result = await diagnoseWithOllama(prompt);
    }

    if (result?.friendlyMessage && result?.solution) {
      return result;
    }
  } catch {
    // Graceful fallback to default message
  }

  return defaultFallback;
};
