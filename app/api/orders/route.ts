import { getSessionUser } from '@/lib/auth/session';
import { getReadyDb } from '@/lib/db/bootstrap';
import type { CustomerOrderRow } from '@/lib/db/types';
import { json, unauthorized } from '@/lib/http';

/**
 * The signed-in customer's order history.
 *
 * One line per order, newest first, carrying the first line item's product
 * name / division for display purposes (the money columns are the authoritative
 * figures — everything here is integer minor units, GBP).
 */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const db = await getReadyDb();
  const { rows } = await db.query<CustomerOrderRow>(
    `select o.*,
            (select product_name from order_items oi where oi.order_id = o.id order by oi.created_at limit 1) as product_name,
            (select division from order_items oi where oi.order_id = o.id order by oi.created_at limit 1) as division,
            (select p.version from proofs p join order_items oi on oi.id = p.order_item_id
              where oi.order_id = o.id and oi.active_proof_id = p.id
              order by p.version desc limit 1) as proof_version,
            (select p.status from proofs p join order_items oi on oi.id = p.order_item_id
              where oi.order_id = o.id and oi.active_proof_id = p.id
              order by p.version desc limit 1) as proof_status
       from orders o
      where o.user_id = $1
      order by o.created_at desc
      limit 200`,
    [user.id],
  );

  return json({ orders: rows });
}
