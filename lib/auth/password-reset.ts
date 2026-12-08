import crypto from 'node:crypto';
import { getReadyDb } from '@/lib/db/bootstrap';
import { hashPassword } from '@/lib/auth/password';
import { sha256Hex } from '@/lib/utils/hash';

const TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour

/**
 * Generates a fresh password reset token for `userId`, replaces any
 * previous reset tokens for that user, and returns the raw token.
 */
export async function issuePasswordResetToken(userId: string): Promise<string> {
  const db = await getReadyDb();
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS).toISOString();

  await db.query(`delete from password_reset_tokens where user_id = $1`, [userId]);
  await db.query(
    `insert into password_reset_tokens (user_id, token_hash, expires_at)
     values ($1, $2, $3)`,
    [userId, tokenHash, expiresAt],
  );

  return rawToken;
}

/**
 * Validates `rawToken`, updates the user's password hash, invalidates all
 * active sessions for that user, and consumes all pending reset tokens.
 */
export async function resetPasswordWithToken(
  rawToken: string,
  newPassword: string,
): Promise<{ ok: true; userId: string } | { ok: false; error: string }> {
  const trimmed = rawToken.trim();
  if (!trimmed) {
    return { ok: false, error: 'Reset token is missing.' };
  }

  const db = await getReadyDb();
  const tokenHash = sha256Hex(trimmed);

  const { rows } = await db.query<{ user_id: string; expires_at: string }>(
    `select user_id, expires_at
     from password_reset_tokens
     where token_hash = $1
     limit 1`,
    [tokenHash],
  );

  const record = rows[0];
  if (!record) {
    return { ok: false, error: 'This password reset link is invalid or has already been used.' };
  }

  if (new Date(record.expires_at).getTime() <= Date.now()) {
    await db.query(`delete from password_reset_tokens where user_id = $1`, [record.user_id]);
    return { ok: false, error: 'This password reset link has expired. Please request a new one.' };
  }

  const passwordHash = await hashPassword(newPassword);
  await db.query(`update users set password_hash = $1 where id = $2`, [passwordHash, record.user_id]);
  await db.query(`delete from password_reset_tokens where user_id = $1`, [record.user_id]);
  await db.query(`delete from sessions where user_id = $1`, [record.user_id]);

  return { ok: true, userId: record.user_id };
}

/** Builds the absolute password reset URL for the email body. */
export function buildPasswordResetUrl(token: string, request?: Request): string {
  let origin = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, '');
  if (!origin && request) {
    try {
      origin = new URL(request.url).origin;
    } catch {
      origin = undefined;
    }
  }
  const base = origin || 'http://localhost:3000';
  return `${base}/reset-password?token=${encodeURIComponent(token)}`;
}
