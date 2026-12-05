import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { AdminFiles } from '@/components/admin/AdminFiles';

export const metadata: Metadata = { title: 'Files' };

export const instant = false;

export default async function AdminFilesPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/files');
  if (user.role !== 'admin') redirect('/account');

  return <AdminFiles />;
}
