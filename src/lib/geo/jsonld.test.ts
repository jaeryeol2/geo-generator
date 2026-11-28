import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatJsonLdScript, generateProductJsonLd } from './jsonld';
import { baseProduct } from './test-fixtures';

const productNode = (jsonLd: Record<string, unknown>) =>
  (jsonLd['@graph'] as Record<string, unknown>[])[0];

test('builds a minimal Product node with sane defaults when data is sparse', () => {
  const jsonLd = generateProductJsonLd(baseProduct());
  assert.equal(jsonLd['@context'], 'https://schema.org');
  const product = productNode(jsonLd);
  assert.equal(product.name, 'test product');
  assert.equal((product.brand as { name: string }).name, 'Original Brand');
  assert.equal(
    (product.offers as { priceCurrency: string }).priceCurrency,
    'KRW',
  );
  assert.equal((product.offers as { price: string }).price, '0');
  assert.equal('gtin' in product, false);
  assert.equal('mpn' in product, false);
  assert.equal('sku' in product, false);
});

test('discounted price wins over original price, and gtin/mpn/sku appear only when present', () => {
  const jsonLd = generateProductJsonLd(
    baseProduct({
      brand: '실제 브랜드',
      price: { original: 20000, discounted: 15000, currency: 'USD' },
      gtin: '012345678905',
      mpn: 'MPN-1',
      sku: 'SKU-1',
    }),
  );
  const product = productNode(jsonLd);
  assert.equal((product.brand as { name: string }).name, '실제 브랜드');
  assert.equal((product.offers as { price: string }).price, '15000');
  assert.equal((product.offers as { priceCurrency: string }).priceCurrency, 'USD');
  assert.equal(product.gtin, '012345678905');
  assert.equal(product.mpn, 'MPN-1');
  assert.equal(product.sku, 'SKU-1');
});

test('a legitimate 100%-off discounted price of 0 stays 0, not falls back to the original price', () => {
  const jsonLd = generateProductJsonLd(
    baseProduct({ price: { original: 20000, discounted: 0, currency: 'KRW' } }),
  );
  const product = productNode(jsonLd);
  assert.equal((product.offers as { price: string }).price, '0');
});

test('image falls back to originalImages only when there are no segmentedImages', () => {
  const withSegmented = productNode(
    generateProductJsonLd(
      baseProduct({
        originalImages: ['https://cdn/orig.jpg'],
        segmentedImages: [
          {
            id: 's1',
            url: 'https://cdn/seg.jpg',
            originalName: 'a.jpg',
            section: 'hero',
            alt: 'alt text',
          },
        ],
      }),
    ),
  );
  assert.deepEqual(withSegmented.image, ['https://cdn/seg.jpg']);

  const withoutSegmented = productNode(
    generateProductJsonLd(
      baseProduct({ originalImages: ['https://cdn/orig.jpg'] }),
    ),
  );
  assert.deepEqual(withoutSegmented.image, ['https://cdn/orig.jpg']);
});

test('additionalProperty dedupes by key across specifications and block items, keeping the first', () => {
  const jsonLd = generateProductJsonLd(
    baseProduct({
      specifications: [{ key: '중량', value: '500g' }],
      blocks: [
        {
          id: 'b1',
          type: 'table',
          title: '스펙',
          items: [
            { key: '중량', value: '이 값은 무시됨(중복 키)' },
            { key: '용량', value: '1000ml' },
          ],
          recommendedPlacement: 'top',
          placementReason: 'x',
        },
      ],
    }),
  );
  const product = productNode(jsonLd);
  const props = product.additionalProperty as Array<{
    name: string;
    value: string;
  }>;
  assert.equal(props.length, 2);
  assert.deepEqual(
    props.find((p) => p.name === '중량'),
    { '@type': 'PropertyValue', name: '중량', value: '500g' },
  );
});

test('FAQPage node is omitted entirely when there are no FAQs, included when there are', () => {
  const withoutFaqs = generateProductJsonLd(baseProduct());
  assert.equal((withoutFaqs['@graph'] as unknown[]).length, 1);

  const withFaqs = generateProductJsonLd(
    baseProduct({ faqs: [{ question: 'q1', answer: 'a1' }] }),
  );
  const graph = withFaqs['@graph'] as Record<string, unknown>[];
  assert.equal(graph.length, 2);
  assert.equal(graph[1]['@type'], 'FAQPage');
});

test('AggregateRating recommendation merges into the Product node only when grounding facts are complete', () => {
  const grounded = productNode(
    generateProductJsonLd(
      baseProduct({
        geoSchemaRecommendations: [
          {
            schemaType: 'AggregateRating',
            reason: 'x',
            groundingFacts: { ratingValue: '4.8', reviewCount: '120' },
          },
        ],
      }),
    ),
  );
  assert.deepEqual(grounded.aggregateRating, {
    '@type': 'AggregateRating',
    ratingValue: '4.8',
    reviewCount: '120',
    bestRating: '5',
  });

  const ungrounded = productNode(
    generateProductJsonLd(
      baseProduct({
        geoSchemaRecommendations: [
          {
            schemaType: 'AggregateRating',
            reason: 'x',
            groundingFacts: { ratingValue: '4.8' }, // missing reviewCount
          },
        ],
      }),
    ),
  );
  assert.equal('aggregateRating' in ungrounded, false);
});

test('HowTo recommendation becomes a standalone graph node with numerically-sorted steps', () => {
  const jsonLd = generateProductJsonLd(
    baseProduct({
      geoSchemaRecommendations: [
        {
          schemaType: 'HowTo',
          reason: 'x',
          groundingFacts: {
            step10: '마지막 단계',
            step2: '두 번째 단계',
            name: '사용법',
          },
        },
      ],
    }),
  );
  const graph = jsonLd['@graph'] as Record<string, unknown>[];
  const howTo = graph.find((n) => n['@type'] === 'HowTo');
  assert.ok(howTo);
  assert.equal(howTo?.name, '사용법');
  assert.deepEqual(howTo?.step, [
    { '@type': 'HowToStep', text: '두 번째 단계' },
    { '@type': 'HowToStep', text: '마지막 단계' },
  ]);
});

test('HowTo recommendation with no stepN facts is silently dropped', () => {
  const jsonLd = generateProductJsonLd(
    baseProduct({
      geoSchemaRecommendations: [
        { schemaType: 'HowTo', reason: 'x', groundingFacts: { name: '사용법' } },
      ],
    }),
  );
  assert.equal((jsonLd['@graph'] as unknown[]).length, 1);
});

test('contentType "article" builds an Article node instead of Product, with no commerce fields', () => {
  const jsonLd = generateProductJsonLd(
    baseProduct({
      contentType: 'article',
      brand: '작성자/조직명',
      price: { original: 20000, currency: 'KRW' },
      gtin: '012345678905',
      specifications: [{ key: '취약 버전', value: 'axios@1.14.1' }],
    }),
  );
  const article = productNode(jsonLd);
  assert.equal(article['@type'], 'Article');
  assert.equal(article.headline, 'test product');
  assert.deepEqual(article.author, {
    '@type': 'Organization',
    name: '작성자/조직명',
  });
  assert.equal('offers' in article, false);
  assert.equal('brand' in article, false);
  assert.equal('gtin' in article, false);
  assert.equal('category' in article, false);
  assert.deepEqual(article.additionalProperty, [
    { '@type': 'PropertyValue', name: '취약 버전', value: 'axios@1.14.1' },
  ]);
});

test('contentType "article" omits author when brand is empty, and defaults to Product when contentType is absent/invalid', () => {
  const noBrand = productNode(
    generateProductJsonLd(baseProduct({ contentType: 'article', brand: '' })),
  );
  assert.equal('author' in noBrand, false);

  const defaulted = productNode(
    generateProductJsonLd(
      baseProduct({ contentType: undefined, price: { original: 1000, currency: 'KRW' } }),
    ),
  );
  assert.equal(defaulted['@type'], 'Product');
});

test('AggregateRating recommendation is never merged into an Article node', () => {
  const article = productNode(
    generateProductJsonLd(
      baseProduct({
        contentType: 'article',
        geoSchemaRecommendations: [
          {
            schemaType: 'AggregateRating',
            reason: 'x',
            groundingFacts: { ratingValue: '4.8', reviewCount: '120' },
          },
        ],
      }),
    ),
  );
  assert.equal('aggregateRating' in article, false);
});

test('formatJsonLdScript wraps pretty-printed JSON in a script tag', () => {
  const script = formatJsonLdScript({ a: 1 });
  assert.match(script, /^<script type="application\/ld\+json">\n/);
  assert.match(script, /\n<\/script>$/);
  assert.ok(script.includes('"a": 1'));
});
