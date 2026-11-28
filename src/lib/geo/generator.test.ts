import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GeoStructuredBlock } from '@/types/product';
import {
  generateInlineSemanticHtml,
  getThemePalette,
  renderStyledBlockHtml,
  SITE_THEME_PALETTE,
} from './generator';
import { baseProduct } from './test-fixtures';

const tableBlock = (
  overrides: Partial<GeoStructuredBlock> = {},
): GeoStructuredBlock => ({
  id: 'b1',
  type: 'table',
  title: '제품 상세 규격',
  items: [{ key: '중량', value: '500g' }],
  recommendedPlacement: 'bottom_spec',
  placementReason: 'x',
  ...overrides,
});

// --- getThemePalette -----------------------------------------------------------

test('getThemePalette returns the fixed minimal/warm presets, and SITE_THEME_PALETTE for anything else', () => {
  assert.equal(getThemePalette('minimal').primary, '#18181b');
  assert.equal(getThemePalette('warm').primary, '#c2410c');
  assert.deepEqual(getThemePalette('modern'), SITE_THEME_PALETTE);
});

// --- renderStyledBlockHtml -------------------------------------------------------

test('renderStyledBlockHtml renders a table block using the given palette colors', () => {
  const html = renderStyledBlockHtml(tableBlock(), SITE_THEME_PALETTE);
  assert.ok(html.includes('<table'));
  assert.ok(html.includes('중량'));
  assert.ok(html.includes('500g'));
  assert.ok(html.includes(SITE_THEME_PALETTE.primary));
});

test('renderStyledBlockHtml renders a grid block as flex cards, not a table', () => {
  const html = renderStyledBlockHtml(
    tableBlock({ type: 'grid', items: [{ key: '특장점', value: '가벼움' }] }),
    SITE_THEME_PALETTE,
  );
  assert.ok(!html.includes('<table'));
  assert.ok(html.includes('특장점'));
  assert.ok(html.includes('가벼움'));
});

test('renderStyledBlockHtml renders a distinct subtitle <div> only when geoStandardTitle differs from title', () => {
  // The subtitle div has a fixed, distinctive style not used anywhere else
  // in this block's markup - a reliable marker for whether it was rendered.
  const subtitleMarker = 'font-size: 11px; font-weight: 700; color:';

  const withSubtitle = renderStyledBlockHtml(
    tableBlock({ title: '표시용 제목', geoStandardTitle: 'GEO 표준 명칭' }),
    SITE_THEME_PALETTE,
  );
  assert.ok(withSubtitle.includes(subtitleMarker));
  assert.ok(withSubtitle.includes('GEO 표준 명칭'));

  const withoutSubtitle = renderStyledBlockHtml(
    tableBlock({ title: '동일', geoStandardTitle: '동일' }),
    SITE_THEME_PALETTE,
  );
  assert.ok(!withoutSubtitle.includes(subtitleMarker));
});

test('renderStyledBlockHtml escapes HTML in item keys/values (XSS prevention)', () => {
  const html = renderStyledBlockHtml(
    tableBlock({ items: [{ key: '<script>alert(1)</script>', value: '"onmouseover="x' }] }),
    SITE_THEME_PALETTE,
  );
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('"onmouseover="x'));
  assert.ok(html.includes('&quot;onmouseover=&quot;x'));
});

// --- generateInlineSemanticHtml --------------------------------------------------

test('theme "pure" (default) produces semantic markup with zero inline style attributes', () => {
  const html = generateInlineSemanticHtml(
    baseProduct({ hasStructuredData: true, blocks: [tableBlock()] }),
  );
  assert.ok(!html.includes('style="'));
  assert.ok(html.includes('<table>'));
  assert.ok(html.includes('aria-label='));
});

test('theme "modern"/"minimal"/"warm" produce 100% inline-styled HTML using that theme\'s primary color', () => {
  for (const theme of ['modern', 'minimal', 'warm'] as const) {
    const html = generateInlineSemanticHtml(
      baseProduct({ hasStructuredData: true, blocks: [tableBlock()] }),
      { theme },
    );
    assert.ok(html.includes('style="'), theme);
    assert.ok(html.includes(getThemePalette(theme).primary), theme);
  }
});

test('a pure-visual-asset product (no structured data, no blocks) renders the fallback notice instead of empty structure, for both pure and styled themes', () => {
  const pure = generateInlineSemanticHtml(
    baseProduct({ hasStructuredData: false, emptyReasonMessage: '순수 비주얼 컷' }),
  );
  assert.ok(pure.includes('순수 비주얼 컷'));
  assert.ok(pure.includes('PURE VISUAL ASSET'));

  const styled = generateInlineSemanticHtml(
    baseProduct({ hasStructuredData: false, emptyReasonMessage: '순수 비주얼 컷' }),
    { theme: 'modern' },
  );
  assert.ok(styled.includes('순수 비주얼 컷'));
  assert.ok(styled.includes('style="'));
});

test('geoSearchTags/summary/faqs sections only render when the data is actually present', () => {
  const withoutExtras = generateInlineSemanticHtml(
    baseProduct({ hasStructuredData: true, blocks: [tableBlock()] }),
  );
  assert.ok(!withoutExtras.includes('자주 묻는 질문'));

  const withExtras = generateInlineSemanticHtml(
    baseProduct({
      hasStructuredData: true,
      blocks: [tableBlock()],
      geoSearchTags: ['#캠핑필수템'],
      summary: '한 줄 요약입니다',
      faqs: [{ question: '배송은요?', answer: '2~3일' }],
    }),
  );
  assert.ok(withExtras.includes('#캠핑필수템'));
  assert.ok(withExtras.includes('한 줄 요약입니다'));
  assert.ok(withExtras.includes('자주 묻는 질문'));
  assert.ok(withExtras.includes('배송은요?'));
});

test('generateInlineSemanticHtml escapes malicious content in summary/tags/FAQ (XSS prevention)', () => {
  const html = generateInlineSemanticHtml(
    baseProduct({
      hasStructuredData: true,
      blocks: [tableBlock()],
      summary: '<img src=x onerror=alert(1)>',
      geoSearchTags: ['<script>evil()</script>'],
      faqs: [{ question: '<b>bold</b>', answer: 'ok' }],
    }),
  );
  assert.ok(!html.includes('<img src=x onerror=alert(1)>'));
  assert.ok(!html.includes('<script>evil()</script>'));
  assert.ok(!html.includes('<b>bold</b>'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
});
