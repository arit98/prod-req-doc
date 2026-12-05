import { z } from 'zod';
import { getProduct } from '@/lib/catalog/products';
import { resolveProduct } from '@/lib/catalog/resolve';
import { badRequest, json, readJson, zodDetails } from '@/lib/http';
import { quoteProduct, quoteOrderTotals } from '@/lib/pricing/engine';

const schema = z.object({
  productSlug: z.string().min(1),
  /** Raw parameter values + optional preset/width/height. */
  config: z.record(z.string(), z.unknown()).optional(),
  quantity: z.number().int().positive().max(100_000).optional(),
});

/**
 * Stateless price quote.
 *
 * Runs the exact same resolver + pricing engine the order path uses, so the
 * number rendered beside the configurator is byte-identical to the number the
 * customer is charged. Nothing here touches the database — quotes are cheap
 * enough to recompute on every keystroke.
 */
export async function POST(request: Request) {
  const parsed = await readJson<unknown>(request);
  if ('response' in parsed) return parsed.response;

  const body = schema.safeParse(parsed.body);
  if (!body.success) return badRequest('Invalid quote request.', zodDetails(body.error));

  const product = getProduct(body.data.productSlug);
  if (!product) return badRequest('Unknown product.');

  const resolved = resolveProduct(product, body.data.config ?? {});
  const quantity = body.data.quantity ?? Number(resolved.config.quantity ?? 1);

  const quote = quoteProduct(product, resolved.config, resolved.size, quantity);
  const totals = quoteOrderTotals([
    {
      lineCents: quote.lineCents,
      listLineCents: quote.listLineCents,
      shippingClass: product.pricing.shippingClass,
    },
  ]);

  return json({
    productSlug: product.slug,
    division: product.division,
    config: resolved.config,
    size: resolved.size,
    resolveErrors: resolved.errors,
    quote,
    totals,
  });
}
