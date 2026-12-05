import { getSessionUser } from '@/lib/auth/session';
import { json, unauthorized } from '@/lib/http';

/** Who am I? Used by the client shell after a hard refresh. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  return json({ user });
}
