import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { PipelineBoard } from '@/components/admin/PipelineBoard';

export const metadata: Metadata = { title: 'Pipeline' };

export const instant = false;

export default async function AdminOrdersPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/orders');
  if (user.role !== 'admin') redirect('/account');

  return <PipelineBoard />;
}
