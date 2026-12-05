import { z } from 'zod';
import { getSessionUser } from '@/lib/auth/session';
import { getReadyDb } from '@/lib/db/bootstrap';
import { badRequest, forbidden, json, readJson, unauthorized, zodDetails } from '@/lib/http';
import { createOrderFromDesign, OrderError } from '@/lib/orders/service';

const schema = z.object({
  designId: z.string().uuid('Choose a design first.'),
  shipping: z.object({
    name: z.string().trim().min(2, 'Enter a delivery name.').max(120),
    line1: z.string().trim().min(2, 'Enter a street address.').max(160),
    line2: z.string().trim().max(160).optional(),
    city: z.string().trim().min(2, 'Enter a town or city.').max(80),
    postcode: z.string().trim().min(2, 'Enter a postcode.').max(16),
    country: z.string().trim().min(2, 'Enter a country.').max(80),
  }),
  customerNote: z.string().trim().max(1000).optional(),
  /** Variable-data rows destined for the CSV merge file. */
  mergeRows: z.array(z.record(z.string(), z.union([z.string(), z.number()]))).max(5000).optional(),
});

/**
 * Turns a saved design into an order.
 *
 * Pricing is recomputed server-side from the live catalogue — the client never
 * sends a price — and the first proof version is written in the same
 * transaction, so an order can never exist without something to approve.
 */
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const parsed = await readJson<unknown>(request);
  if ('response' in parsed) return parsed.response;

  const body = schema.safeParse(parsed.body);
  if (!body.success) return badRequest('Check the order details.', zodDetails(body.error));

  const db = await getReadyDb();

  try {
    const created = await createOrderFromDesign(db, {
      userId: user.id,
      designId: body.data.designId,
      shipping: body.data.shipping,
      customerNote: body.data.customerNote ?? null,
    });

    // Merge rows belong to the line item — they drive the CSV the press loads.
    if (body.data.mergeRows?.length) {
      await db.query(`update order_items set merge_rows = $1 where order_id = $2`, [
        JSON.stringify(body.data.mergeRows),
        created.orderId,
      ]);
    }

    return json(created, { status: 201 });
  } catch (err) {
    if (err instanceof OrderError) {
      return err.status === 403 ? forbidden(err.message) : badRequest(err.message);
    }
    console.error('[checkout] failed:', err);
    return badRequest('Could not place the order. Please try again.');
  }
}
