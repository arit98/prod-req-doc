import { z } from 'zod';
import { getSessionUser } from '@/lib/auth/session';
import { getReadyDb } from '@/lib/db/bootstrap';
import type { PublicUser, UserRow } from '@/lib/db/types';
import { badRequest, forbidden, json, notFound, readJson, unauthorized, zodDetails } from '@/lib/http';

async function requireAdmin(): Promise<
  { user: { id: string; role: string }; error?: undefined } | { user?: undefined; error: Response }
> {
  const user = await getSessionUser();
  if (!user) return { error: unauthorized() };
  if (user.role !== 'admin') return { error: forbidden('Admin access required.') };
  return { user };
}

/** Customer directory with order counts, for the admin users screen. */
export async function GET() {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const db = await getReadyDb();
  const { rows } = await db.query<
    PublicUser & { order_count: number; spend_cents: number; last_order_status: string | null }
  >(
    `select u.id, u.email, u.full_name, u.company, u.phone, u.role, u.is_active,
            u.created_at, u.last_login_at,
            count(o.id)::int as order_count,
            coalesce(sum(o.total_cents) filter (where o.status <> 'cancelled'), 0)::int as spend_cents,
            (select status from orders o2 where o2.user_id = u.id order by o2.created_at desc limit 1) as last_order_status
       from users u
       left join orders o on o.user_id = u.id
      group by u.id
      order by u.created_at desc`,
  );
  return json({ users: rows });
}

const patchSchema = z.object({
  userId: z.string().uuid(),
  isActive: z.boolean().optional(),
  role: z.enum(['customer', 'admin']).optional(),
});

/**
 * Suspend, restore or promote a user.
 *
 * An admin can never demote or deactivate their own account — that would be a
 * one-click lockout of the only console able to undo it.
 */
export async function PATCH(request: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const parsed = await readJson<unknown>(request);
  if ('response' in parsed) return parsed.response;

  const body = patchSchema.safeParse(parsed.body);
  if (!body.success) return badRequest('Invalid user update.', zodDetails(body.error));

  if (body.data.userId === guard.user.id) {
    return badRequest('You cannot change your own role or access from this screen.');
  }

  const db = await getReadyDb();
  const { rows } = await db.query<UserRow>(`select * from users where id = $1`, [body.data.userId]);
  if (!rows[0]) return notFound('User not found.');

  const nextActive = body.data.isActive ?? rows[0].is_active;
  const nextRole = body.data.role ?? rows[0].role;

  const { rows: updated } = await db.query<UserRow>(
    `update users set is_active = $1, role = $2 where id = $3 returning *`,
    [nextActive, nextRole, body.data.userId],
  );

  // Revoking access must also kill every live session immediately.
  if (!nextActive) {
    await db.query(`delete from sessions where user_id = $1`, [body.data.userId]);
  }

  const { password_hash: _hash, ...safe } = updated[0];
  return json({ user: safe });
}
