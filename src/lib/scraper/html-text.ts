import * as cheerio from 'cheerio';

const NOISE_SELECTORS = [
  'script',
  'style',
  'svg',
  'noscript',
  'iframe',
  'canvas',
  'header',
  'footer',
  'nav',
  'aside',
  'form',
  'button',
  'input',
  'textarea',
  'select',
  '[role="navigation"]',
  '[role="banner"]',
  '[role="contentinfo"]',
  '[role="complementary"]',
  '[aria-hidden="true"]',
  '.header',
  '.footer',
  '.nav',
  '.navbar',
  '.menu',
  '.gnb',
  '.lnb',
  '.sidebar',
  '.ad',
  '.banner',
  '.cookie',
  '.popup',
].join(', ');

/**
 * Universal Boilerplate Stripper & Full-body Content Extractor using Cheerio DOM.
 * Shared by the URL scraper (lib/scraper/url-scraper.ts) and the composite AI
 * prompt builder (lib/ai/route-helpers.ts) so both reduce raw HTML to the
 * same clean, boilerplate-free text via one tested implementation.
 */
export const cleanHtmlToText = (
  $: cheerio.CheerioAPI,
): {
  text: string;
  cleanHtml: string;
} => {
  // Clone DOM for cleaning
  const $clean = cheerio.load($.html());

  $clean(NOISE_SELECTORS).remove();

  // Safe text delimiter injection
  $clean('br, hr').replaceWith('\n');
  $clean(
    'h1, h2, h3, h4, h5, h6, p, div, li, tr, section, article, blockquote',
  ).each((_, el) => {
    $clean(el).append('\n');
  });

  const $body = $clean('body');
  const hasBody = $body.length > 0;
  const rawText = hasBody ? $body.text() : $clean.text();

  const lines = rawText
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 1);

  const fullText = lines.join('\n').slice(0, 35000);
  const rawHtml = hasBody ? $body.html() : $clean.html();
  const cleanHtml = rawHtml?.trim() || '';

  return { text: fullText, cleanHtml };
};
