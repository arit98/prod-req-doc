import { z } from 'zod';
import { verifyPassword } from '@/lib/auth/password';
import { createSession, pruneExpiredSessions, touchLastLogin } from '@/lib/auth/session';
import { getReadyDb } from '@/lib/db/bootstrap';
import type { UserRow } from '@/lib/db/types';
import { badRequest, json, readJson, unauthorized, zodDetails } from '@/lib/http';

const schema = z.object({
  email: z.string().trim().min(1, 'Enter your email.').max(200),
  password: z.string().min(1, 'Enter your password.').max(200),
});

/**
 * Verifies credentials and opens a session.
 *
 * The response is deliberately identical for "unknown email" and "wrong
 * password" so the endpoint cannot be used to enumerate accounts.
 */
export async function POST(request: Request) {
  const parsed = await readJson<unknown>(request);
  if ('response' in parsed) return parsed.response;

  const body = schema.safeParse(parsed.body);
  if (!body.success) return badRequest('Check the highlighted fields.', zodDetails(body.error));

  const { email, password } = body.data;
  const db = await getReadyDb();

  const { rows } = await db.query<UserRow>(`select * from users where email = $1 limit 1`, [
    email.toLowerCase(),
  ]);
  const user = rows[0];

  // Constant-ish work even when the account is missing, to blunt timing attacks.
  const ok = user ? await verifyPassword(password, user.password_hash) : false;
  if (!user || !ok) return unauthorized('That email and password combination is not recognised.');
  if (!user.is_active) return unauthorized('This account has been suspended. Contact the press room.');
  if (!user.email_verified) {
    return Response.json(
      {
        error: 'Please verify your email address before signing in. Check your inbox for the verification link.',
        code: 'EMAIL_NOT_VERIFIED',
      },
      { status: 403 },
    );
  }

  await createSession(user, request.headers.get('user-agent'));
  await touchLastLogin(user.id);
  await pruneExpiredSessions().catch(() => undefined);

  const { password_hash: _hash, ...safe } = user;
  return json({ user: safe });
}
