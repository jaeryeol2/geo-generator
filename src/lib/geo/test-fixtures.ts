import type { ExtractedProductData } from '@/types/product';

/** Shared minimal-valid ExtractedProductData factory for lib/geo test files. */
export const baseProduct = (
  overrides: Partial<ExtractedProductData> = {},
): ExtractedProductData => ({
  id: 'p1',
  title: 'test product',
  brand: '',
  category: 'test category',
  summary: 'test summary',
  hasStructuredData: false,
  geoSearchTags: [],
  marketingHooks: [],
  blocks: [],
  highlights: [],
  specifications: [],
  faqs: [],
  notices: [],
  originalImages: [],
  segmentedImages: [],
  jsonLd: {},
  ...overrides,
});
