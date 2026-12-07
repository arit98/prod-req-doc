import { z } from 'zod';
import { verifyEmailToken } from '@/lib/auth/verification';
import { badRequest, json, readJson, zodDetails } from '@/lib/http';

const schema = z.object({
  token: z.string().trim().min(1, 'Verification token is required.'),
});

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get('token') ?? '';
  const result = await verifyEmailToken(token);
  if (!result.ok) {
    return badRequest(result.error);
  }
  return json({ ok: true, message: 'Email verified. You can now sign in.' });
}

export async function POST(request: Request) {
  const parsed = await readJson<unknown>(request);
  if ('response' in parsed) return parsed.response;

  const body = schema.safeParse(parsed.body);
  if (!body.success) return badRequest('Check the highlighted fields.', zodDetails(body.error));

  const result = await verifyEmailToken(body.data.token);
  if (!result.ok) {
    return badRequest(result.error);
  }

  return json({ ok: true, message: 'Email verified. You can now sign in.' });
}
