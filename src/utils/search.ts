import type { CatalogProduct, GlassType, PartnerBrand } from '../types/forza';

/**
 * Normalizes text for accent-insensitive, case-insensitive instant search.
 */
export function normalizeSearchText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Checks whether all space-separated tokens in `query` appear in `haystack`.
 */
export function matchesSearchTokens(haystack: string, query: string): boolean {
  const normQuery = normalizeSearchText(query);
  if (!normQuery) return true;
  const normHaystack = normalizeSearchText(haystack);
  const tokens = normQuery.split(/\s+/).filter(Boolean);
  return tokens.every((token) => normHaystack.includes(token));
}

export function filterCatalogProducts(
  products: CatalogProduct[],
  brands: PartnerBrand[],
  query: string
): CatalogProduct[] {
  if (!query.trim()) return products;
  return products.filter((product) => {
    const brandName = brands.find((b) => b.id === product.brandId)?.name ?? '';
    const rawTag = product.isRawUnpainted ? 'cru sem pintura pintura terceirizada' : '';
    const searchable = [
      product.name,
      product.category,
      brandName,
      product.technicalDifferentials,
      rawTag,
    ].join(' ');
    return matchesSearchTokens(searchable, query);
  });
}

export function filterGlassTypes(
  glassTypes: GlassType[],
  query: string,
  brands: PartnerBrand[] = []
): GlassType[] {
  if (!query.trim()) return glassTypes;
  return glassTypes.filter((glass) => {
    const brandName = glass.brandId
      ? brands.find((b) => b.id === glass.brandId)?.name ?? ''
      : '';
    const searchable = `${glass.name} ${brandName} ${glass.thicknessMm}mm ${glass.thicknessMm} ${glass.pricePerM2}`;
    return matchesSearchTokens(searchable, query);
  });
}
