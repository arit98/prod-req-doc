import { z } from 'zod';
import { hashPassword } from '@/lib/auth/password';
import { createSession } from '@/lib/auth/session';
import { getReadyDb } from '@/lib/db/bootstrap';
import type { UserRow } from '@/lib/db/types';
import { badRequest, conflict, json, readJson, zodDetails } from '@/lib/http';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const schema = z.object({
  email: z
    .string()
    .trim()
    .min(5)
    .max(200)
    .refine((v) => EMAIL.test(v), 'Enter a valid email address.'),
  password: z.string().min(8, 'Use at least 8 characters.').max(200),
  fullName: z.string().trim().min(2, 'Enter your name.').max(120),
  company: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(40).optional(),
});

/**
 * Creates an account and signs the user in.
 *
 * A duplicate email returns 409 rather than leaking whether the address is
 * registered through the login endpoint — both paths answer consistently.
 */
export async function POST(request: Request) {
  const parsed = await readJson<unknown>(request);
  if ('response' in parsed) return parsed.response;

  const body = schema.safeParse(parsed.body);
  if (!body.success) return badRequest('Check the highlighted fields.', zodDetails(body.error));

  const { email, password, fullName, company, phone } = body.data;
  const db = await getReadyDb();

  try {
    const { rows } = await db.query<UserRow>(
      `insert into users (email, password_hash, full_name, company, phone, role)
       values ($1, $2, $3, $4, $5, 'customer')
       returning *`,
      [email.toLowerCase(), await hashPassword(password), fullName, company || null, phone || null],
    );
    const user = rows[0];
    await createSession(user, request.headers.get('user-agent'));
    const { password_hash: _hash, ...safe } = user;
    return json({ user: safe }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (/duplicate key|unique constraint|23505/i.test(message)) {
      return conflict('An account with that email already exists.');
    }
    console.error('[auth] signup failed:', message);
    return badRequest('Could not create the account. Please try again.');
  }
}
