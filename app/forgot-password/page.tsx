'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button, Eyebrow } from '@/components/ui/primitives';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);

    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
      };

      if (!res.ok) {
        setError(data.error ?? 'Could not process your request.');
        return;
      }

      setSentMessage(
        data.message ??
          'If an account exists for that email address, a password reset link has been sent.',
      );
    } catch {
      setError('Network error — check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-14 sm:px-6">
      <div className="panel reg-mark p-7">
        <Eyebrow>Account recovery</Eyebrow>
        <h1 className="display mt-2 text-2xl text-paper">Forgot password</h1>
        <p className="mt-2 text-sm text-paper/65">
          Enter the email address for your account and we&apos;ll send you a link to reset your password.
        </p>

        {sentMessage ? (
          <div className="mt-6 space-y-4">
            <div className="border border-signal/40 bg-signal/10 p-4 text-sm text-paper">
              {sentMessage}
            </div>
            <Link href="/login" className="mono-label inline-block text-signal hover:underline">
              ← Back to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <label className="block">
              <span className="mono-label block text-paper/55">Email</span>
              <input
                className="field mt-1.5 font-mono"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
                placeholder="you@example.com"
              />
            </label>

            {error ? (
              <div className="border border-danger/40 bg-danger/10 p-3 text-sm text-danger" role="alert">
                {error}
              </div>
            ) : null}

            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? 'Sending…' : 'Send reset link'}
            </Button>

            <div className="pt-2 text-center">
              <Link href="/login" className="mono-label text-paper/55 hover:text-paper">
                ← Back to sign in
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
