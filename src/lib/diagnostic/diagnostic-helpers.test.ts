import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createScrapeFailureDiagnostic,
  createVlmApiDiagnostic,
  extractRawErrorMessage,
  getAuthDiagnostic,
  getContextDiagnostic,
  getDiagnosticBadgeStyle,
  getDiagnosticIcon,
  getEngineTabStyle,
  getOllamaDiagnostic,
  getQuotaDiagnostic,
  isLocalFilePath,
  parseAiErrorMessage,
  validateManualInput,
} from './diagnostic-helpers';

// --- isLocalFilePath ------------------------------------------------------

test('isLocalFilePath recognizes drive, prefix, and extension-based paths', () => {
  assert.equal(isLocalFilePath('C:/Users/me/photo.png'), true);
  assert.equal(isLocalFilePath('C:\\Users\\me\\photo.png'), true);
  assert.equal(isLocalFilePath('/etc/hosts.txt'), true);
  assert.equal(isLocalFilePath('./relative/img.jpg'), true);
  assert.equal(isLocalFilePath('../up/img.jpg'), true);
  assert.equal(isLocalFilePath('file:///C:/foo.html'), true);
  assert.equal(isLocalFilePath('report.pdf'), true);
});

test('isLocalFilePath rejects ordinary text and empty input', () => {
  assert.equal(isLocalFilePath(''), false);
  assert.equal(isLocalFilePath('그냥 상품 설명 텍스트입니다'), false);
  assert.equal(isLocalFilePath('a:notadrive'), false); // single-char but no separator match shape
});

// --- validateManualInput ---------------------------------------------------

test('validateManualInput: empty/whitespace-only text never triggers a diagnostic', () => {
  assert.equal(validateManualInput('   ', false, false), null);
});

test('validateManualInput: only fires when there is no image/URL source yet', () => {
  const urlText = 'https://example.com/product/123';
  assert.equal(validateManualInput(urlText, true, false), null);
  assert.equal(validateManualInput(urlText, false, true), null);
});

test('validateManualInput: flags a URL typed into the manual-notes field', () => {
  const result = validateManualInput(
    '이거 https://example.com/product 참고하세요',
    false,
    false,
  );
  assert.equal(result?.type, 'validation');
  assert.match(result!.subtitle ?? '', /URL/);
});

test('validateManualInput: flags a local file path typed into the manual-notes field', () => {
  const result = validateManualInput('C:/Users/me/detail.png', false, false);
  assert.equal(result?.type, 'validation');
  assert.match(result!.title, /이미지 직접 업로드/);
});

test('validateManualInput: ordinary product notes pass through untouched', () => {
  assert.equal(
    validateManualInput('이 제품은 통기성이 좋고 세탁이 편합니다', false, false),
    null,
  );
});

// --- parseAiErrorMessage ---------------------------------------------------

test('parseAiErrorMessage: passes plain text through unchanged', () => {
  assert.equal(parseAiErrorMessage('network timeout').cleanText, 'network timeout');
});

test('parseAiErrorMessage: extracts error.message from embedded JSON', () => {
  const raw = `Request failed: {"error":{"message":"invalid api key","code":401}} (see logs)`;
  assert.equal(parseAiErrorMessage(raw).cleanText, 'invalid api key');
});

test('parseAiErrorMessage: keeps the original text when the embedded JSON is malformed', () => {
  const raw = `Request failed: {"error": this is not valid json}`;
  assert.equal(parseAiErrorMessage(raw).cleanText, raw);
});

// --- extractRawErrorMessage -------------------------------------------------

test('extractRawErrorMessage: Error instances yield message + stack', () => {
  const err = new Error('boom');
  const result = extractRawErrorMessage(err);
  assert.equal(result.rawMsg, 'boom');
  assert.equal(typeof result.stack, 'string');
});

test('extractRawErrorMessage: strings pass through as-is', () => {
  assert.equal(extractRawErrorMessage('plain string error').rawMsg, 'plain string error');
});

test('extractRawErrorMessage: object with .message or .error string is unwrapped', () => {
  assert.equal(extractRawErrorMessage({ message: 'from message' }).rawMsg, 'from message');
  assert.equal(extractRawErrorMessage({ error: 'from error' }).rawMsg, 'from error');
});

test('extractRawErrorMessage: a plain stringifiable object is JSON-stringified', () => {
  assert.equal(
    extractRawErrorMessage({ code: 500 }).rawMsg,
    JSON.stringify({ code: 500 }),
  );
});

test('extractRawErrorMessage: a circular object falls back to a generic message', () => {
  const circular: Record<string, unknown> = {};
  circular.self = circular;
  assert.equal(
    extractRawErrorMessage(circular).rawMsg,
    'AI 요청 처리 중 오류가 발생했습니다.',
  );
});

test('extractRawErrorMessage: non-object/non-string values fall back to a generic message', () => {
  assert.equal(extractRawErrorMessage(null).rawMsg, '알 수 없는 오류가 발생했습니다.');
  assert.equal(extractRawErrorMessage(42).rawMsg, '알 수 없는 오류가 발생했습니다.');
});

// --- provider-error classifiers (quota/auth/ollama/context) ----------------

test('getQuotaDiagnostic matches quota/429/rate-limit patterns case-insensitively, else null', () => {
  assert.ok(getQuotaDiagnostic('Error 429: too many requests', '', 'GEMINI'));
  assert.ok(getQuotaDiagnostic('RESOURCE_EXHAUSTED', '', 'GEMINI'));
  assert.equal(getQuotaDiagnostic('some unrelated failure', '', 'GEMINI'), null);
});

test('getAuthDiagnostic matches 401/403/invalid key patterns, else null', () => {
  assert.ok(getAuthDiagnostic('401 Unauthorized', '', 'OPENAI'));
  assert.ok(getAuthDiagnostic('api_key_invalid', '', 'OPENAI'));
  assert.equal(getAuthDiagnostic('some unrelated failure', '', 'OPENAI'), null);
});

test('getOllamaDiagnostic only fires for the ollama provider with a connection-refused message', () => {
  assert.ok(getOllamaDiagnostic('ECONNREFUSED 127.0.0.1:11434', 'ollama'));
  assert.equal(
    getOllamaDiagnostic('ECONNREFUSED 127.0.0.1:11434', 'gemini'),
    null,
    'must not fire for a different provider even with a matching message',
  );
  assert.equal(getOllamaDiagnostic('some unrelated failure', 'ollama'), null);
});

test('getContextDiagnostic matches context/token-limit patterns, else null', () => {
  assert.ok(getContextDiagnostic('maximum context length exceeded', '', 'CLAUDE'));
  assert.ok(getContextDiagnostic('413 Payload Too Large', '', 'CLAUDE'));
  assert.equal(getContextDiagnostic('some unrelated failure', '', 'CLAUDE'), null);
});

// --- createVlmApiDiagnostic precedence --------------------------------------

test('createVlmApiDiagnostic: quota classification wins over auth when both patterns match', () => {
  const result = createVlmApiDiagnostic(
    new Error('401 quota exceeded'),
    'openai',
  );
  assert.match(result.title, /한도/);
});

test('createVlmApiDiagnostic: falls back to a generic diagnostic, truncated at 300 chars', () => {
  const longMsg = 'x'.repeat(400);
  const result = createVlmApiDiagnostic(new Error(longMsg), 'gemini');
  assert.equal(result.type, 'vlm_api');
  assert.equal(result.message.length, 303); // 300 chars + "..."
  assert.ok(result.message.endsWith('...'));
});

// --- style/icon lookups ------------------------------------------------------

test('getDiagnosticBadgeStyle: a "한도/quota/초과" title overrides the type-based style', () => {
  const style = getDiagnosticBadgeStyle('image_process', '재생성 한도 도달 안내');
  assert.match(style, /amber/);
});

test('getDiagnosticBadgeStyle: falls back to type-based style, then a red default', () => {
  assert.match(getDiagnosticBadgeStyle('image_process'), /purple/);
  assert.match(getDiagnosticBadgeStyle('vlm_api'), /red/);
});

test('getDiagnosticIcon: a "한도/quota/초과" title overrides the type-based icon', () => {
  assert.equal(getDiagnosticIcon('vlm_api', '요청 한도 초과'), '⏱️');
});

test('getDiagnosticIcon: falls back to a per-type icon, then a generic default', () => {
  assert.equal(getDiagnosticIcon('url_scrape'), '🔗');
  assert.equal(getDiagnosticIcon('general'), '!');
});

test('getEngineTabStyle: unavailable beats active, active beats default', () => {
  assert.match(getEngineTabStyle(false, true), /opacity-40/);
  assert.match(getEngineTabStyle(true, true), /bg-blue-600/);
  assert.match(getEngineTabStyle(true, false), /bg-zinc-100/);
});

// --- createScrapeFailureDiagnostic ------------------------------------------

test('createScrapeFailureDiagnostic: URL-only mode warns that analysis has nothing left to fall back on', () => {
  const result = createScrapeFailureDiagnostic({ text: '' }, true);
  assert.match(result.title, /단독 모드/);
});

test('createScrapeFailureDiagnostic: multi-source mode notes the other sources still proceed', () => {
  const result = createScrapeFailureDiagnostic({ text: '' }, false);
  assert.match(result.message, /이미지 및 직접 입력 메모만으로 분석/);
});

test('createScrapeFailureDiagnostic: prefers the scrape result\'s own error/solution over the defaults', () => {
  const result = createScrapeFailureDiagnostic(
    { text: '', error: '커스텀 에러', solution: '커스텀 해결책' },
    true,
  );
  assert.equal(result.message, '커스텀 에러');
  assert.equal(result.solution, '커스텀 해결책');
});
