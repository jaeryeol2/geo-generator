import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  cleanBase64,
  extractFinalClaudeText,
  extractFinalGeminiText,
  parseExtractRequestBody,
  parseJsonResponse,
  resolveShouldDiagnose,
} from './route-helpers';

// --- resolveShouldDiagnose ---------------------------------------------

test('resolveShouldDiagnose: diagnose mode with a URL diagnoses', () => {
  assert.equal(resolveShouldDiagnose('diagnose', true), true);
});

test('resolveShouldDiagnose: optimize mode never diagnoses, even with a URL', () => {
  assert.equal(resolveShouldDiagnose('optimize', true), false);
});

test('resolveShouldDiagnose: undefined mode fails toward diagnose-if-URL (legacy caller default)', () => {
  assert.equal(resolveShouldDiagnose(undefined, true), true);
});

test('resolveShouldDiagnose: no URL never diagnoses regardless of mode', () => {
  assert.equal(resolveShouldDiagnose('diagnose', false), false);
  assert.equal(resolveShouldDiagnose(undefined, false), false);
});

// --- parseExtractRequestBody --------------------------------------------

test('parseExtractRequestBody: tolerates a non-object body without throwing', () => {
  const result = parseExtractRequestBody(null);
  assert.deepEqual(result.segments, []);
  assert.equal(result.hasImages, false);
  assert.equal(result.finalTargetUrl, undefined);
});

test('parseExtractRequestBody: trims targetUrl and detects images from segment base64', () => {
  const result = parseExtractRequestBody({
    targetUrl: '  https://example.com/product  ',
    segments: [{ base64: 'abc' }, { base64: '' }],
  });
  assert.equal(result.finalTargetUrl, 'https://example.com/product');
  assert.equal(result.hasImages, true);
});

test('parseExtractRequestBody: hasImages is false when no segment carries base64', () => {
  const result = parseExtractRequestBody({ segments: [{}, { base64: '' }] });
  assert.equal(result.hasImages, false);
});

test('parseExtractRequestBody: domainBlockSchema is undefined unless it is a real array', () => {
  assert.equal(
    parseExtractRequestBody({ domainBlockSchema: 'not-an-array' })
      .domainBlockSchema,
    undefined,
  );
  const withSchema = parseExtractRequestBody({
    domainBlockSchema: [{ id: 'b1' }],
  });
  assert.equal(withSchema.domainBlockSchema?.length, 1);
});

// --- extractFinalClaudeText / extractFinalGeminiText --------------------

test('extractFinalClaudeText: picks the LAST text block, skipping tool-use preambles', () => {
  const text = extractFinalClaudeText([
    { type: 'text', text: "I'll fetch that page first..." },
    { type: 'server_tool_use' },
    { type: 'web_fetch_tool_result' },
    { type: 'text', text: '{"title":"final answer"}' },
  ]);
  assert.equal(text, '{"title":"final answer"}');
});

test('extractFinalClaudeText: falls back to "{}" for missing/malformed content', () => {
  assert.equal(extractFinalClaudeText(undefined), '{}');
  assert.equal(extractFinalClaudeText([]), '{}');
  assert.equal(extractFinalClaudeText([{ type: 'server_tool_use' }]), '{}');
});

test('extractFinalGeminiText: picks the last non-empty text part', () => {
  const text = extractFinalGeminiText([
    { text: '' },
    { text: 'draft' },
    { text: '{"title":"final"}' },
  ]);
  assert.equal(text, '{"title":"final"}');
});

test('extractFinalGeminiText: falls back to "{}" for missing parts', () => {
  assert.equal(extractFinalGeminiText(undefined), '{}');
  assert.equal(extractFinalGeminiText([{ text: '' }]), '{}');
});

// --- cleanBase64 ---------------------------------------------------------

test('cleanBase64: splits a well-formed image data URL into mimeType/data', () => {
  const result = cleanBase64('data:image/png;base64,AAAA');
  assert.deepEqual(result, { mimeType: 'image/png', data: 'AAAA' });
});

test('cleanBase64: treats a non-data-URL string as raw base64 with a jpeg default', () => {
  const result = cleanBase64('AAAA');
  assert.deepEqual(result, { mimeType: 'image/jpeg', data: 'AAAA' });
});

// --- parseJsonResponse ----------------------------------------------------

const minimalValidJson = JSON.stringify({ title: '테스트 상품' });

test('parseJsonResponse: strips a ```json fenced code block before parsing', () => {
  const result = parseJsonResponse(
    '```json\n' + minimalValidJson + '\n```',
  );
  assert.equal(result.title, '테스트 상품');
});

test('parseJsonResponse: recovers JSON via brace-matching when wrapped in stray prose', () => {
  const result = parseJsonResponse(
    `Sure, here is the JSON:\n${minimalValidJson}\nHope that helps!`,
  );
  assert.equal(result.title, '테스트 상품');
});

test('parseJsonResponse: throws a clear error for genuinely unparseable text', () => {
  assert.throws(() => parseJsonResponse('not json at all'), /JSON 파싱 실패/);
});

test('parseJsonResponse: assigns a prod-<timestamp> id when the AI omits one', () => {
  const result = parseJsonResponse(minimalValidJson);
  assert.match(result.id, /^prod-\d+$/);
});

test('parseJsonResponse: contentType passes through "article" but defaults to "product" when missing/invalid', () => {
  const article = parseJsonResponse(JSON.stringify({ contentType: 'article' }));
  assert.equal(article.contentType, 'article');

  const missing = parseJsonResponse(JSON.stringify({}));
  assert.equal(missing.contentType, 'product');

  const invalid = parseJsonResponse(JSON.stringify({ contentType: 'event' }));
  assert.equal(invalid.contentType, 'product');
});

test('parseJsonResponse: filters out a block whose items came back empty (phantom domain-schema block)', () => {
  const result = parseJsonResponse(
    JSON.stringify({
      blocks: [
        { id: 'b1', title: '실데이터', items: [{ key: 'k', value: 'v' }] },
        { id: 'b2', title: '빈블록', items: [] },
      ],
    }),
  );
  assert.equal(result.blocks.length, 1);
  assert.equal(result.blocks[0].id, 'b1');
});

test('parseJsonResponse: hasStructuredData defaults from whether real block items exist', () => {
  const withItems = parseJsonResponse(
    JSON.stringify({
      blocks: [{ id: 'b1', title: 't', items: [{ key: 'k', value: 'v' }] }],
    }),
  );
  assert.equal(withItems.hasStructuredData, true);

  const withoutItems = parseJsonResponse(JSON.stringify({}));
  assert.equal(withoutItems.hasStructuredData, false);
});

test('parseJsonResponse: an inconsistent multi-source input discards all structured/AI-derived fields', () => {
  const result = parseJsonResponse(
    JSON.stringify({
      isInputConsistent: false,
      inconsistencyReason: '이미지와 URL이 다른 상품을 설명함',
      blocks: [{ id: 'b1', title: 't', items: [{ key: 'k', value: 'v' }] }],
      geoAudit: { asIsDiagnosis: '구조화 부족' },
      geoSchemaRecommendations: [
        {
          schemaType: 'AggregateRating',
          groundingFacts: { ratingValue: '4.5', reviewCount: '10' },
        },
      ],
    }),
  );
  assert.equal(result.isInputConsistent, false);
  assert.equal(result.emptyReasonMessage, '이미지와 URL이 다른 상품을 설명함');
  assert.deepEqual(result.blocks, []);
  assert.equal(result.geoAudit, undefined);
  assert.equal(result.geoSchemaRecommendations, undefined);
});

test('parseJsonResponse: normalizeGeoAudit needs a diagnosis, drops AI scores, and invents no issues', () => {
  const noDiagnosis = parseJsonResponse(
    JSON.stringify({ geoAudit: { asIsScore: 30 } }),
  );
  assert.equal(noDiagnosis.geoAudit, undefined);

  const withDiagnosis = parseJsonResponse(
    JSON.stringify({
      geoAudit: { asIsDiagnosis: ' 스펙이 이미지 안에만 있음 ', asIsScore: 30 },
    }),
  );
  assert.deepEqual(withDiagnosis.geoAudit, {
    asIsDiagnosis: '스펙이 이미지 안에만 있음',
    asIsIssues: [],
    aiExpectedQuote: '',
  });
});

test('parseJsonResponse: optimize mode forces geoAudit undefined even if the AI response includes one', () => {
  const raw = JSON.stringify({
    geoAudit: { asIsDiagnosis: '구조화 부족' },
  });
  assert.ok(parseJsonResponse(raw).geoAudit, 'sanity: normally populated');
  assert.equal(parseJsonResponse(raw, 'optimize').geoAudit, undefined);
  assert.ok(parseJsonResponse(raw, 'diagnose').geoAudit);
});

test('parseJsonResponse: geoSchemaRecommendations drops unwhitelisted types and ungrounded entries', () => {
  const result = parseJsonResponse(
    JSON.stringify({
      geoSchemaRecommendations: [
        { schemaType: 'Review', groundingFacts: { x: '1' } }, // not whitelisted
        { schemaType: 'AggregateRating', groundingFacts: {} }, // no real facts
        {
          schemaType: 'AggregateRating',
          groundingFacts: { ratingValue: '4.9', reviewCount: '200' },
        },
      ],
    }),
  );
  assert.equal(result.geoSchemaRecommendations?.length, 1);
  assert.equal(result.geoSchemaRecommendations?.[0].schemaType, 'AggregateRating');
});

test('parseJsonResponse: externalSeedingContent drops unwhitelisted channels and entries without a body', () => {
  const result = parseJsonResponse(
    JSON.stringify({
      externalSeedingContent: [
        { channel: 'tiktok', body: 'x', groundingFacts: { a: '1' } }, // not whitelisted
        { channel: 'community', body: '', groundingFacts: { a: '1' } }, // empty body
        { channel: 'community', body: '진짜 후기', groundingFacts: { a: '1' } },
      ],
    }),
  );
  assert.equal(result.externalSeedingContent?.length, 1);
  assert.equal(result.externalSeedingContent?.[0].channel, 'community');
});

