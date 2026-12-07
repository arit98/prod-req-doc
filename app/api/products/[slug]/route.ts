import { getProductByIdOrSlug } from '@/lib/db/products';
import { json, notFound } from '@/lib/http';

/**
 * Public single-product lookup by `slug` or `id`.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const product = await getProductByIdOrSlug(slug, { includeInactive: false });
  if (!product) return notFound('Product not found.');
  return json({ product });
}
