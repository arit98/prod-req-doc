import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { DivisionsAdmin } from '@/components/admin/DivisionsAdmin';

export const metadata: Metadata = { title: 'Divisions' };

export const instant = false;

export default async function AdminDivisionsPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/divisions');
  if (user.role !== 'admin') redirect('/account');

  return <DivisionsAdmin />;
}
