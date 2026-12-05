import type { Metadata } from 'next';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { AuthForm } from '@/components/auth/AuthForm';

export const metadata: Metadata = { title: 'Create account' };

export const instant = false;

export default async function SignupPage() {
  const user = await getSessionUser();
  if (user) {
    redirect('/account');
  }

  return (
    <div className="mx-auto flex max-w-[1440px] flex-col items-center px-4 py-16 sm:px-6">
      <Suspense fallback={<div className="h-[36rem] w-full max-w-[26rem] panel" />}>
        <AuthForm mode="signup" />
      </Suspense>
    </div>
  );
}
