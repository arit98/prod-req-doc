import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { AdminOrderDetail } from '@/components/admin/AdminOrderDetail';

export const metadata: Metadata = { title: 'Order' };

export const instant = false;

export default async function AdminOrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=/admin/orders/${id}`);
  if (user.role !== 'admin') redirect('/account');

  return <AdminOrderDetail orderId={id} />;
}
