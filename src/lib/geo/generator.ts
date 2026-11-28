import { ExtractedProductData, GeoStructuredBlock } from '@/types/product';

export interface HtmlGeneratorOptions {
  theme?: 'pure' | 'modern' | 'minimal' | 'warm';
}

export interface ThemePalette {
  primary: string;
  accent: string;
  bg: string;
  cardBg: string;
  border: string;
  text: string;
  muted: string;
}

/**
 * Escapes HTML characters to prevent XSS injection.
 */
const escapeHtml = (text?: string): string => {
  if (!text) return '';
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
};

// This project's own Apple-inspired design system (see
// .claude/skills/design-system/SKILL.md) - the fixed "modern" theme for
// every generated detail page. Previously overridden per-product by an
// AI-extracted image palette; that per-product variation was dropped in
// favor of one consistent site theme (see docs/improve/site-theme-only.md).
export const SITE_THEME_PALETTE: ThemePalette = {
  primary: '#0066cc',
  accent: '#0071e3',
  bg: '#f5f5f7',
  cardBg: '#ffffff',
  border: '#e0e0e0',
  text: '#1d1d1f',
  muted: '#7a7a7a',
};

export const getThemePalette = (
  theme: 'pure' | 'modern' | 'minimal' | 'warm',
): ThemePalette => {
  if (theme === 'minimal') {
    return {
      primary: '#18181b',
      accent: '#3f3f46',
      bg: '#fafafa',
      cardBg: '#ffffff',
      border: '#e4e4e7',
      text: '#09090b',
      muted: '#71717a',
    };
  }
  if (theme === 'warm') {
    return {
      primary: '#c2410c',
      accent: '#ea580c',
      bg: '#fffbeb',
      cardBg: '#ffffff',
      border: '#fef3c7',
      text: '#292524',
      muted: '#78716c',
    };
  }

  return SITE_THEME_PALETTE;
};

const renderPureBlockHtml = (block: GeoStructuredBlock): string => {
  const hasSubtitle = Boolean(
    block.geoStandardTitle && block.geoStandardTitle !== block.title,
  );
  const subtitleHtml = hasSubtitle
    ? `<small class="geo-standard-subtitle" style="font-size: 11px; color: #64748b; font-weight: 700; display: block; margin-bottom: 4px;">${escapeHtml(block.geoStandardTitle)}</small>\n      `
    : '';

  if (block.type === 'grid') {
    const itemsHtml = (block.items || [])
      .map(
        (item) => `
        <div class="geo-feature-item">
          <dt class="geo-feature-title">${escapeHtml(item.key)}</dt>
          <dd class="geo-feature-desc">${escapeHtml(item.value)}</dd>
        </div>`,
      )
      .join('');

    return `
    <section class="geo-feature-section" aria-label="${escapeHtml(block.geoStandardTitle || block.title || '핵심 특장점')}">
      ${subtitleHtml}<h3>${escapeHtml(block.title || '핵심 특장점')}</h3>
      <dl class="geo-feature-list">
        ${itemsHtml}
      </dl>
    </section>`;
  }

  const rowsHtml = (block.items || [])
    .map(
      (item) => `
      <tr>
        <th scope="row">${escapeHtml(item.key)}</th>
        <td>${escapeHtml(item.value)}</td>
      </tr>`,
    )
    .join('');

  return `
  <section class="geo-spec-section" aria-label="${escapeHtml(block.geoStandardTitle || block.title || '제품 상세 규격')}">
    ${subtitleHtml}<h3>${escapeHtml(block.title || '제품 상세 규격')}</h3>
    <table>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>
  </section>`;
};

export const renderStyledBlockHtml = (
  block: GeoStructuredBlock,
  colors: ThemePalette,
): string => {
  const hasSubtitle = Boolean(
    block.geoStandardTitle && block.geoStandardTitle !== block.title,
  );
  const subtitleHtml = hasSubtitle
    ? `<div style="font-size: 11px; font-weight: 700; color: ${colors.muted}; margin-bottom: 4px;">${escapeHtml(block.geoStandardTitle)}</div>\n    `
    : '';

  if (block.type === 'grid') {
    const itemsHtml = (block.items || [])
      .map(
        (item) => `
        <div style="flex: 1 1 240px; min-width: 220px; background-color: ${colors.cardBg}; border: 1px solid ${colors.border}; border-radius: 12px; padding: 18px; box-sizing: border-box; box-shadow: 0 1px 3px rgba(0,0,0,0.03);">
          <div style="font-size: 11px; font-weight: 700; color: ${colors.primary}; text-transform: uppercase; margin-bottom: 6px;">${escapeHtml(item.key)}</div>
          <div style="font-size: 13px; color: ${colors.text}; line-height: 1.6;">${escapeHtml(item.value)}</div>
        </div>`,
      )
      .join('');

    return `
    <section style="margin: 28px 0;" aria-label="${escapeHtml(block.geoStandardTitle || block.title || '핵심 특장점')}">
      ${subtitleHtml}<h3 style="margin: 0 0 14px 0; font-size: 16px; font-weight: 800; color: ${colors.text}; border-left: 4px solid ${colors.primary}; padding-left: 10px;">${escapeHtml(block.title || '핵심 특장점')}</h3>
      <div style="display: flex; flex-wrap: wrap; gap: 12px;">
        ${itemsHtml}
      </div>
    </section>`;
  }

  // Default: Table
  const rowsHtml = (block.items || [])
    .map(
      (item, idx) => `
      <tr style="background-color: ${idx % 2 === 0 ? colors.cardBg : colors.bg}; border-bottom: 1px solid ${colors.border};">
        <th scope="row" style="width: 30%; padding: 14px 18px; font-size: 13px; font-weight: 600; color: ${colors.text}; text-align: left; vertical-align: top; border-right: 1px solid ${colors.border}; letter-spacing: -0.2px;">${escapeHtml(item.key)}</th>
        <td style="padding: 14px 18px; font-size: 13px; color: ${colors.text}; vertical-align: top; line-height: 1.6; letter-spacing: -0.2px;">${escapeHtml(item.value)}</td>
      </tr>`,
    )
    .join('');

  return `
  <section style="margin: 28px 0;" aria-label="${escapeHtml(block.geoStandardTitle || block.title || '제품 상세 규격')}">
    ${subtitleHtml}<h3 style="margin: 0 0 14px 0; font-size: 16px; font-weight: 800; color: ${colors.text}; border-left: 4px solid ${colors.primary}; padding-left: 10px;">${escapeHtml(block.title || '제품 상세 규격')}</h3>
    <table style="width: 100%; border-collapse: collapse; border: 1px solid ${colors.border}; border-radius: 12px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.03);">
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>
  </section>`;
};

/**
 * Generates pure semantic HTML without any inline CSS style attributes.
 */
const generatePureSemanticHtml = (data: ExtractedProductData): string => {
  const tagsHtml = data.geoSearchTags?.length
    ? `
  <!-- [1. GEO Search Intent Hashtags] -->
  <div class="geo-search-tags">
    ${data.geoSearchTags.map((tag) => `<span>${escapeHtml(tag)}</span>`).join('\n    ')}
  </div>`
    : '';

  const summaryHtml = data.summary
    ? `
  <!-- [2. Key Summary & Highlight] -->
  <div class="geo-summary-box">
    <p>${escapeHtml(data.summary)}</p>
  </div>`
    : '';

  const blocks = data.blocks || [];
  const blocksContentHtml = blocks
    .map((b) => renderPureBlockHtml(b))
    .join('\n');

  const faqsHtml = data.faqs?.length
    ? `
  <!-- [4. FAQ & Q&A Semantic Section] -->
  <section class="geo-faq-section">
    <h3>자주 묻는 질문 (FAQ)</h3>
    <dl class="geo-faq-list">
      ${data.faqs
        .map(
          (faq) => `
      <div class="geo-faq-item">
        <dt class="geo-faq-q">Q. ${escapeHtml(faq.question)}</dt>
        <dd class="geo-faq-a">A. ${escapeHtml(faq.answer)}</dd>
      </div>`,
        )
        .join('')}
    </dl>
  </section>`
    : '';

  if (!data.hasStructuredData && blocks.length === 0) {
    return `<!-- ============================================== -->
<!-- GEO & SEO STRUCTURED MODULE (PURE VISUAL ASSET) -->
<!-- ============================================== -->
<div class="geo-structured-module">
${tagsHtml}
  <div class="geo-seo-notice">
    <strong>ℹ️ SEO/GEO 진단:</strong> ${escapeHtml(data.emptyReasonMessage || '본 이미지는 시각적 브랜드/연출 컷으로, 검색엔진(GEO/SEO) 구조화 대상 텍스트가 없습니다. 원본 이미지 단독 노출을 권장합니다.')}
  </div>
</div>
<!-- ============================================== -->`;
  }

  return `<!-- ========================================================================================= -->
<!-- 📌 [GEO & SEO STRUCTURED MODULE]                                                          -->
<!-- 각 section 태그의 'aria-label'은 섹션 내용을 설명하는 접근성 이름입니다.                     -->
<!-- 스크린리더와 기계가 섹션을 구분하는 데 도움이 되니 가능하면 그대로 두세요.                     -->
<!-- ========================================================================================= -->
<div class="geo-structured-module">
${tagsHtml}
${summaryHtml}
  <!-- [3. Semantic Structured Blocks] -->
${blocksContentHtml}
${faqsHtml}
</div>
<!-- ========================================================================================= -->`;
};

/**
 * @pattern Generator Pattern / Builder Pattern
 * @description Constructs semantic HTML and inline-styled commerce templates with customizable themes and GEO annotations.
 */
export const generateInlineSemanticHtml = (
  data: ExtractedProductData,
  options: HtmlGeneratorOptions = {},
): string => {
  const { theme = 'pure' } = options;

  if (theme === 'pure') {
    return generatePureSemanticHtml(data);
  }

  const colors = getThemePalette(theme);

  // 1. GEO Search Intent Hashtags Bar
  const tagsHtml = data.geoSearchTags?.length
    ? `
    <div style="display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px;">
      ${data.geoSearchTags
        .map(
          (tag) => `
        <span style="display: inline-block; font-size: 12px; font-weight: 700; color: ${colors.primary}; background-color: ${colors.bg}; border: 1px solid ${colors.border}; padding: 4px 12px; border-radius: 9999px;">
          ${escapeHtml(tag)}
        </span>`,
        )
        .join('')}
    </div>`
    : '';

  // 2. Summary Callout Box
  const summaryHtml = data.summary
    ? `
    <div style="margin-bottom: 24px; padding: 14px 18px; background-color: ${colors.bg}; border: 1px solid ${colors.border}; border-left: 4px solid ${colors.primary}; border-radius: 8px; font-size: 13px; font-weight: 500; color: ${colors.text}; line-height: 1.6;">
      ${escapeHtml(data.summary)}
    </div>`
    : '';

  const blocks = data.blocks || [];
  const blocksContentHtml = blocks
    .map((b) => renderStyledBlockHtml(b, colors))
    .join('');

  // 4. Styled FAQ Section
  const faqsHtml = data.faqs?.length
    ? `
  <!-- [4. FAQ Section] -->
  <section style="margin: 28px 0;">
    <h3 style="margin: 0 0 14px 0; font-size: 16px; font-weight: 800; color: ${colors.text}; border-left: 4px solid ${colors.primary}; padding-left: 10px;">자주 묻는 질문 (FAQ)</h3>
    <div style="display: flex; flex-direction: column; gap: 10px;">
      ${data.faqs
        .map(
          (faq) => `
      <div style="background-color: ${colors.cardBg}; border: 1px solid ${colors.border}; border-radius: 10px; padding: 14px 18px; box-shadow: 0 1px 3px rgba(0,0,0,0.02);">
        <div style="font-size: 13px; font-weight: 700; color: ${colors.primary}; margin-bottom: 6px;">Q. ${escapeHtml(faq.question)}</div>
        <div style="font-size: 12px; color: ${colors.text}; line-height: 1.6;">A. ${escapeHtml(faq.answer)}</div>
      </div>`,
        )
        .join('')}
    </div>
  </section>`
    : '';

  // If pure visual asset without structured specs
  if (!data.hasStructuredData && blocks.length === 0) {
    return `<!-- ============================================== -->
<!-- GEO & SEO STRUCTURED MODULE (PURE VISUAL ASSET) -->
<!-- ============================================== -->
<div style="width: 100%; max-width: 860px; margin: 0 auto; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, 'Pretendard', 'Segoe UI', Roboto, sans-serif; box-sizing: border-box; background-color: #ffffff;">
  ${tagsHtml}
  <div style="padding: 16px 20px; background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; font-size: 13px; color: #1e40af; line-height: 1.6;">
    <strong>ℹ️ SEO/GEO 진단:</strong> ${escapeHtml(data.emptyReasonMessage || '본 이미지는 시각적 브랜드/연출 컷으로, 검색엔진(GEO/SEO) 구조화 대상 텍스트가 없습니다. 원본 이미지 단독 노출을 권장합니다.')}
  </div>
</div>
<!-- ============================================== -->`;
  }

  return `<!-- ========================================================================================= -->
<!-- 📌 [GEO & SEO STRUCTURED MODULE]                                                          -->
<!-- 각 section 태그의 'aria-label'은 섹션 내용을 설명하는 접근성 이름입니다.                     -->
<!-- 스크린리더와 기계가 섹션을 구분하는 데 도움이 되니 가능하면 그대로 두세요.                     -->
<!-- ========================================================================================= -->
<div style="width: 100%; max-width: 860px; margin: 0 auto; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, 'Pretendard', 'Segoe UI', Roboto, sans-serif; color: ${colors.text}; box-sizing: border-box; background-color: #ffffff;">

  <!-- [1. GEO Search Intent Hashtags] -->
  ${tagsHtml}

  <!-- [2. Key Summary & Highlights] -->
  ${summaryHtml}

  <!-- [3. Semantic Structured Blocks (Table / Grid)] -->
  ${blocksContentHtml}

  <!-- [4. FAQ Section] -->
  ${faqsHtml}

</div>
<!-- ========================================================================================= -->`;
};
