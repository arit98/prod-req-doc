import { z } from 'zod';
import { buildVerificationUrl, issueVerificationToken } from '@/lib/auth/verification';
import { getReadyDb } from '@/lib/db/bootstrap';
import type { UserRow } from '@/lib/db/types';
import { sendVerificationEmail } from '@/lib/email/smtp';
import { badRequest, json, readJson, zodDetails } from '@/lib/http';

const schema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
});

export async function POST(request: Request) {
  const parsed = await readJson<unknown>(request);
  if ('response' in parsed) return parsed.response;

  const body = schema.safeParse(parsed.body);
  if (!body.success) return badRequest('Check the highlighted fields.', zodDetails(body.error));

  const db = await getReadyDb();
  const { rows } = await db.query<UserRow>(
    `select * from users where email = $1 limit 1`,
    [body.data.email.toLowerCase()],
  );
  const user = rows[0];

  if (user && !user.email_verified && user.is_active) {
    const token = await issueVerificationToken(user.id);
    const verifyUrl = buildVerificationUrl(token, request);
    await sendVerificationEmail({
      to: user.email,
      fullName: user.full_name,
      verifyUrl,
    });
  }

  return json({
    ok: true,
    message: 'If an unverified account exists for that email, a verification link has been sent.',
  });
}
