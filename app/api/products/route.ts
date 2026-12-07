import { listProducts } from '@/lib/db/products';
import { json } from '@/lib/http';

/**
 * Public catalogue listing: returns active products, optionally filtered by
 * `?division=<divisionId>`.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const division = searchParams.get('division')?.trim() || undefined;
  const products = await listProducts({ division, includeInactive: false });
  return json({ products });
}
