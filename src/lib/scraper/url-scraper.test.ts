import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as cheerio from 'cheerio';
import {
  extractJsonLdSpecs,
  extractTableSpecs,
  formatGroundTruthText,
  isBinaryContentType,
  isBotBlockedOrErrorPage,
  isMeaningfulHtmlDocument,
  mergeUniqueSpecs,
  summarizeExistingJsonLd,
} from './url-scraper';
import { TOOL_UA_TOKEN, withToolIdentity } from './tool-identity';

const load = (html: string) => cheerio.load(html);

// --- isBinaryContentType ---------------------------------------------------

test('isBinaryContentType recognizes non-HTML content types, case-insensitively and with charset suffixes', () => {
  for (const ct of [
    'image/jpeg',
    'IMAGE/PNG; charset=binary',
    'video/mp4',
    'audio/mpeg',
    'font/woff2',
    'application/pdf',
    'application/octet-stream',
    'application/zip',
  ]) {
    assert.equal(isBinaryContentType(ct), true, ct);
  }
});

test('isBinaryContentType returns false for real page content types', () => {
  assert.equal(isBinaryContentType('text/html; charset=utf-8'), false);
  assert.equal(isBinaryContentType('application/json'), false);
});

// --- isMeaningfulHtmlDocument -----------------------------------------------

test('isMeaningfulHtmlDocument rejects a bare image-viewer wrapper (no real text)', () => {
  assert.equal(
    isMeaningfulHtmlDocument('<html><body><img src="x.jpg"></body></html>'),
    false,
  );
});

test('isMeaningfulHtmlDocument accepts a page with real body text past the length floor', () => {
  const html = `<html><body><p>${'실제 상품 설명 문장입니다. '.repeat(6)}</p></body></html>`;
  assert.equal(isMeaningfulHtmlDocument(html), true);
});

test('isMeaningfulHtmlDocument ignores script/style/svg text when measuring content length', () => {
  const html = `<html><body><script>${'x'.repeat(200)}</script><style>${'y'.repeat(200)}</style><p>짧음</p></body></html>`;
  assert.equal(isMeaningfulHtmlDocument(html), false);
});

// --- extractJsonLdSpecs ------------------------------------------------------

test('extractJsonLdSpecs pulls name/brand/offers/additionalProperty/FAQ from a Product JSON-LD block', () => {
  const $ = load(`
    <html><head>
    <script type="application/ld+json">
      {
        "@type": "Product",
        "name": "테스트 위젯",
        "brand": { "name": "Acme" },
        "offers": { "price": "10000", "priceCurrency": "KRW" },
        "additionalProperty": [{ "name": "색상", "value": "블랙" }],
        "mainEntity": [
          { "@type": "Question", "name": "배송은 얼마나 걸리나요?", "acceptedAnswer": { "text": "2~3일" } }
        ]
      }
    </script>
    </head><body></body></html>
  `);
  const specs = extractJsonLdSpecs($);
  const asMap = Object.fromEntries(specs.map((s) => [s.key, s.value]));
  assert.equal(asMap['제목/이름'], '테스트 위젯');
  assert.equal(asMap['브랜드'], 'Acme');
  assert.equal(asMap['가격'], '10000 KRW');
  assert.equal(asMap['색상'], '블랙');
  assert.equal(asMap['Q&A: 배송은 얼마나 걸리나요?'], '2~3일');
});

test('extractJsonLdSpecs skips noise types (Person/Organization/WebSite) entirely', () => {
  const $ = load(`
    <script type="application/ld+json">
      { "@type": "Organization", "name": "무관한 판매자 조직" }
    </script>
  `);
  assert.deepEqual(extractJsonLdSpecs($), []);
});

test('extractJsonLdSpecs handles an @graph array and ignores malformed JSON without throwing', () => {
  const $ = load(`
    <script type="application/ld+json">
      { "@graph": [ { "@type": "Product", "name": "그래프 상품" } ] }
    </script>
    <script type="application/ld+json">
      { this is not valid json }
    </script>
  `);
  const specs = extractJsonLdSpecs($);
  assert.ok(specs.some((s) => s.key === '제목/이름' && s.value === '그래프 상품'));
});

// --- extractTableSpecs -------------------------------------------------------

test('extractTableSpecs pairs th/td rows from real spec tables', () => {
  const $ = load(`
    <table>
      <tr><th>소재</th><td>스테인리스</td></tr>
      <tr><th>중량</th><td>500g</td></tr>
    </table>
  `);
  const specs = extractTableSpecs($);
  assert.deepEqual(specs, [
    { key: '소재', value: '스테인리스' },
    { key: '중량', value: '500g' },
  ]);
});

test('extractTableSpecs pairs dl>dt+dd definition lists', () => {
  const $ = load(`
    <dl>
      <dt>보증기간</dt><dd>1년</dd>
      <dt>제조국</dt><dd>대한민국</dd>
    </dl>
  `);
  const specs = extractTableSpecs($);
  assert.deepEqual(specs, [
    { key: '보증기간', value: '1년' },
    { key: '제조국', value: '대한민국' },
  ]);
});

test('extractTableSpecs drops a pair whose key contains a literal "<" (looks like stray markup, not a real label)', () => {
  // &lt; is an HTML entity that decodes to a literal "<" character in
  // cheerio's .text() (verified separately) - this is the only way to get a
  // real "<" into a cell's extracted text without cheerio parsing it as a tag.
  const $ = load(`
    <table>
      <tr><th>이상&lt;한</th><td>값</td></tr>
      <tr><th>정상키</th><td>정상값</td></tr>
    </table>
  `);
  const specs = extractTableSpecs($);
  assert.deepEqual(specs, [{ key: '정상키', value: '정상값' }]);
});

// --- mergeUniqueSpecs ---------------------------------------------------------

test('mergeUniqueSpecs dedupes by key, preferring the JSON-LD value over the table value', () => {
  const merged = mergeUniqueSpecs(
    [{ key: '색상', value: 'JSON-LD 값' }],
    [
      { key: '색상', value: '테이블 값(무시됨)' },
      { key: '중량', value: '500g' },
    ],
  );
  assert.deepEqual(merged, [
    { key: '색상', value: 'JSON-LD 값' },
    { key: '중량', value: '500g' },
  ]);
});

// --- summarizeExistingJsonLd --------------------------------------------------

test('summarizeExistingJsonLd returns null when no JSON-LD script exists', () => {
  assert.equal(summarizeExistingJsonLd(load('<body><p>본문</p></body>')), null);
});

test('summarizeExistingJsonLd returns null when only noise types are present', () => {
  const $ = load(`
    <script type="application/ld+json">{ "@type": "WebSite", "name": "x" }</script>
  `);
  assert.equal(summarizeExistingJsonLd($), null);
});

test('summarizeExistingJsonLd reports real @type(s) and field names for a genuine Product block', () => {
  const $ = load(`
    <script type="application/ld+json">
      { "@type": "Product", "name": "상품", "sku": "SKU-1" }
    </script>
  `);
  const summary = summarizeExistingJsonLd($);
  assert.deepEqual(summary?.types, ['Product']);
  assert.deepEqual(new Set(summary?.fields), new Set(['name', 'sku']));
});

// --- formatGroundTruthText -----------------------------------------------------

test('formatGroundTruthText omits the VERIFIED_GROUND_TRUTH_SPECS section when there are no parsed specs', () => {
  const result = formatGroundTruthText('본문 텍스트', [], null);
  assert.ok(!result.includes('VERIFIED_GROUND_TRUTH_SPECS'));
  assert.ok(result.includes('본문 텍스트'));
  assert.ok(result.includes('유효한 Product/Offer JSON-LD 스키마 없음'));
});

test('formatGroundTruthText includes parsed specs and existing JSON-LD status when present', () => {
  const result = formatGroundTruthText(
    '본문',
    [{ key: '색상', value: '블랙' }],
    { types: ['Product'], fields: ['name'] },
  );
  assert.ok(result.includes('VERIFIED_GROUND_TRUTH_SPECS'));
  assert.ok(result.includes('색상 : 블랙'));
  assert.ok(result.includes('Product 계열 JSON-LD 존재'));
});

// --- isBotBlockedOrErrorPage -----------------------------------------------------

test('isBotBlockedOrErrorPage detects common bot-block/error page signals in title or body', () => {
  assert.equal(isBotBlockedOrErrorPage('Just a moment...', ''), true);
  assert.equal(isBotBlockedOrErrorPage('[에러] 접근 제한', ''), true);
  assert.equal(
    isBotBlockedOrErrorPage('상품 상세', '비정상적인 접근이 감지되었습니다'),
    true,
  );
});

test('isBotBlockedOrErrorPage detects the Korean-localized Cloudflare challenge title', () => {
  // Olive Young / Gmarket served this (with HTTP 403) and it used to pass as
  // scraped product content.
  assert.equal(isBotBlockedOrErrorPage('잠시만 기다리십시오…', ''), true);
  assert.equal(isBotBlockedOrErrorPage('Attention Required! | Cloudflare', ''), true);
});

test('isMeaningfulHtmlDocument accepts a normal page carrying <meta name="robots">', () => {
  // The fetch fallback used to reject any HTML containing "robot".
  const html = `<html><head><meta name="robots" content="index,follow"></head><body><p>${'로봇청소기 상세 설명입니다. '.repeat(10)}</p></body></html>`;
  assert.equal(isMeaningfulHtmlDocument(html), true);
});

test('isBotBlockedOrErrorPage returns false for normal product page title/body', () => {
  assert.equal(
    isBotBlockedOrErrorPage('무선 이어폰 상세페이지', '고음질 사운드를 경험하세요'),
    false,
  );
});

test('withToolIdentity keeps the real UA (HeadlessChrome included) and appends the tool token', () => {
  const headless =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/156.0.0.0 Safari/537.36';
  assert.equal(withToolIdentity(headless), `${headless} ${TOOL_UA_TOKEN}`);
});
