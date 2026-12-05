import { destroySession } from '@/lib/auth/session';
import { json } from '@/lib/http';

/** Clears the session cookie and deletes the token row. */
export async function POST() {
  await destroySession();
  return json({ ok: true });
}
