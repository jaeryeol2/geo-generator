import { generateProductJsonLd } from '@/lib/geo/jsonld';
import { internalApiFetch } from '@/lib/http/api-fetch';
import { calculateGeoScore } from '@/lib/geo/scorer';
import {
  ExtractedProductData,
  MultiSourceInputData,
  SegmentedImage,
  VLMProviderConfig,
} from '@/types/product';

export interface VLMProvider {
  id: string;
  name: string;
  extract(
    input: MultiSourceInputData | SegmentedImage[],
    config: VLMProviderConfig,
  ): Promise<ExtractedProductData>;
}

const normalizeInput = (
  input: MultiSourceInputData | SegmentedImage[],
): MultiSourceInputData => {
  if (Array.isArray(input)) {
    return { segments: input };
  }
  return input;
};

/**
 * Server API Route caller for external LLMs
 */
const callServerExtractApi = async (
  input: MultiSourceInputData | SegmentedImage[],
  config: VLMProviderConfig,
): Promise<ExtractedProductData> => {
  const data = normalizeInput(input);
  const segments = data.segments || [];

  const endpoint = `/api/extract/${config.providerId}`;

  try {
    const res = await internalApiFetch(endpoint, {
      method: 'post',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        segments,
        targetUrl: data.targetUrl,
        scrapedUrlContent: data.scrapedUrlContent,
        manualProductInfo: data.manualProductInfo,
        publishingDom: data.publishingDom,
        mode: data.mode,
        domainBlockSchema: data.domainBlockSchema,
      }),
    });

    if (!res.ok) {
      let errBody: { error?: string; details?: string } = {};
      try {
        errBody = await res.json();
      } catch {
        // Not a JSON response
      }

      if (res.status === 401 || res.status === 500) {
        throw new Error(
          errBody.error || errBody.details || `AI 서버 오류 (${res.status})`,
        );
      }
      throw new Error(
        `AI 추출 요청 실패 (${res.status}): ${errBody.error || res.statusText}`,
      );
    }

    const result = (await res.json()) as ExtractedProductData;

    // Re-verify and attach JSON-LD and GeoScore
    result.jsonLd = generateProductJsonLd(result);
    result.geoScore = calculateGeoScore(result);
    return result;
  } catch (err) {
    const errorMsg =
      err instanceof Error
        ? err.message
        : 'AI API 통신 중 알 수 없는 오류가 발생했습니다.';
    throw new Error(errorMsg);
  }
};

/**
 * @pattern Strategy Pattern
 * @description Encapsulates VLM provider extraction logic behind a unified interface.
 */
export class ExternalVLMProvider implements VLMProvider {
  id: string;
  name: string;

  constructor(id: string, name: string) {
    this.id = id;
    this.name = name;
  }

  async extract(
    input: MultiSourceInputData | SegmentedImage[],
    config: VLMProviderConfig,
  ): Promise<ExtractedProductData> {
    return callServerExtractApi(input, config);
  }
}

/**
 * @pattern Factory Pattern
 * @description Creates and returns corresponding VLM provider strategy instance based on provider ID.
 */
export const getVLMProvider = (
  providerId: VLMProviderConfig['providerId'],
): VLMProvider => {
  switch (providerId) {
    case 'openai':
      return new ExternalVLMProvider('openai', 'OpenAI GPT-5.6');
    case 'claude':
      return new ExternalVLMProvider('claude', 'Anthropic Claude Sonnet 5');
    case 'ollama':
      return new ExternalVLMProvider('ollama', 'Local Ollama / Vision');
    case 'gemini':
      return new ExternalVLMProvider('gemini', 'Google Gemini 3.6 Flash');
    default:
      throw new Error(`알 수 없는 VLM providerId입니다: ${providerId}`);
  }
};
