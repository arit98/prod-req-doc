import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { OrdersList } from '@/components/account/OrdersList';

export const metadata: Metadata = { title: 'Orders' };

export const instant = false;

export default async function OrdersPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/account/orders');
  return <OrdersList user={user} />;
}
