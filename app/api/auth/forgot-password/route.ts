import { z } from 'zod';
import { getReadyDb } from '@/lib/db/bootstrap';
import { buildPasswordResetUrl, issuePasswordResetToken } from '@/lib/auth/password-reset';
import { sendPasswordResetEmail } from '@/lib/email/smtp';
import { badRequest, json, readJson, zodDetails } from '@/lib/http';

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
});

const GENERIC_MESSAGE =
  'If an account exists for that email address, a password reset link has been sent.';

export async function POST(request: Request) {
  const parsed = await readJson<unknown>(request);
  if ('response' in parsed) return parsed.response;

  const body = forgotPasswordSchema.safeParse(parsed.body);
  if (!body.success) {
    return badRequest('Please enter a valid email address.', zodDetails(body.error));
  }

  const email = body.data.email.toLowerCase();
  const db = await getReadyDb();
  const { rows } = await db.query<{
    id: string;
    email: string;
    full_name: string;
    is_active: boolean;
  }>(
    `select id, email, full_name, is_active
     from users
     where lower(email) = $1
     limit 1`,
    [email],
  );

  const user = rows[0];
  if (user && user.is_active) {
    const token = await issuePasswordResetToken(user.id);
    const resetUrl = buildPasswordResetUrl(token, request);
    await sendPasswordResetEmail({
      to: user.email,
      fullName: user.full_name,
      resetUrl,
    });
  }

  return json({ ok: true, message: GENERIC_MESSAGE });
}
