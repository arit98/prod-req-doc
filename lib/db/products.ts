import type { DivisionId, ProductDef } from '../catalog/types';
import { getReadyDb } from './bootstrap';
import type { ProductRow } from './types';

/**
 * Converts a `ProductRow` from PostgreSQL into a full `ProductDef` with safe
 * defaults so dynamically created products work with the pricing engine and UI.
 */
export function rowToProductDef(row: ProductRow): ProductDef {
  const def = (row.definition && typeof row.definition === 'object' ? row.definition : {}) as Partial<ProductDef>;
  const sizing = (row.sizing && typeof row.sizing === 'object' ? row.sizing : {}) as Partial<ProductDef['sizing']>;
  const pricing = (row.pricing && typeof row.pricing === 'object' ? row.pricing : {}) as Partial<ProductDef['pricing']>;
  const params = Array.isArray(row.params) ? (row.params as ProductDef['params']) : [];

  return {
    ...def,
    id: row.id,
    slug: row.slug,
    division: row.division as DivisionId,
    name: row.name,
    tagline: row.tagline ?? '',
    description: row.description ?? '',
    highlights: Array.isArray(row.highlights) ? row.highlights : [],
    designable: def.designable ?? false,
    leadTimeDays: def.leadTimeDays ?? 3,
    sizing: {
      mode: sizing.mode ?? 'fixed',
      defaultW: sizing.defaultW ?? 100,
      defaultH: sizing.defaultH ?? 100,
      ...sizing,
    },
    params,
    pricing: {
      setupCents: pricing.setupCents ?? 0,
      baseUnitCents: pricing.baseUnitCents ?? 100,
      volumeTiers: Array.isArray(pricing.volumeTiers) && pricing.volumeTiers.length > 0
        ? pricing.volumeTiers
        : [{ minQty: 1, discountPct: 0, label: '1+' }],
      shippingClass: pricing.shippingClass ?? 'courier',
      ...pricing,
    },
  };
}

/**
 * Lists active (or all) products as `ProductDef` objects.
 */
export async function listProductDefs(options: ListProductsOptions = {}): Promise<ProductDef[]> {
  const rows = await listProducts(options);
  return rows.map(rowToProductDef);
}

export interface ListProductsOptions {
  division?: string;
  includeInactive?: boolean;
}

export interface CreateProductInput {
  id?: string;
  slug: string;
  division: string;
  name: string;
  tagline?: string;
  description?: string;
  highlights?: string[];
  sizing?: Record<string, unknown>;
  params?: unknown[];
  pricing?: Record<string, unknown>;
  definition?: Partial<ProductDef> & Record<string, unknown>;
  is_active?: boolean;
  sort_order?: number;
}

export type UpdateProductInput = Partial<Omit<CreateProductInput, 'id'>>;

/**
 * Lists products ordered by `sort_order` then `created_at`.
 */
export async function listProducts(options: ListProductsOptions = {}): Promise<ProductRow[]> {
  const db = await getReadyDb();
  const conditions: string[] = [];
  const values: unknown[] = [];

  if (!options.includeInactive) {
    conditions.push(`is_active = true`);
  }
  if (options.division) {
    values.push(options.division);
    conditions.push(`division = $${values.length}`);
  }

  const where = conditions.length > 0 ? `where ${conditions.join(' and ')}` : '';
  const { rows } = await db.query<ProductRow>(
    `select * from products ${where} order by sort_order asc, created_at asc`,
    values,
  );
  return rows;
}

/**
 * Fetches a single product by `id` or `slug`.
 */
export async function getProductByIdOrSlug(
  idOrSlug: string,
  options: { includeInactive?: boolean } = {},
): Promise<ProductRow | null> {
  const db = await getReadyDb();
  const activeClause = options.includeInactive ? '' : 'and is_active = true';
  const { rows } = await db.query<ProductRow>(
    `select * from products where (id = $1 or slug = $1) ${activeClause} limit 1`,
    [idOrSlug],
  );
  return rows[0] ?? null;
}

/**
 * Creates a new product in the database.
 */
export async function createProduct(input: CreateProductInput): Promise<ProductRow> {
  const db = await getReadyDb();
  const id = input.id?.trim() || `p-${input.slug}`;
  const highlights = input.highlights ?? [];
  const sizing = input.sizing ?? {};
  const params = input.params ?? [];
  const pricing = input.pricing ?? {};
  const definition = input.definition ?? {
    id,
    slug: input.slug,
    division: input.division,
    name: input.name,
    tagline: input.tagline ?? '',
    description: input.description ?? '',
    highlights,
    sizing,
    params,
    pricing,
  };

  const { rows } = await db.query<ProductRow>(
    `insert into products (
       id, slug, division, name, tagline, description,
       highlights, sizing, params, pricing, definition,
       is_active, sort_order
     )
     values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9::jsonb,$10::jsonb,$11::jsonb,$12,$13)
     returning *`,
    [
      id,
      input.slug,
      input.division,
      input.name,
      input.tagline ?? '',
      input.description ?? '',
      JSON.stringify(highlights),
      JSON.stringify(sizing),
      JSON.stringify(params),
      JSON.stringify(pricing),
      JSON.stringify(definition),
      input.is_active ?? true,
      input.sort_order ?? 0,
    ],
  );
  return rows[0];
}

/**
 * Updates an existing product by `id` or `slug`. Returns `null` if not found.
 */
export async function updateProduct(
  idOrSlug: string,
  input: UpdateProductInput,
): Promise<ProductRow | null> {
  const existing = await getProductByIdOrSlug(idOrSlug, { includeInactive: true });
  if (!existing) return null;

  const db = await getReadyDb();
  const sets: string[] = [];
  const values: unknown[] = [];

  const pushField = (col: string, val: unknown, isJson = false) => {
    values.push(isJson ? JSON.stringify(val) : val);
    sets.push(`${col} = $${values.length}${isJson ? '::jsonb' : ''}`);
  };

  if (input.slug !== undefined) pushField('slug', input.slug);
  if (input.division !== undefined) pushField('division', input.division);
  if (input.name !== undefined) pushField('name', input.name);
  if (input.tagline !== undefined) pushField('tagline', input.tagline);
  if (input.description !== undefined) pushField('description', input.description);
  if (input.highlights !== undefined) pushField('highlights', input.highlights, true);
  if (input.sizing !== undefined) pushField('sizing', input.sizing, true);
  if (input.params !== undefined) pushField('params', input.params, true);
  if (input.pricing !== undefined) pushField('pricing', input.pricing, true);
  if (input.definition !== undefined) pushField('definition', input.definition, true);
  if (input.is_active !== undefined) pushField('is_active', input.is_active);
  if (input.sort_order !== undefined) pushField('sort_order', input.sort_order);

  if (sets.length === 0) return existing;

  sets.push(`updated_at = now()`);
  values.push(existing.id);

  const { rows } = await db.query<ProductRow>(
    `update products set ${sets.join(', ')} where id = $${values.length} returning *`,
    values,
  );
  return rows[0] ?? null;
}

/**
 * Deletes a product by `id` or `slug`. Returns `true` if a row was deleted.
 */
export async function deleteProduct(idOrSlug: string): Promise<boolean> {
  const db = await getReadyDb();
  const { rows } = await db.query<{ id: string }>(
    `delete from products where id = $1 or slug = $1 returning id`,
    [idOrSlug],
  );
  return rows.length > 0;
}
