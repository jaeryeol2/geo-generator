import { ExtractedProductData, GeoSchemaRecommendation } from '@/types/product';

/**
 * @pattern Strategy Pattern
 * @description Whitelisted builders for AI-recommended schema.org types. Each builder only
 * emits a node when its required grounding facts are actually present, so an AI recommendation
 * without real backing data (rating, review count, steps) never reaches the final JSON-LD.
 */
const SCHEMA_BUILDERS: Record<
  GeoSchemaRecommendation['schemaType'],
  (facts: Record<string, string>) => Record<string, unknown> | null
> = {
  AggregateRating: (facts) => {
    if (!facts.ratingValue || !facts.reviewCount) return null;
    return {
      '@type': 'AggregateRating',
      ratingValue: facts.ratingValue,
      reviewCount: facts.reviewCount,
      bestRating: facts.bestRating || '5',
    };
  },
  HowTo: (facts) => {
    const steps = Object.keys(facts)
      .filter((key) => /^step\d+$/.test(key))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .map((key) => ({ '@type': 'HowToStep', text: facts[key] }));
    if (steps.length === 0) return null;
    return {
      '@type': 'HowTo',
      name: facts.name || '사용 방법',
      step: steps,
    };
  },
};

/**
 * Resolves AI-recommended schema types into verified nodes.
 * "aggregateRating" merges into the Product node; other types become standalone @graph nodes.
 */
const resolveSchemaRecommendations = (
  recommendations: GeoSchemaRecommendation[] | undefined,
): {
  aggregateRating: Record<string, unknown> | null;
  extraNodes: Record<string, unknown>[];
} => {
  const extraNodes: Record<string, unknown>[] = [];
  let aggregateRating: Record<string, unknown> | null = null;

  for (const rec of recommendations || []) {
    const build = SCHEMA_BUILDERS[rec.schemaType];
    const node = build?.(rec.groundingFacts);
    if (!node) continue;

    if (rec.schemaType === 'AggregateRating') {
      aggregateRating = node;
    } else {
      extraNodes.push(node);
    }
  }

  return { aggregateRating, extraNodes };
};

// segmentedImages/originalImages are always arrays (never undefined), so
// `||` alone never falls through - an empty array is truthy in JS. Check
// .length explicitly to actually prefer originalImages when there are no
// segmented images yet.
const resolveImages = (product: ExtractedProductData): string[] =>
  product.segmentedImages?.length
    ? product.segmentedImages.map((img) => img.url)
    : product.originalImages || [];

const resolveUniqueSpecs = (
  product: ExtractedProductData,
): Array<{ key: string; value: string }> => {
  const allSpecs = [
    ...(product.specifications || []),
    ...(product.blocks?.flatMap((b) => b.items) || []),
  ];
  const seenKeys = new Set<string>();
  return allSpecs.filter((spec) => {
    if (!spec.key || seenKeys.has(spec.key)) return false;
    seenKeys.add(spec.key);
    return true;
  });
};

const toAdditionalProperty = (
  uniqueSpecs: Array<{ key: string; value: string }>,
) =>
  uniqueSpecs.map((spec) => ({
    '@type': 'PropertyValue',
    name: spec.key,
    value: spec.value,
  }));

const buildProductNode = (
  product: ExtractedProductData,
  baseUrl: string,
  images: string[],
  uniqueSpecs: Array<{ key: string; value: string }>,
  aggregateRating: Record<string, unknown> | null,
): Record<string, unknown> => {
  const currency = product.price?.currency || 'KRW';
  // `??` (not `||`) - a legitimate 100%-off discounted price of 0 must stay
  // 0, not fall through to the original price like the image field bug above.
  const price = product.price?.discounted ?? product.price?.original ?? 0;

  return {
    '@type': 'Product',
    '@id': `${baseUrl}/product/${product.id}#product`,
    name: product.title,
    description: product.summary,
    brand: {
      '@type': 'Brand',
      name: product.brand || 'Original Brand',
    },
    category: product.category,
    ...(product.gtin ? { gtin: product.gtin } : {}),
    ...(product.mpn ? { mpn: product.mpn } : {}),
    ...(product.sku ? { sku: product.sku } : {}),
    image: images,
    offers: {
      '@type': 'Offer',
      priceCurrency: currency,
      price: price.toString(),
      availability: 'https://schema.org/InStock',
      itemCondition: 'https://schema.org/NewCondition',
    },
    additionalProperty: toAdditionalProperty(uniqueSpecs),
    ...(aggregateRating ? { aggregateRating } : {}),
  };
};

/**
 * Non-commerce counterpart to buildProductNode - for blog posts, event
 * pages, or company-intro content run through this tool. Deliberately omits
 * every commerce-only field (brand/offers/gtin/mpn/sku/category) since
 * asserting a price/availability/brand for content that isn't a sellable
 * item is misleading structured data, not just a cosmetic mismatch.
 * AggregateRating is a Product/Recipe/Course-shaped Schema.org property, not
 * a generic Article one, so it's never merged into this node even if
 * geoSchemaRecommendations produced one.
 */
const buildArticleNode = (
  product: ExtractedProductData,
  baseUrl: string,
  images: string[],
  uniqueSpecs: Array<{ key: string; value: string }>,
): Record<string, unknown> => ({
  '@type': 'Article',
  '@id': `${baseUrl}/${product.id}#article`,
  headline: product.title,
  description: product.summary,
  ...(product.brand ? { author: { '@type': 'Organization', name: product.brand } } : {}),
  image: images,
  additionalProperty: toAdditionalProperty(uniqueSpecs),
});

/**
 * @pattern Builder Pattern
 * @description Builds a Schema.org JSON-LD graph for the detail page: a
 * primary Product or Article node (see `contentType`) plus FAQPage and any
 * AI-recommended extra nodes (AggregateRating/HowTo). Supports Google Search
 * Rich Results & Generative AI indexing.
 */
export const generateProductJsonLd = (
  product: ExtractedProductData,
  baseUrl: string = 'https://example.com',
): Record<string, unknown> => {
  const images = resolveImages(product);
  const uniqueSpecs = resolveUniqueSpecs(product);

  const { aggregateRating, extraNodes } = resolveSchemaRecommendations(
    product.geoSchemaRecommendations,
  );

  const primaryNode =
    product.contentType === 'article'
      ? buildArticleNode(product, baseUrl, images, uniqueSpecs)
      : buildProductNode(product, baseUrl, images, uniqueSpecs, aggregateRating);

  // Schema.org FAQPage if FAQs exist - independent of contentType.
  const faqSchema = product.faqs?.length
    ? {
        '@type': 'FAQPage',
        '@id': `${baseUrl}/${product.id}#faq`,
        mainEntity: product.faqs.map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: faq.answer,
          },
        })),
      }
    : null;

  const graph = [primaryNode, faqSchema, ...extraNodes].filter(
    (node): node is Record<string, unknown> => Boolean(node),
  );

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
};

/**
 * Generates formatted <script type="application/ld+json"> tag string
 */
export const formatJsonLdScript = (jsonLd: Record<string, unknown>): string => {
  return `<script type="application/ld+json">\n${JSON.stringify(jsonLd, null, 2)}\n</script>`;
};
