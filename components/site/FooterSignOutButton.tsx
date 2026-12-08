'use client';

import { useRouter } from 'next/navigation';

/** Client sign-out action for the footer Platform link list. */
export function FooterSignOutButton() {
  const router = useRouter();

  async function signOut() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={signOut}
      className="text-sm text-paper/70 transition-colors hover:text-signal"
    >
      Sign out
    </button>
  );
}
