import { z } from 'zod';
import { resetPasswordWithToken } from '@/lib/auth/password-reset';
import { badRequest, json, readJson, zodDetails } from '@/lib/http';

const resetPasswordSchema = z.object({
  token: z.string().trim().min(1, 'Reset token is missing.'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(128, 'Password must be 128 characters or fewer.'),
});

export async function POST(request: Request) {
  const parsed = await readJson<unknown>(request);
  if ('response' in parsed) return parsed.response;

  const body = resetPasswordSchema.safeParse(parsed.body);
  if (!body.success) {
    return badRequest('Please check your new password and try again.', zodDetails(body.error));
  }

  const result = await resetPasswordWithToken(body.data.token, body.data.password);
  if (!result.ok) {
    return badRequest(result.error);
  }

  return json({ ok: true });
}
