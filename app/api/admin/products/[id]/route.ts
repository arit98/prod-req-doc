import { z } from 'zod';
import { getSessionUser } from '@/lib/auth/session';
import { deleteProduct, getProductByIdOrSlug, updateProduct } from '@/lib/db/products';
import { badRequest, forbidden, json, notFound, readJson, unauthorized, zodDetails } from '@/lib/http';

const updateProductSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain only lowercase letters, numbers, and hyphens.')
    .optional(),
  division: z.string().trim().min(1).max(64).optional(),
  name: z.string().trim().min(1).max(200).optional(),
  tagline: z.string().trim().max(400).optional(),
  description: z.string().trim().max(4000).optional(),
  highlights: z.array(z.string().trim().max(300)).optional(),
  sizing: z.record(z.string(), z.unknown()).optional(),
  params: z.array(z.unknown()).optional(),
  pricing: z.record(z.string(), z.unknown()).optional(),
  definition: z.record(z.string(), z.unknown()).optional(),
  is_active: z.boolean().optional(),
  sort_order: z.number().int().optional(),
});

/**
 * Admin: fetch a single product by `id` or `slug`.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (user.role !== 'admin') return forbidden('Admin access required.');

  const { id } = await context.params;
  const product = await getProductByIdOrSlug(id, { includeInactive: true });
  if (!product) return notFound('Product not found.');
  return json({ product });
}

/**
 * Admin: update a product by `id` or `slug`.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (user.role !== 'admin') return forbidden('Admin access required.');

  const { id } = await context.params;
  const parsed = await readJson<unknown>(request);
  if ('response' in parsed) return parsed.response;

  const body = updateProductSchema.safeParse(parsed.body);
  if (!body.success) return badRequest('Check the highlighted fields.', zodDetails(body.error));

  const product = await updateProduct(id, body.data);
  if (!product) return notFound('Product not found.');
  return json({ product });
}

/**
 * Admin: delete a product by `id` or `slug`.
 */
export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (user.role !== 'admin') return forbidden('Admin access required.');

  const { id } = await context.params;
  const deleted = await deleteProduct(id);
  if (!deleted) return notFound('Product not found.');
  return json({ ok: true });
}
