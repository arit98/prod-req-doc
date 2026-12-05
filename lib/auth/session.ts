/**
 * Session handling — server-side sessions with an HttpOnly cookie.
 *
 * The cookie carries a random token; only its SHA-256 hash is stored, so a
 * database leak cannot be replayed as a login. All session access goes through
 * `next/headers`, which makes any page that reads it dynamic (never cached).
 */

import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { getReadyDb } from '../db/bootstrap';
import type { PublicUser, UserRow } from '../db/types';

const COOKIE_NAME = 'dh_session';
const SESSION_DAYS = 30;

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

const publicUser = (row: UserRow): PublicUser => {
  const { password_hash: _ignored, ...safe } = row;
  return safe;
};

export async function createSession(user: UserRow, userAgent?: string | null): Promise<void> {
  const db = await getReadyDb();
  const token = randomBytes(32).toString('base64url');

  await db.query(
    `insert into sessions (user_id, token_hash, user_agent, expires_at)
     values ($1, $2, $3, now() + make_interval(days => $4))`,
    [user.id, hash(token), userAgent ?? null, SESSION_DAYS],
  );

  const store = await cookies();
  store.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

/** Returns the signed-in user, or null. Safe to call from any server code. */
export async function getSessionUser(): Promise<PublicUser | null> {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (!token) return null;

  try {
    const db = await getReadyDb();
    const { rows } = await db.query<UserRow>(
      `select u.* from sessions s
         join users u on u.id = s.user_id
        where s.token_hash = $1
          and s.expires_at > now()
          and u.is_active = true
        limit 1`,
      [hash(token)],
    );
    return rows[0] ? publicUser(rows[0]) : null;
  } catch {
    // A transient DB error must not look like "logged out" mid-request.
    return null;
  }
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (token) {
    try {
      const db = await getReadyDb();
      await db.query(`delete from sessions where token_hash = $1`, [hash(token)]);
    } catch {
      /* best effort — the cookie is cleared regardless */
    }
  }
  store.delete(COOKIE_NAME);
}

/** Removes expired rows; called opportunistically on login. */
export async function pruneExpiredSessions(): Promise<void> {
  const db = await getReadyDb();
  await db.query(`delete from sessions where expires_at < now()`);
}

export async function touchLastLogin(userId: string): Promise<void> {
  const db = await getReadyDb();
  await db.query(`update users set last_login_at = now() where id = $1`, [userId]);
}
