import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { OrderDetail } from '@/components/account/OrderDetail';

export const metadata: Metadata = { title: 'Order' };

export const instant = false;

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=/account/orders/${id}`);
  return <OrderDetail orderId={id} />;
}
