import * as cheerio from 'cheerio';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
import { appFetch } from 'app-fetch';
import { cleanHtmlToText } from './html-text';
import { TOOL_FETCH_USER_AGENT, withToolIdentity } from './tool-identity';
import { assertSafePublicUrl, SsrfBlockedError } from './ssrf-guard';

const MAX_REDIRECTS = 5;
const HEADLESS_NAV_TIMEOUT_MS = 20000;

export interface ScrapedSpecItem {
  key: string;
  value: string;
}

export interface ScrapeResult {
  success: boolean;
  url: string;
  title: string;
  metaDescription: string;
  extractedText: string;
  extractedHtml?: string;
  parsedSpecs?: ScrapedSpecItem[];
  /** Large images rendered on the page (detail-page "통 이미지") - the client
   * can opt in to importing them via /api/scrape/image so their text reaches
   * the VLM. Only the headless path finds these; empty on the fetch fallback. */
  detailImageUrls?: string[];
  /** The site's anti-bot layer refused us - the cause is already known, so
   * callers skip the AI failure diagnosis and point at the paste flow. */
  blocked?: boolean;
  error?: string;
}

const FETCH_HEADERS: Record<string, string> = {
  'User-Agent': TOOL_FETCH_USER_AGENT,
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7',
};

/**
 * Finds local headless Chrome or Edge executable on host system.
 */
const getBrowserExecutablePath = (): string | null => {
  const envCustomPath = process.env.CHROME_BIN || process.env.CHROMIUM_PATH;
  if (envCustomPath && fs.existsSync(/*turbopackIgnore: true*/ envCustomPath)) {
    return envCustomPath;
  }

  const localAppData = process.env.LOCALAPPDATA;
  const candidates: Array<string | null> = [
    // Windows
    String.raw`C:\Program Files\Google\Chrome\Application\chrome.exe`,
    String.raw`C:\Program Files (x86)\Google\Chrome\Application\chrome.exe`,
    String.raw`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`,
    String.raw`C:\Program Files\Microsoft\Edge\Application\msedge.exe`,
    localAppData
      ? path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe')
      : null,
    localAppData
      ? path.join(
          localAppData,
          'Microsoft',
          'Edge',
          'Application',
          'msedge.exe',
        )
      : null,
    // Linux / Unix / BSD standard & package paths
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium-browser',
    '/usr/bin/chromium',
    '/usr/local/bin/google-chrome',
    '/usr/local/bin/chromium',
    '/usr/local/bin/chrome',
    '/opt/google/chrome/google-chrome',
    '/opt/google/chrome/chrome',
    // macOS (UNIX 03)
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ];

  for (const p of candidates) {
    if (p && fs.existsSync(/*turbopackIgnore: true*/ p)) {
      return p;
    }
  }
  return null;
};

const MIN_MEANINGFUL_TEXT_LENGTH = 80;

/**
 * Rejects dumps that are structurally HTML but carry no real page content - most
 * notably Chrome's own built-in "image viewer" wrapper (`<html><body><img ...></body></html>`)
 * that --dump-dom produces when the target URL actually served an image instead of a page
 * (e.g. an anti-bot / age-gate placeholder). A raw byte-length check can't tell these apart
 * from a real short page, so this strips non-text tags and checks the remaining body text.
 */
export const isMeaningfulHtmlDocument = (html: string): boolean => {
  try {
    const $ = cheerio.load(html);
    $('script, style, img, svg, noscript, iframe, canvas').remove();
    const text = $('body').text().replace(/\s+/g, ' ').trim();
    return text.length >= MIN_MEANINGFUL_TEXT_LENGTH;
  } catch {
    return false;
  }
};

const BINARY_CONTENT_TYPE_PREFIXES = [
  'image/',
  'video/',
  'audio/',
  'font/',
  'application/pdf',
  'application/octet-stream',
  'application/zip',
];

/**
 * True when the response's Content-Type clearly indicates a non-HTML payload
 * (image, video, PDF, etc.). A response like this must never be decoded as text and
 * treated as scraped page content - that silently turns binary bytes into garbled
 * "text" that still passes a bare length check.
 */
export const isBinaryContentType = (contentType: string): boolean => {
  const ct = contentType.toLowerCase();
  return BINARY_CONTENT_TYPE_PREFIXES.some((prefix) => ct.startsWith(prefix));
};

export type PageRenderFailureReason =
  | 'non_html_content'
  | 'navigation_failed'
  | 'blocked';

interface PageRenderResult {
  html: string | null;
  reason?: PageRenderFailureReason;
  imageUrls?: string[];
}

// Statuses a WAF/anti-bot layer answers with. A challenge page served with
// one of these still renders as "meaningful" HTML (Cloudflare's 403
// "잠시만 기다리십시오…" page has plenty of text), so the status itself must
// be checked - the page text alone let it through as scraped content.
const BLOCKED_HTTP_STATUSES = new Set([401, 403, 429, 503]);

const MIN_DETAIL_IMAGE_SIDE_PX = 600;
const MAX_DETAIL_IMAGES = 20;
const LAZY_SCROLL_MAX_STEPS = 15;
const LAZY_SCROLL_STEP_DELAY_MS = 120;

/**
 * Steps through the page so lazy-loaded detail images (IntersectionObserver /
 * data-src swaps) actually load, then returns the URLs of every rendered
 * image large enough to be detail content rather than an icon/thumbnail, in
 * page order. Bounded to ~2s so it never dominates the scrape.
 */
const collectDetailImageUrls = async (page: Page): Promise<string[]> => {
  try {
    return await page.evaluate(
      async (maxSteps, stepDelay, minSide, maxImages) => {
        for (let step = 0; step < maxSteps; step++) {
          window.scrollBy(0, window.innerHeight);
          await new Promise((resolve) => setTimeout(resolve, stepDelay));
          if (
            window.scrollY + window.innerHeight >=
            document.body.scrollHeight
          ) {
            break;
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 400));
        // Images wrapped in a navigating link are recommendation cards or
        // event banners, not this product's own detail images (measured on
        // musinsa: every linked large image pointed to another product/event).
        const urls = Array.from(document.images)
          .filter(
            (img) =>
              img.naturalWidth >= minSide && img.naturalHeight >= minSide,
          )
          .filter((img) => {
            const href = img.closest('a[href]')?.getAttribute('href') ?? '';
            return !href || href.startsWith('#') || href.startsWith('javascript:');
          })
          .map((img) => img.currentSrc || img.src)
          .filter((src) => /^https?:\/\//.test(src));
        return Array.from(new Set(urls)).slice(0, maxImages);
      },
      LAZY_SCROLL_MAX_STEPS,
      LAZY_SCROLL_STEP_DELAY_MS,
      MIN_DETAIL_IMAGE_SIDE_PX,
      MAX_DETAIL_IMAGES,
    );
  } catch {
    return [];
  }
};

let sharedBrowserPromise: Promise<Browser> | null = null;

/**
 * Lazily launches one shared headless browser instance and reuses it across
 * scrape requests (new tabs are opened/closed per request, not new browser
 * processes) - avoids paying Chrome's cold-start cost on every single scrape.
 * Relaunches automatically if the previous instance died/disconnected.
 */
const getSharedBrowser = async (): Promise<Browser | null> => {
  const executablePath = getBrowserExecutablePath();
  if (!executablePath) return null;

  sharedBrowserPromise ||= puppeteer
    .launch({
      executablePath,
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--disable-extensions',
        '--disable-background-networking',
        '--disable-sync',
        '--disable-default-apps',
        '--mute-audio',
        '--no-first-run',
        '--no-default-browser-check',
      ],
    })
    .catch((err) => {
      sharedBrowserPromise = null;
      throw err;
    });

  try {
    const browser = await sharedBrowserPromise;
    if (!browser.connected) {
      sharedBrowserPromise = null;
      return getSharedBrowser();
    }
    return browser;
  } catch {
    sharedBrowserPromise = null;
    return null;
  }
};

/**
 * Renders the target URL with a real headless browser (full JS/CSR/SPA/AJAX
 * execution), waiting for the network to actually settle instead of a fixed
 * timer, and reads the true response Content-Type so a non-HTML response
 * (image, PDF, CDN error object, etc.) is reported as a distinct, honest
 * failure reason rather than guessed from content length.
 *
 * Uses 'networkidle2' (allow up to 2 lingering connections) rather than the
 * stricter 'networkidle0' - confirmed via live testing that real commerce
 * sites commonly keep a background connection alive indefinitely (analytics
 * beacon, chat widget heartbeat), which means 'networkidle0' never actually
 * fires and the navigation times out even though the real product content
 * (e.g. the spec table) already finished rendering. A timeout here falls
 * back to fetchStaticHtml, a non-JS fetch that misses that same content -
 * so this relaxation directly avoids silently degrading to the weaker path.
 *
 * SSRF note: callers must validate `targetUrl` with assertSafePublicUrl() before calling
 * this. That check covers the initial navigation only - the browser's own in-page
 * redirects are not re-validated per-hop the way fetchStaticHtml's manual redirect loop
 * is. Acceptable residual risk for now since it requires the target page to actively
 * redirect somewhere internal; revisit with a validating proxy (--proxy-server) if that
 * scenario becomes a real concern.
 */
const renderWithHeadlessBrowser = async (
  targetUrl: string,
): Promise<PageRenderResult> => {
  const browser = await getSharedBrowser();
  if (!browser) return { html: null };

  const page = await browser.newPage();
  try {
    await page.setUserAgent(withToolIdentity(await browser.userAgent()));
    await page.setExtraHTTPHeaders({
      'Accept-Language': 'ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7',
    });
    await page.setViewport({ width: 1280, height: 1600 });

    const response = await page.goto(targetUrl, {
      waitUntil: 'networkidle2',
      timeout: HEADLESS_NAV_TIMEOUT_MS,
    });

    if (!response) {
      return { html: null, reason: 'navigation_failed' };
    }

    if (BLOCKED_HTTP_STATUSES.has(response.status())) {
      return { html: null, reason: 'blocked' };
    }

    const contentType = response.headers()['content-type'] || '';
    if (isBinaryContentType(contentType)) {
      return { html: null, reason: 'non_html_content' };
    }

    const imageUrls = await collectDetailImageUrls(page);
    const html = await page.content();
    if (!isMeaningfulHtmlDocument(html)) {
      return { html: null, reason: 'non_html_content' };
    }

    return { html, imageUrls };
  } catch {
    return { html: null, reason: 'navigation_failed' };
  } finally {
    await page.close().catch(() => {});
  }
};

/**
 * Fetches a URL with manual redirect handling. Each hop (including redirect
 * targets) is re-validated by assertSafePublicUrl - a URL can pass the initial
 * SSRF check and still redirect to a blocked internal address, so the check
 * must be repeated on every hop, not just the first one.
 */
interface FetchAttemptResult {
  ok: boolean;
  status: number;
  html: string;
  nonHtmlDetected?: boolean;
  blocked?: boolean;
}

const fetchFollowingSafeRedirects = async (
  startUrl: string,
  headers: Record<string, string>,
): Promise<FetchAttemptResult> => {
  let currentUrl = startUrl;
  let lastStatus = 0;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertSafePublicUrl(currentUrl);

    const res = await appFetch(currentUrl, {
      timeout: 8000,
      headers,
      redirect: 'manual',
    });
    lastStatus = res.status;

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) break;
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }

    if (res.ok) {
      const contentType = res.headers.get('content-type') || '';
      if (isBinaryContentType(contentType)) {
        // Server returned an image/video/pdf/etc. instead of a page - never
        // decode this as text, it would just produce garbled "content".
        return {
          ok: false,
          status: res.status,
          html: '',
          nonHtmlDetected: true,
        };
      }
      const html = await res.text();
      return { ok: true, status: res.status, html };
    }
    break;
  }

  return { ok: false, status: lastStatus || 500, html: '' };
};

const fetchStaticHtml = async (
  cleanUrl: string,
): Promise<FetchAttemptResult> => {
  try {
    const result = await fetchFollowingSafeRedirects(cleanUrl, FETCH_HEADERS);
    // A refusal is final - no retry with another identity.
    if (BLOCKED_HTTP_STATUSES.has(result.status)) {
      return { ...result, blocked: true };
    }
    // No raw-HTML keyword sniffing here: `includes('robot')` matched every
    // page carrying <meta name="robots">. Challenge/error pages are caught
    // after parsing by isBotBlockedOrErrorPage on the title/body text.
    if (result.ok && isMeaningfulHtmlDocument(result.html)) return result;
    return { ...result, ok: false, html: '' };
  } catch (err) {
    if (err instanceof SsrfBlockedError) throw err;
    return { ok: false, status: 500, html: '' };
  }
};

const toPrimitiveString = (val: unknown): string => {
  if (
    typeof val === 'string' ||
    typeof val === 'number' ||
    typeof val === 'boolean'
  ) {
    return String(val).trim();
  }
  return '';
};

const SCHEMA_KEY_LABELS: Record<string, string> = {
  '@type': '데이터유형(Type)',
  name: '제목/이름',
  headline: '헤드라인',
  description: '상세설명',
  articleBody: '본문내용',
  author: '작성자/저자',
  publisher: '발행자/출판사',
  datePublished: '게시일자',
  dateModified: '수정일자',
  brand: '브랜드',
  model: '모델명',
  sku: 'SKU/품목번호',
  gtin: 'GTIN/바코드',
  category: '카테고리',
  inLanguage: '언어',
  url: '공식URL',
};

const extractEntityName = (val: unknown): string => {
  if (typeof val === 'object' && val !== null) {
    const obj = val as Record<string, unknown>;
    return toPrimitiveString(obj.name || obj.title || '');
  }
  return toPrimitiveString(val);
};

const extractFaqEntities = (
  mainEntity: unknown,
  specs: ScrapedSpecItem[],
): void => {
  if (!Array.isArray(mainEntity)) return;
  for (const item of mainEntity) {
    if (typeof item === 'object' && item !== null) {
      const q = item as Record<string, unknown>;
      const question = toPrimitiveString(q.name);
      const answerObj = q.acceptedAnswer as Record<string, unknown> | undefined;
      const answer = toPrimitiveString(
        answerObj?.text || answerObj?.name || '',
      );
      if (question && answer) {
        specs.push({ key: `Q&A: ${question}`, value: answer });
      }
    }
  }
};

const extractOffersPrice = (
  offers: unknown,
  specs: ScrapedSpecItem[],
): void => {
  const offerList = Array.isArray(offers) ? offers : [offers];
  for (const entry of offerList) {
    if (typeof entry !== 'object' || entry === null) continue;
    const o = entry as Record<string, unknown>;
    const price = toPrimitiveString(o.price || o.lowPrice);
    if (price) {
      const currency = toPrimitiveString(o.priceCurrency) || 'KRW';
      specs.push({ key: '가격', value: `${price} ${currency}` });
      return;
    }
  }
};

const extractAdditionalProperties = (
  addProps: unknown,
  specs: ScrapedSpecItem[],
): void => {
  if (!Array.isArray(addProps)) return;
  for (const prop of addProps) {
    if (typeof prop === 'object' && prop !== null) {
      const p = prop as Record<string, unknown>;
      const pName = toPrimitiveString(p.name);
      const pVal = toPrimitiveString(p.value);
      if (pName && pVal) {
        specs.push({ key: pName, value: pVal });
      }
    }
  }
};

const NOISE_JSONLD_TYPES = new Set([
  'Person',
  'Organization',
  'WebSite',
  'WebPage',
  'BreadcrumbList',
  'SiteNavigationElement',
  'ContactPoint',
]);

/**
 * Site-wide org/nav schema entries (e.g. a mistagged `Person` block describing
 * the seller, not the product) get mixed into the same `@graph` as the real
 * Product entry. Treating their fields as VERIFIED_SPEC ground truth actively
 * misleads the model, so they're skipped entirely rather than labeled.
 */
const isNoiseJsonLdType = (type: unknown): boolean => {
  const types = Array.isArray(type) ? type : [type];
  return types.some((t) => typeof t === 'string' && NOISE_JSONLD_TYPES.has(t));
};

const parseGenericJsonLd = (it: Record<string, unknown>): ScrapedSpecItem[] => {
  if (isNoiseJsonLdType(it['@type'])) return [];

  const specs: ScrapedSpecItem[] = [];

  for (const [rawKey, rawVal] of Object.entries(it)) {
    if (
      rawKey === '@context' ||
      rawKey === 'additionalProperty' ||
      rawKey === 'mainEntity' ||
      rawKey === 'offers'
    ) {
      continue;
    }

    const label = SCHEMA_KEY_LABELS[rawKey] || rawKey;
    const strVal =
      typeof rawVal === 'object' && rawVal !== null
        ? extractEntityName(rawVal)
        : toPrimitiveString(rawVal);

    if (strVal && strVal.length > 0 && strVal.length < 1000) {
      specs.push({ key: label, value: strVal });
    }
  }

  extractOffersPrice(it.offers, specs);
  extractAdditionalProperties(it.additionalProperty, specs);
  extractFaqEntities(it.mainEntity, specs);

  return specs;
};

const parseJsonItems = (rawJson: string, specs: ScrapedSpecItem[]): void => {
  try {
    const parsed = JSON.parse(rawJson);
    const rawItems = parsed['@graph'] || parsed;
    const items = Array.isArray(rawItems) ? rawItems : [rawItems];
    for (const item of items) {
      if (typeof item === 'object' && item !== null) {
        specs.push(...parseGenericJsonLd(item as Record<string, unknown>));
      }
    }
  } catch {
    // Ignore malformed JSON
  }
};

export const extractJsonLdSpecs = ($: cheerio.CheerioAPI): ScrapedSpecItem[] => {
  const specs: ScrapedSpecItem[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    const rawJson = $(el).text().trim();
    if (rawJson) {
      parseJsonItems(rawJson, specs);
    }
  });
  return specs;
};

export interface ExistingJsonLdSummary {
  types: string[];
  fields: string[];
}

/**
 * Reports whether the page already has a genuine (non-noise) JSON-LD block
 * and what it covers - a separate, lighter pass than extractJsonLdSpecs
 * above, which flattens JSON-LD into spec key/value pairs and loses the "a
 * Product-shaped JSON-LD block exists at all" signal. Feeds
 * formatGroundTruthText's [EXISTING_JSONLD_STATUS] line so the AS-IS
 * diagnosis (geoAudit) can ground its JSON-LD 존재/부재 claim in real
 * evidence instead of guessing - see SYSTEM_PROMPT's AS-IS GEO AUDIT section
 * in lib/ai/route-helpers.ts.
 */
/**
 * Adds one JSON-LD item's non-noise @type(s) and field names into the
 * running summary sets. Split out from summarizeExistingJsonLd purely to
 * keep that function's cognitive complexity within SonarQube's limit - same
 * split pattern as parseJsonItems/parseGenericJsonLd above.
 */
const collectJsonLdTypesAndFields = (
  record: Record<string, unknown>,
  types: Set<string>,
  fields: Set<string>,
): void => {
  if (isNoiseJsonLdType(record['@type'])) return;

  const typeVal = record['@type'];
  for (const t of Array.isArray(typeVal) ? typeVal : [typeVal]) {
    if (typeof t === 'string') types.add(t);
  }
  for (const key of Object.keys(record)) {
    if (key !== '@context' && key !== '@type') fields.add(key);
  }
};

export const summarizeExistingJsonLd = (
  $: cheerio.CheerioAPI,
): ExistingJsonLdSummary | null => {
  const types = new Set<string>();
  const fields = new Set<string>();

  $('script[type="application/ld+json"]').each((_, el) => {
    const rawJson = $(el).text().trim();
    if (!rawJson) return;
    try {
      const parsed = JSON.parse(rawJson);
      const rawItems = parsed['@graph'] || parsed;
      const items = Array.isArray(rawItems) ? rawItems : [rawItems];
      for (const item of items) {
        if (typeof item !== 'object' || item === null) continue;
        collectJsonLdTypesAndFields(
          item as Record<string, unknown>,
          types,
          fields,
        );
      }
    } catch {
      // Ignore malformed JSON - same failure mode as parseJsonItems above.
    }
  });

  return types.size > 0 ? { types: [...types], fields: [...fields] } : null;
};

const pushSpecPair = (
  specs: ScrapedSpecItem[],
  key: string,
  value: string,
): void => {
  const cleanKey = key.trim();
  const cleanVal = value.trim();
  if (
    cleanKey &&
    cleanVal &&
    cleanKey.length < 60 &&
    cleanVal.length < 600 &&
    !cleanKey.includes('<')
  ) {
    specs.push({ key: cleanKey, value: cleanVal });
  }
};

interface ParsedCell {
  tag: string;
  text: string;
}

const pairSequentialCells = (
  cells: ParsedCell[],
  specs: ScrapedSpecItem[],
): void => {
  let i = 0;
  while (i < cells.length) {
    const isThTdPair =
      cells[i].tag === 'th' &&
      i + 1 < cells.length &&
      cells[i + 1].tag === 'td';
    const isTdTdPair =
      cells[i].tag === 'td' &&
      i + 1 < cells.length &&
      cells[i + 1].tag === 'td' &&
      cells.length % 2 === 0;

    if (isThTdPair || isTdTdPair) {
      pushSpecPair(specs, cells[i].text, cells[i + 1].text);
      i += 2;
    } else {
      i++;
    }
  }
};

/**
 * Universal Key-Value Spec Extractor from all HTML Tables and Definition Lists using Cheerio DOM.
 */
export const extractTableSpecs = ($: cheerio.CheerioAPI): ScrapedSpecItem[] => {
  const specs: ScrapedSpecItem[] = [];

  // 1. Table rows extraction
  $('tr').each((_, tr) => {
    const cells: ParsedCell[] = [];
    $(tr)
      .find('th, td')
      .each((_, el) => {
        const text = $(el).text().replace(/\s+/g, ' ').trim();
        if (text) {
          cells.push({ tag: (el.tagName || '').toLowerCase(), text });
        }
      });

    if (cells.length >= 2) {
      pairSequentialCells(cells, specs);
    }
  });

  // 2. Definition Lists (dl > dt, dd) extraction
  $('dl').each((_, dl) => {
    $(dl)
      .find('dt')
      .each((_, dtEl) => {
        const key = $(dtEl).text().replace(/\s+/g, ' ').trim();
        const dd = $(dtEl).next('dd');
        if (dd.length > 0) {
          const val = dd.text().replace(/\s+/g, ' ').trim();
          pushSpecPair(specs, key, val);
        }
      });
  });

  return specs;
};

const extractMetadata = (
  $: cheerio.CheerioAPI,
): {
  title: string;
  metaDescription: string;
} => {
  const title =
    $('meta[property="og:title"]').attr('content') ||
    $('meta[name="twitter:title"]').attr('content') ||
    $('title').text().trim() ||
    '';

  const metaDescription =
    $('meta[property="og:description"]').attr('content') ||
    $('meta[name="twitter:description"]').attr('content') ||
    $('meta[name="description"]').attr('content') ||
    '';

  return {
    title: title.trim(),
    metaDescription: metaDescription.trim(),
  };
};

export const mergeUniqueSpecs = (
  jsonLdSpecs: ScrapedSpecItem[],
  tableSpecs: ScrapedSpecItem[],
): ScrapedSpecItem[] => {
  const specMap = new Map<string, string>();
  for (const s of [...jsonLdSpecs, ...tableSpecs]) {
    if (!specMap.has(s.key)) {
      specMap.set(s.key, s.value);
    }
  }
  return Array.from(specMap.entries()).map(([key, value]) => ({ key, value }));
};

const formatJsonLdStatusBlock = (
  existingJsonLd: ExistingJsonLdSummary | null,
): string => {
  const statusLine = existingJsonLd
    ? `Product 계열 JSON-LD 존재 - @type: ${existingJsonLd.types.join(', ')} / 필드: ${existingJsonLd.fields.join(', ')}`
    : '유효한 Product/Offer JSON-LD 스키마 없음 (스크립트 태그 미존재, 파싱 실패, 또는 노이즈 타입만 존재)';
  return `=== [EXISTING_JSONLD_STATUS (검증됨 - 이 줄에만 근거해서 판단, 추측 금지)] ===\n${statusLine}\n============================================================`;
};

export const formatGroundTruthText = (
  extractedText: string,
  parsedSpecs: ScrapedSpecItem[],
  existingJsonLd: ExistingJsonLdSummary | null,
): string => {
  const jsonLdStatusBlock = formatJsonLdStatusBlock(existingJsonLd);
  if (parsedSpecs.length === 0) return `${jsonLdStatusBlock}\n\n${extractedText}`;
  const specsBlock = parsedSpecs
    .map((s) => `• [VERIFIED_SPEC] ${s.key} : ${s.value}`)
    .join('\n');
  return `${jsonLdStatusBlock}\n\n=== [VERIFIED_GROUND_TRUTH_SPECS (DO NOT CLAIM MISSING)] ===\n${specsBlock}\n============================================================\n\n=== [BODY_TEXT_CONTENT] ===\n${extractedText}`;
};

interface ObtainHtmlResult {
  html: string | null;
  reason?: PageRenderFailureReason;
  imageUrls?: string[];
}

const obtainPageHtml = async (cleanUrl: string): Promise<ObtainHtmlResult> => {
  const headlessResult = await renderWithHeadlessBrowser(cleanUrl);
  if (headlessResult.html) {
    return { html: headlessResult.html, imageUrls: headlessResult.imageUrls };
  }

  // The site already refused us - a second request would be a retry.
  if (headlessResult.reason === 'blocked') return { html: null, reason: 'blocked' };

  const fetchRes = await fetchStaticHtml(cleanUrl);
  if (fetchRes.ok && fetchRes.html) return { html: fetchRes.html };
  if (fetchRes.blocked) return { html: null, reason: 'blocked' };

  const reason: PageRenderFailureReason | undefined =
    headlessResult.reason ??
    (fetchRes.nonHtmlDetected ? 'non_html_content' : undefined);
  return { html: null, reason };
};

export const BOT_BLOCKED_MESSAGE =
  '이 쇼핑몰은 자동 수집을 막아 두어 상품 정보를 직접 불러올 수 없습니다.';

/** Shown instead of an AI diagnosis whenever `blocked` is set. */
export const BOT_BLOCKED_SOLUTION =
  '브라우저에서 상세페이지를 끝까지 스크롤한 뒤 전체 페이지를 캡처해(Edge: Ctrl+Shift+S → 전체 페이지 → 복사) 1번 칸에 Ctrl+V로 붙여넣거나, 핵심 스펙을 3번 메모에 적어 주세요.';

const RENDER_FAILURE_MESSAGES: Record<PageRenderFailureReason, string> = {
  blocked: BOT_BLOCKED_MESSAGE,
  non_html_content:
    '해당 URL이 정상적인 상세페이지 대신 이미지·파일 형태의 응답을 반환했습니다. 사이트 서버 오류(CDN/오리진 장애)이거나 접근이 제한된 상태로 보입니다. URL을 다시 확인하거나 직접 텍스트/이미지를 입력해 주세요.',
  navigation_failed:
    '웹페이지 접근 및 브라우저 렌더링에 실패했습니다. URL을 확인하거나 직접 텍스트/이미지를 입력해 주세요.',
};

export const isBotBlockedOrErrorPage = (title: string, text: string): boolean => {
  const t = title.toLowerCase();
  if (
    t.includes('[에러]') ||
    t.includes('에러페이지') ||
    t.includes('시스템오류') ||
    t.includes('access denied') ||
    t.includes('robot check') ||
    t.includes('just a moment') ||
    t.includes('잠시만 기다리십시오') ||
    t.includes('attention required') ||
    t.includes('challenge-running')
  ) {
    return true;
  }
  if (
    text.includes('동시에 접속하는 이용자 수가 많거나') ||
    text.includes('현재 서비스 접속이 불가합니다') ||
    text.includes('비정상적인 접근이 감지되었습니다') ||
    text.includes('automated access')
  ) {
    return true;
  }
  return false;
};

/**
 * Network-free half of the scraper: turns one page's HTML into the
 * ScrapeResult that scrapeProductUrl returns ([VERIFIED_SPEC] /
 * [EXISTING_JSONLD_STATUS] ground-truth format).
 */
const parseProductHtml = (
  html: string,
  pageUrl: string,
  detailImageUrls: string[],
): ScrapeResult => {
  const $ = cheerio.load(html);

  const { title, metaDescription } = extractMetadata($);
  const jsonLdSpecs = extractJsonLdSpecs($);
  const tableSpecs = extractTableSpecs($);
  const parsedSpecs = mergeUniqueSpecs(jsonLdSpecs, tableSpecs);
  const existingJsonLd = summarizeExistingJsonLd($);

  const { text: extractedText, cleanHtml: extractedHtml } = cleanHtmlToText($);

  if (isBotBlockedOrErrorPage(title, extractedText)) {
    return {
      success: false,
      url: pageUrl,
      title,
      metaDescription,
      extractedText: '',
      blocked: true,
      error: BOT_BLOCKED_MESSAGE,
    };
  }

  if (extractedText.length < 50 && parsedSpecs.length === 0) {
    return {
      success: false,
      url: pageUrl,
      title,
      metaDescription,
      extractedText: '',
      error: '해당 URL에서 유효한 본문 텍스트를 추출할 수 없습니다.',
    };
  }

  return {
    success: true,
    url: pageUrl,
    title,
    metaDescription,
    extractedText: formatGroundTruthText(
      extractedText,
      parsedSpecs,
      existingJsonLd,
    ),
    extractedHtml,
    parsedSpecs,
    detailImageUrls,
  };
};

/**
 * @pattern Strategy Pattern / Pipeline Pattern
 * @description Universal Full-Body Content Scraper. Uses Headless Browser rendering for complete CSR/SPA/AJAX resolution, strips boilerplate, and extracts full-body text, tables, and metadata via Cheerio DOM parsing.
 */
export const scrapeProductUrl = async (
  targetUrl: string,
): Promise<ScrapeResult> => {
  try {
    const trimmed = targetUrl.trim();
    const cleanUrl =
      trimmed.startsWith('http://') || trimmed.startsWith('https://')
        ? trimmed
        : `https://${trimmed}`;

    try {
      await assertSafePublicUrl(cleanUrl);
    } catch (err) {
      const message =
        err instanceof SsrfBlockedError
          ? err.message
          : '유효하지 않은 URL입니다.';
      return {
        success: false,
        url: cleanUrl,
        title: '',
        metaDescription: '',
        extractedText: '',
        error: message,
      };
    }

    const obtainResult = await obtainPageHtml(cleanUrl);
    if (!obtainResult.html) {
      const error = obtainResult.reason
        ? RENDER_FAILURE_MESSAGES[obtainResult.reason]
        : RENDER_FAILURE_MESSAGES.navigation_failed;
      return {
        success: false,
        url: cleanUrl,
        title: '',
        metaDescription: '',
        extractedText: '',
        blocked: obtainResult.reason === 'blocked',
        error,
      };
    }
    return parseProductHtml(
      obtainResult.html,
      cleanUrl,
      obtainResult.imageUrls ?? [],
    );
  } catch (err) {
    const errorMsg =
      err instanceof Error ? err.message : 'URL 스크래핑 중 오류 발생';
    return {
      success: false,
      url: targetUrl,
      title: '',
      metaDescription: '',
      extractedText: '',
      error: errorMsg,
    };
  }
};
