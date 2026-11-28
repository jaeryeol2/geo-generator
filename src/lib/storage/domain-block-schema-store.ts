import { GeoBlockSchemaEntry } from '@/types/product';

const SCHEMA_VERSION = 1;

export const domainSchemaKey = (domain: string): string =>
  `geo_generator_domain_block_schema_v${SCHEMA_VERSION}:${domain}`;

export const getUrlDomain = (url: string): string | null => {
  try {
    return new URL(url.trim()).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
};

export const getDomainBlockSchema = (
  domain: string,
): GeoBlockSchemaEntry[] | null => {
  try {
    const raw = localStorage.getItem(domainSchemaKey(domain));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as GeoBlockSchemaEntry[]) : null;
  } catch {
    return null;
  }
};

/**
 * Add-only merge: entries already cached for this domain are kept exactly
 * as-is (same id/title/geoStandardTitle/recommendedPlacement/placementReason)
 * so every product diagnosed on the same site keeps an identical block
 * template - a block whose id isn't in the cache yet (the AI is instructed to
 * only mint a new id when this product has a fact category no cached entry
 * covers) is appended, never used to replace or reorder existing entries.
 */
export const mergeDomainBlockSchema = (
  domain: string,
  blocks: GeoBlockSchemaEntry[],
): void => {
  try {
    const existing = getDomainBlockSchema(domain) || [];
    const existingIds = new Set(existing.map((b) => b.id));
    const additions = blocks.filter((b) => !existingIds.has(b.id));
    if (additions.length === 0 && existing.length > 0) return;
    localStorage.setItem(
      domainSchemaKey(domain),
      JSON.stringify([...existing, ...additions]),
    );
  } catch {
    // Storage full/unavailable - next generation just won't have a cached template.
  }
};
