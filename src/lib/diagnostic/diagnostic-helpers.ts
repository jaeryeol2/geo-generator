import { DiagnosticModalData } from '@/types/diagnostic';
import { VLMProviderId } from '@/types/product';

export interface ScrapeAttemptResult {
  text: string;
  error?: string;
  solution?: string;
  technicalError?: string;
}

export const AI_ENGINES: Array<{
  id: VLMProviderId;
  name: string;
  icon: string;
}> = [
  { id: 'gemini', name: 'Google Gemini', icon: '✨' },
  { id: 'openai', name: 'OpenAI ChatGPT', icon: '🟢' },
  { id: 'claude', name: 'Anthropic Claude', icon: '🟧' },
  { id: 'ollama', name: 'Local Ollama', icon: '🦙' },
];

export const createValidationError = (): DiagnosticModalData => {
  return {
    type: 'validation',
    title: '입력 소스 누락 안내',
    subtitle: '최소 1개 이상의 데이터 소스가 필요합니다',
    message:
      '상세 이미지, 상품 URL, 또는 직접 기입 메모 중 최소 하나 이상을 입력해 주세요.',
    solution:
      '이미지를 드래그하여 업로드하거나, 상품 URL을 입력하거나, 메모란에 내용을 기입해 주세요.',
  };
};

export const createRegenLimitDiagnostic = (): DiagnosticModalData => {
  return {
    type: 'validation',
    title: '재생성 한도 도달 안내',
    subtitle: '같은 입력으로는 최대 3회까지만 생성할 수 있습니다',
    message:
      '토큰 비용 절약을 위해 동일한 이미지/URL/직접기입 조합으로는 엔진당 최대 3회까지만 생성할 수 있습니다.',
    solution:
      '이미지를 추가/삭제하거나 URL, 메모 내용을 변경하면 다시 3회부터 새로 생성할 수 있습니다.',
  };
};

export const isLocalFilePath = (str: string): boolean => {
  if (!str) return false;
  const isDrivePath =
    str.length > 2 &&
    /^[a-zA-Z]$/.test(str[0]) &&
    str[1] === ':' &&
    (str[2] === '/' || str[2] === '\\');

  const isPrefixPath =
    str.startsWith('/') ||
    str.startsWith('\\') ||
    str.startsWith('./') ||
    str.startsWith('.\\') ||
    str.startsWith('../') ||
    str.startsWith('..\\') ||
    str.startsWith('file://');

  if (isDrivePath || isPrefixPath) {
    return true;
  }

  return /\.(png|jpe?g|webp|gif|svg|pdf|html?|txt|json|zip)$/i.test(str);
};

export const validateManualInput = (
  manualProductInfo: string,
  hasImages: boolean,
  hasUrl: boolean,
): DiagnosticModalData | null => {
  const trimmed = manualProductInfo.trim();
  if (!trimmed || hasImages || hasUrl) return null;

  if (/(https?:\/\/[^\s]+|www\.[^\s]+)/i.test(trimmed)) {
    return {
      type: 'validation',
      title: '입력 위치 확인 필요',
      subtitle: '3번 메모란에 웹페이지 주소(URL)가 입력되었습니다',
      message: `3번 메모란에 웹페이지 URL이 입력되었습니다.\n\n웹페이지의 상세 팩트를 자동으로 분석하려면 상단 '2. 상세 URL' 입력란에 주소를 입력하고 [URL 스크래핑]을 진행해 주세요.\n\n'3. 추가 팩트 정보'란은 상세페이지의 본문 텍스트나 HTML 태그를 직접 붙여넣는 곳입니다.`,
      solution:
        "3번 입력창의 URL을 상단 '2. 상세 URL'로 이동한 후 [URL 스크래핑]을 클릭하여 본문을 수집해 주세요.",
    };
  }

  if (isLocalFilePath(trimmed)) {
    return {
      type: 'validation',
      title: '이미지 직접 업로드 필요',
      subtitle: '3번 메모란에 로컬 파일 경로(Path)가 입력되었습니다',
      message: `3번 메모란에 파일 경로가 입력되었습니다.\n\n브라우저는 보안상 로컬 파일 경로를 직접 읽을 수 없으므로, 상단 '1. 상세 이미지' 영역을 클릭하거나 이미지를 드래그하여 직접 업로드해 주세요.`,
      solution:
        "상단 '1. 상세 이미지' 영역에 이미지 파일을 직접 업로드해 주세요.",
    };
  }

  return null;
};

export const createScrapeFailureDiagnostic = (
  scrapeResult: ScrapeAttemptResult,
  isUrlOnly: boolean,
): DiagnosticModalData => {
  const errorMsg =
    scrapeResult.error ||
    '해당 쇼핑몰의 보안 정책으로 웹페이지 본문 수집이 제한되었습니다.';
  const defaultSolution =
    "해당 쇼핑몰 상세페이지의 주요 텍스트나 본문 루트 <div> HTML을 복사하여 '3. 추가 팩트 정보 및 소구점 메모'란에 직접 붙여넣으시면 정상적으로 GEO 분석 및 시맨틱 변환이 가능합니다.";

  if (isUrlOnly) {
    return {
      type: 'url_scrape',
      title: 'URL 자동 수집 실패 안내 (단독 모드)',
      subtitle: '쇼핑몰 보안 정책 및 WAF 차단으로 인한 본문 수집 실패',
      message: errorMsg,
      solution: scrapeResult.solution || defaultSolution,
      technicalDetail: scrapeResult.technicalError,
    };
  }

  return {
    type: 'url_scrape',
    title: 'URL 수집 차단 안내 (다중 소스 모드)',
    subtitle: '입력하신 URL의 본문 수집이 차단되었습니다',
    message: `${errorMsg}\n\n⚠️ URL 정보가 수집되지 않아 현재 상태로는 첨부된 이미지 및 직접 입력 메모만으로 분석이 진행됩니다.`,
    solution: scrapeResult.solution || defaultSolution,
    technicalDetail: scrapeResult.technicalError,
  };
};

export const createImageProcessDiagnostic = (
  errorMsg?: string,
): DiagnosticModalData => {
  return {
    type: 'image_process',
    title: '상세 이미지 분할 처리 오류',
    subtitle: '고화질 이미지 슬라이싱 및 캔버스 렌더링 실패',
    message: errorMsg || '이미지 파일을 처리하는 중 오류가 발생했습니다.',
    solution:
      '첨부하신 이미지 파일(JPG, PNG, WebP)이 유효한지 확인 후 다시 시도해 주세요.',
  };
};

export const parseAiErrorMessage = (
  rawMsg: string,
): {
  cleanText: string;
} => {
  let text = rawMsg;
  if (rawMsg.includes('"error"')) {
    const firstBrace = rawMsg.indexOf('{');
    const lastBrace = rawMsg.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        const parsed = JSON.parse(rawMsg.slice(firstBrace, lastBrace + 1));
        if (parsed.error?.message) {
          text = parsed.error.message;
        }
      } catch {
        // keep text
      }
    }
  }

  return { cleanText: text };
};

export const extractRawErrorMessage = (
  err: unknown,
): {
  rawMsg: string;
  stack?: string;
} => {
  if (err instanceof Error) {
    return { rawMsg: err.message, stack: err.stack };
  }
  if (typeof err === 'string') {
    return { rawMsg: err };
  }
  if (err && typeof err === 'object') {
    const errObj = err as Record<string, unknown>;
    if (typeof errObj.message === 'string') return { rawMsg: errObj.message };
    if (typeof errObj.error === 'string') return { rawMsg: errObj.error };
    try {
      return { rawMsg: JSON.stringify(err) };
    } catch {
      return { rawMsg: 'AI 요청 처리 중 오류가 발생했습니다.' };
    }
  }
  return { rawMsg: '알 수 없는 오류가 발생했습니다.' };
};

export const getQuotaDiagnostic = (
  rawMsg: string,
  cleanText: string,
  providerUpper: string,
): DiagnosticModalData | null => {
  if (
    !/quota|429|rate[-_\s]?limit|resource_exhausted|free_tier_requests/i.test(
      rawMsg,
    )
  ) {
    return null;
  }
  return {
    type: 'vlm_api',
    title: `AI 모델 [${providerUpper}] 요청 한도(Quota) 초과`,
    subtitle: '사용 쿼터가 소진되었거나 요청 제한에 도달했습니다',
    message: `선택하신 [${providerUpper}] 엔진의 API 사용량 한도(Quota / Rate Limit)가 소진되어 요청을 완료할 수 없습니다.\n\n⚡ 빠른 해결: 상단 AI 엔진을 다른 모델(OpenAI GPT-4o, Claude 3.5, Ollama)로 전환하여 생성을 진행해 주세요.\n📞 계속해서 제한이 발생할 경우 관리자에게 문의해 주세요.`,
    solution: `1. 상단 AI 엔진 선택에서 다른 모델(OpenAI GPT-4o, Claude 3.5, Ollama 등)로 변경하여 실행해 보세요.\n2. 계속해서 제한이 발생할 경우 관리자에게 문의하세요.`,
    technicalDetail: cleanText !== rawMsg ? cleanText : rawMsg,
  };
};

export const getAuthDiagnostic = (
  rawMsg: string,
  cleanText: string,
  providerUpper: string,
): DiagnosticModalData | null => {
  if (
    !/401|403|api_key_invalid|invalid_api_key|unauthorized|authentication/i.test(
      rawMsg,
    )
  ) {
    return null;
  }
  return {
    type: 'vlm_api',
    title: `AI 모델 [${providerUpper}] API 키 인증 실패`,
    subtitle: '등록된 API 키가 유효하지 않거나 권한이 없습니다',
    message: `[${providerUpper}] API 키 인증에 실패했습니다. 키가 올바르게 입력되었는지 확인해 주세요.`,
    solution:
      '상단 [AI 엔진 설정] 모달을 열어 유효한 API 키를 다시 등록하신 후 재시도해 주세요.',
    technicalDetail: cleanText,
  };
};

export const getOllamaDiagnostic = (
  rawMsg: string,
  providerId: string,
): DiagnosticModalData | null => {
  if (
    providerId !== 'ollama' ||
    !/econnrefused|11434|failed to fetch|fetch failed/i.test(rawMsg)
  ) {
    return null;
  }
  return {
    type: 'vlm_api',
    title: '로컬 Ollama 서버 연결 실패',
    subtitle:
      '로컬 PC의 Ollama 서비스(http://localhost:11434)에 접속할 수 없습니다',
    message:
      'Ollama 데스크톱 앱이 실행되어 있지 않거나 백그라운드 서비스가 비활성화되어 있습니다.',
    solution:
      '1. 터미널에서 "ollama serve" 또는 "ollama run llama3.2-vision"을 실행해 주세요.\n2. 브라우저에서 http://localhost:11434 접속이 가능한지 확인해 주세요.',
    technicalDetail: rawMsg,
  };
};

export const getContextDiagnostic = (
  rawMsg: string,
  cleanText: string,
  providerUpper: string,
): DiagnosticModalData | null => {
  if (
    !/context_length|token limit|maximum context|payload too large|413/i.test(
      rawMsg,
    )
  ) {
    return null;
  }
  return {
    type: 'vlm_api',
    title: `AI 모델 [${providerUpper}] 입력 용량 초과`,
    subtitle: '1회 처리 가능한 텍스트/이미지 토큰 한도를 초과했습니다',
    message:
      '첨부된 이미지 해상도나 붙여넣은 웹페이지 본문 텍스트의 길이가 너무 깁니다.',
    solution:
      '업로드한 이미지 장수를 줄이거나 텍스트 메모를 간소화한 후 다시 시도해 주세요.',
    technicalDetail: cleanText,
  };
};

export const createVlmApiDiagnostic = (
  err: unknown,
  providerId: string,
): DiagnosticModalData => {
  const { rawMsg, stack } = extractRawErrorMessage(err);
  const { cleanText } = parseAiErrorMessage(rawMsg);
  const providerUpper = providerId.toUpperCase();

  const quotaDiag = getQuotaDiagnostic(rawMsg, cleanText, providerUpper);
  if (quotaDiag) return quotaDiag;

  const authDiag = getAuthDiagnostic(rawMsg, cleanText, providerUpper);
  if (authDiag) return authDiag;

  const ollamaDiag = getOllamaDiagnostic(rawMsg, providerId);
  if (ollamaDiag) return ollamaDiag;

  const contextDiag = getContextDiagnostic(rawMsg, cleanText, providerUpper);
  if (contextDiag) return contextDiag;

  const displayMsg =
    cleanText.length > 300 ? `${cleanText.slice(0, 300)}...` : cleanText;
  return {
    type: 'vlm_api',
    title: `AI 엔진 [${providerUpper}] 연동 오류`,
    subtitle: 'VLM 시맨틱 구조화 추출 중 오류 발생',
    message: displayMsg,
    solution:
      '선택하신 AI 모델의 API 키 설정, 네트워크 연결 상태를 확인하시거나 다른 AI 엔진으로 변경해 보세요.',
    technicalDetail: stack || rawMsg,
  };
};

export const getDiagnosticBadgeStyle = (
  type: DiagnosticModalData['type'],
  title?: string,
): string => {
  if (/한도|quota|초과/i.test(title || '')) {
    return 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400';
  }
  if (type === 'url_scrape') {
    return 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400';
  }
  if (type === 'image_process') {
    return 'bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400';
  }
  return 'bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400';
};

export const getDiagnosticIcon = (
  type: DiagnosticModalData['type'],
  title?: string,
): string => {
  if (/한도|quota|초과/i.test(title || '')) {
    return '⏱️';
  }
  switch (type) {
    case 'url_scrape':
      return '🔗';
    case 'image_process':
      return '🖼️';
    case 'vlm_api':
      return '⚡';
    case 'dom_parse':
      return '✍️';
    case 'validation':
      return 'ℹ️';
    default:
      return '!';
  }
};

export const getEngineTabStyle = (
  isAvailable: boolean,
  isActive: boolean,
): string => {
  if (!isAvailable) {
    return 'opacity-40 cursor-not-allowed text-zinc-400 dark:text-zinc-600 bg-zinc-100 dark:bg-zinc-800/40 line-through';
  }
  if (isActive) {
    return 'bg-blue-600 text-white cursor-pointer';
  }
  return 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer';
};
