import { z } from 'zod';
import { hashPassword } from '@/lib/auth/password';
import { getSessionUser } from '@/lib/auth/session';
import { getReadyDb } from '@/lib/db/bootstrap';
import type { PublicUser, UserRow } from '@/lib/db/types';
import { badRequest, conflict, forbidden, json, notFound, readJson, unauthorized, zodDetails } from '@/lib/http';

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
            u.email_verified, u.created_at, u.last_login_at,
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

const createSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120),
  company: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  role: z.enum(['customer', 'admin']).default('customer'),
  isActive: z.boolean().default(true),
  emailVerified: z.boolean().default(true),
});

/** Create a new user account from the admin console. */
export async function POST(request: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const parsed = await readJson<unknown>(request);
  if ('response' in parsed) return parsed.response;

  const body = createSchema.safeParse(parsed.body);
  if (!body.success) return badRequest('Invalid user details.', zodDetails(body.error));

  const email = body.data.email.toLowerCase();
  const db = await getReadyDb();

  const existing = await db.query<{ id: string }>(
    `select id from users where lower(email) = $1 limit 1`,
    [email],
  );
  if (existing.rows[0]) {
    return conflict('An account with that email already exists.');
  }

  const passwordHash = await hashPassword(body.data.password);
  const { rows } = await db.query<UserRow>(
    `insert into users (email, password_hash, full_name, company, phone, role, is_active, email_verified)
     values ($1, $2, $3, $4, $5, $6, $7, $8)
     returning *`,
    [
      email,
      passwordHash,
      body.data.fullName,
      body.data.company || null,
      body.data.phone || null,
      body.data.role,
      body.data.isActive,
      body.data.emailVerified,
    ],
  );

  const { password_hash: _hash, ...safe } = rows[0];
  return json({ user: safe }, { status: 201 });
}

const patchSchema = z.object({
  userId: z.string().uuid(),
  email: z.string().trim().email('Please enter a valid email address.').optional(),
  fullName: z.string().trim().min(2).max(120).optional(),
  company: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128).optional(),
  isActive: z.boolean().optional(),
  role: z.enum(['customer', 'admin']).optional(),
  emailVerified: z.boolean().optional(),
});

/**
 * Update a user's profile, password, role, or active status.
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

  if (
    body.data.userId === guard.user.id &&
    (body.data.isActive !== undefined || body.data.role !== undefined)
  ) {
    return badRequest('You cannot change your own role or access from this screen.');
  }

  const db = await getReadyDb();
  const { rows } = await db.query<UserRow>(`select * from users where id = $1`, [body.data.userId]);
  const existing = rows[0];
  if (!existing) return notFound('User not found.');

  const nextEmail = body.data.email ? body.data.email.toLowerCase() : existing.email;
  if (nextEmail !== existing.email) {
    const dup = await db.query<{ id: string }>(
      `select id from users where lower(email) = $1 and id <> $2 limit 1`,
      [nextEmail, existing.id],
    );
    if (dup.rows[0]) {
      return conflict('Another account already uses that email address.');
    }
  }

  const nextFullName = body.data.fullName ?? existing.full_name;
  const nextCompany = body.data.company === undefined ? existing.company : body.data.company || null;
  const nextPhone = body.data.phone === undefined ? existing.phone : body.data.phone || null;
  const nextActive = body.data.isActive ?? existing.is_active;
  const nextRole = body.data.role ?? existing.role;
  const nextVerified = body.data.emailVerified ?? existing.email_verified;
  const nextPasswordHash = body.data.password
    ? await hashPassword(body.data.password)
    : existing.password_hash;

  const { rows: updated } = await db.query<UserRow>(
    `update users
        set email = $1,
            full_name = $2,
            company = $3,
            phone = $4,
            password_hash = $5,
            is_active = $6,
            role = $7,
            email_verified = $8
      where id = $9
      returning *`,
    [
      nextEmail,
      nextFullName,
      nextCompany,
      nextPhone,
      nextPasswordHash,
      nextActive,
      nextRole,
      nextVerified,
      body.data.userId,
    ],
  );

  // Revoking access or resetting password must also kill live sessions.
  if (!nextActive || body.data.password) {
    await db.query(`delete from sessions where user_id = $1`, [body.data.userId]);
  }

  const { password_hash: _hash, ...safe } = updated[0];
  return json({ user: safe });
}

const deleteSchema = z.object({
  userId: z.string().uuid(),
});

/** Delete a user account (cannot delete your own admin account). */
export async function DELETE(request: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const url = new URL(request.url);
  const queryId = url.searchParams.get('userId');
  let rawBody: unknown = queryId ? { userId: queryId } : null;

  if (!rawBody) {
    const parsed = await readJson<unknown>(request);
    if ('response' in parsed) return parsed.response;
    rawBody = parsed.body;
  }

  const body = deleteSchema.safeParse(rawBody);
  if (!body.success) return badRequest('Invalid user ID.', zodDetails(body.error));

  if (body.data.userId === guard.user.id) {
    return badRequest('You cannot delete your own account.');
  }

  const db = await getReadyDb();
  const { rows } = await db.query<{ id: string }>(`delete from users where id = $1 returning id`, [
    body.data.userId,
  ]);
  if (!rows[0]) return notFound('User not found.');

  return json({ ok: true });
}
