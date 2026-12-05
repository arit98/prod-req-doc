import { getSessionUser } from '../../lib/auth/session';
import { HeaderShell } from './HeaderShell';

/** Server boundary: resolves the session once per request, passes it down. */
export async function SiteHeader() {
  const user = await getSessionUser();
  return <HeaderShell user={user} />;
}
