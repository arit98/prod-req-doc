import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { ProductsAdmin } from '@/components/admin/ProductsAdmin';

export const metadata: Metadata = { title: 'Products' };

export const instant = false;

export default async function AdminProductsPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/products');
  if (user.role !== 'admin') redirect('/account');

  return <ProductsAdmin />;
}
