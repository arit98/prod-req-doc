import { getSessionUser } from '@/lib/auth/session';
import { getReadyDb } from '@/lib/db/bootstrap';
import type { AdminOrderRow } from '@/lib/db/types';
import { forbidden, json, unauthorized } from '@/lib/http';

/**
 * The internal production board: every order with enough customer / proof /
 * artifact context to render a kanban column card at a glance.
 */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (user.role !== 'admin') return forbidden('Admin access required.');

  const db = await getReadyDb();
  const { rows } = await db.query<AdminOrderRow>(
    `select o.*,
            u.full_name,
            u.email,
            u.company,
            (select product_name from order_items oi where oi.order_id = o.id order by oi.created_at limit 1) as product_name,
            (select p.version from proofs p
              join order_items oi on oi.id = p.order_item_id
              where oi.order_id = o.id and oi.active_proof_id = p.id
              order by p.version desc limit 1) as proof_version,
            (select p.status from proofs p
              join order_items oi on oi.id = p.order_item_id
              where oi.order_id = o.id and oi.active_proof_id = p.id
              order by p.version desc limit 1) as proof_status,
            (select count(*) from artifacts a where a.order_id = o.id) as artifact_count
       from orders o
       join users u on u.id = o.user_id
      order by o.created_at desc
      limit 300`,
  );

  return json({ orders: rows });
}
