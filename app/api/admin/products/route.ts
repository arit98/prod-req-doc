import { z } from 'zod';
import { getSessionUser } from '@/lib/auth/session';
import { createProduct, getProductByIdOrSlug, listProducts } from '@/lib/db/products';
import { badRequest, conflict, forbidden, json, readJson, unauthorized, zodDetails } from '@/lib/http';

const createProductSchema = z.object({
  id: z.string().trim().min(1).max(120).optional(),
  slug: z
    .string()
    .trim()
    .min(1, 'Slug is required.')
    .max(120)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain only lowercase letters, numbers, and hyphens.'),
  division: z.string().trim().min(1, 'Division is required.').max(64),
  name: z.string().trim().min(1, 'Name is required.').max(200),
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
 * Admin product listing (includes inactive products).
 */
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (user.role !== 'admin') return forbidden('Admin access required.');

  const { searchParams } = new URL(request.url);
  const division = searchParams.get('division')?.trim() || undefined;
  const products = await listProducts({ division, includeInactive: true });
  return json({ products });
}

/**
 * Admin: create a new dynamic product.
 */
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (user.role !== 'admin') return forbidden('Admin access required.');

  const parsed = await readJson<unknown>(request);
  if ('response' in parsed) return parsed.response;

  const body = createProductSchema.safeParse(parsed.body);
  if (!body.success) return badRequest('Check the highlighted fields.', zodDetails(body.error));

  const existing = await getProductByIdOrSlug(body.data.slug, { includeInactive: true });
  if (existing) {
    return conflict('A product with that slug already exists.');
  }

  const product = await createProduct(body.data);
  return json({ product }, { status: 201 });
}
