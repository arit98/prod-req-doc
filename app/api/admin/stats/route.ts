import { getSessionUser } from '@/lib/auth/session';
import { getReadyDb } from '@/lib/db/bootstrap';
import { describeBackend } from '@/lib/db/client';
import { forbidden, json, unauthorized } from '@/lib/http';

interface Stats {
  backend: string;
  orders: { status: string; count: number; total_cents: number }[];
  totals: { orders: number; open: number; revenue_cents: number; units: number; customers: number; designs: number };
  recent: {
    id: string;
    order_number: string;
    status: string;
    total_cents: number;
    quantity: number;
    created_at: string;
    full_name: string;
    product_name: string | null;
  }[];
  byDivision: { division: string; orders: number; revenue_cents: number }[];
}

/** Aggregates for the admin dashboard. All figures are integer minor units. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (user.role !== 'admin') return forbidden('Admin access required.');

  const db = await getReadyDb();

  const [byStatus, totals, recent, byDivision] = await Promise.all([
    db.query<{ status: string; count: number; total_cents: number }>(
      `select status, count(*)::int as count, coalesce(sum(total_cents),0)::int as total_cents
         from orders group by status order by count desc`,
    ),
    db.query<{ orders: number; open: number; revenue_cents: number; units: number }>(
      `select count(*)::int as orders,
              count(*) filter (where status not in ('completed','cancelled'))::int as open,
              coalesce(sum(total_cents) filter (where status <> 'cancelled'),0)::int as revenue_cents,
              coalesce(sum(quantity),0)::int as units
         from orders`,
    ),
    db.query<Stats['recent'][number]>(
      `select o.id, o.order_number, o.status, o.total_cents, o.quantity, o.created_at,
              u.full_name,
              (select product_name from order_items oi where oi.order_id = o.id order by created_at limit 1) as product_name
         from orders o join users u on u.id = o.user_id
        order by o.created_at desc limit 8`,
    ),
    db.query<{ division: string; orders: number; revenue_cents: number }>(
      `select oi.division,
              count(distinct oi.order_id)::int as orders,
              coalesce(sum(oi.line_total_cents),0)::int as revenue_cents
         from order_items oi
         join orders o on o.id = oi.order_id
        where o.status <> 'cancelled'
        group by oi.division order by revenue_cents desc`,
    ),
  ]);

  const [{ rows: customerRows }, { rows: designRows }] = await Promise.all([
    db.query<{ c: number }>(`select count(*)::int as c from users where role = 'customer'`),
    db.query<{ c: number }>(`select count(*)::int as c from designs`),
  ]);

  const t = totals.rows[0];
  const stats: Stats = {
    backend: describeBackend(),
    orders: byStatus.rows,
    totals: {
      orders: t?.orders ?? 0,
      open: t?.open ?? 0,
      revenue_cents: t?.revenue_cents ?? 0,
      units: t?.units ?? 0,
      customers: customerRows[0]?.c ?? 0,
      designs: designRows[0]?.c ?? 0,
    },
    recent: recent.rows,
    byDivision: byDivision.rows,
  };

  return json(stats);
}
