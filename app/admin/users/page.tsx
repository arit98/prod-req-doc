import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { UsersAdmin } from '@/components/admin/UsersAdmin';

export const metadata: Metadata = { title: 'Users' };

export const instant = false;

export default async function AdminUsersPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/users');
  if (user.role !== 'admin') redirect('/account');

  return <UsersAdmin />;
}
