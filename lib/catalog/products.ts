import type { ClientProduct, ProductDef } from './types';

export const PRODUCTS: ProductDef[] = [];

const BY_SLUG = new Map(PRODUCTS.map((p) => [p.slug, p]));
const BY_ID = new Map(PRODUCTS.map((p) => [p.id, p]));

export function getProduct(slug: string): ProductDef | undefined {
  return BY_SLUG.get(slug);
}

/**
 * Server → client catalogue hand-off: drops the `exclusions` resolver (server
 * only) so the client bundle never receives executable functions.
 */
export function toClientProduct(product: ProductDef): ClientProduct {
  const { exclusions: _omit, ...rest } = product;
  return rest;
}

export function getProductById(id: string): ProductDef | undefined {
  return BY_ID.get(id);
}

export function productsByDivision(division: string): ProductDef[] {
  return PRODUCTS.filter((p) => p.division === division);
}
