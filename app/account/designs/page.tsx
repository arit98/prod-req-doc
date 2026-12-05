import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { DesignsList } from '@/components/account/DesignsList';

export const metadata: Metadata = { title: 'Designs' };

export const instant = false;

export default async function DesignsPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/account/designs');
  return <DesignsList />;
}
