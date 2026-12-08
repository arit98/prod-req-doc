'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Button, Eyebrow } from '@/components/ui/primitives';

function ResetPasswordForm() {
  const params = useSearchParams();
  const token = params.get('token') ?? '';

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (!token) {
      setError('Reset token is missing. Please open the link from your email again.');
      return;
    }

    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        details?: string[];
      };

      if (!res.ok) {
        setError(data.details?.[0] ?? data.error ?? 'Could not reset password.');
        return;
      }

      setDone(true);
    } catch {
      setError('Network error — check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel reg-mark p-7">
      <Eyebrow>Account recovery</Eyebrow>
      <h1 className="display mt-2 text-2xl text-paper">Choose a new password</h1>

      {done ? (
        <div className="mt-6 space-y-4">
          <div className="border border-signal/40 bg-signal/10 p-4 text-sm text-paper">
            Your password has been updated. You can now sign in with your new password.
          </div>
          <Link
            href="/login"
            className="mono-label inline-block bg-signal px-4 py-2.5 text-ink transition-colors hover:bg-signal-2"
          >
            Sign in →
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block">
            <span className="mono-label block text-paper/55">
              New password <span className="text-paper/35">min 8 characters</span>
            </span>
            <input
              className="field mt-1.5 font-mono"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              required
              minLength={8}
            />
          </label>

          <label className="block">
            <span className="mono-label block text-paper/55">Confirm password</span>
            <input
              className="field mt-1.5 font-mono"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              required
              minLength={8}
            />
          </label>

          {error ? (
            <div className="border border-danger/40 bg-danger/10 p-3 text-sm text-danger" role="alert">
              {error}
            </div>
          ) : null}

          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? 'Updating…' : 'Update password'}
          </Button>
        </form>
      )}
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-14 sm:px-6">
      <Suspense fallback={<div className="panel reg-mark p-7 text-sm text-paper/60">Loading…</div>}>
        <ResetPasswordForm />
      </Suspense>
    </div>
  );
}
