import crypto from 'node:crypto';
import { getReadyDb } from '@/lib/db/bootstrap';
import { sha256Hex } from '@/lib/utils/hash';

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

/**
 * Generates a fresh email verification token for `userId`, replaces any
 * previous tokens for that user, and returns the raw token for the email link.
 */
export async function issueVerificationToken(userId: string): Promise<string> {
  const db = await getReadyDb();
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS).toISOString();

  await db.query(`delete from email_verification_tokens where user_id = $1`, [userId]);
  await db.query(
    `insert into email_verification_tokens (user_id, token_hash, expires_at)
     values ($1, $2, $3)`,
    [userId, tokenHash, expiresAt],
  );

  return rawToken;
}

/**
 * Validates `rawToken`, marks the associated user's email as verified, and
 * consumes all pending verification tokens for that user.
 */
export async function verifyEmailToken(
  rawToken: string,
): Promise<{ ok: true; userId: string } | { ok: false; error: string }> {
  const trimmed = rawToken.trim();
  if (!trimmed) {
    return { ok: false, error: 'Verification token is missing.' };
  }

  const db = await getReadyDb();
  const tokenHash = sha256Hex(trimmed);

  const { rows } = await db.query<{ user_id: string; expires_at: string }>(
    `select user_id, expires_at
     from email_verification_tokens
     where token_hash = $1
     limit 1`,
    [tokenHash],
  );

  const record = rows[0];
  if (!record) {
    return { ok: false, error: 'This verification link is invalid or has already been used.' };
  }

  if (new Date(record.expires_at).getTime() <= Date.now()) {
    await db.query(`delete from email_verification_tokens where user_id = $1`, [record.user_id]);
    return { ok: false, error: 'This verification link has expired. Please request a new one.' };
  }

  await db.query(`update users set email_verified = true where id = $1`, [record.user_id]);
  await db.query(`delete from email_verification_tokens where user_id = $1`, [record.user_id]);

  return { ok: true, userId: record.user_id };
}

/** Builds the absolute verification URL for the email body. */
export function buildVerificationUrl(token: string, request?: Request): string {
  let origin = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, '');
  if (!origin && request) {
    try {
      origin = new URL(request.url).origin;
    } catch {
      origin = undefined;
    }
  }
  const base = origin || 'http://localhost:3000';
  return `${base}/verify-email?token=${encodeURIComponent(token)}`;
}
