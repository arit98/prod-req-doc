import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { AccountOverview } from '@/components/account/AccountOverview';

export const metadata: Metadata = { title: 'Account' };

/**
 * Reads the session server-side → must opt out of instant prerendering.
 */
export const instant = false;

export default async function AccountPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/account');
  return <AccountOverview user={user} />;
}
