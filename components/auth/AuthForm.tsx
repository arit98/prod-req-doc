'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button, Eyebrow } from '@/components/ui/primitives';

/**
 * Shared sign-in / sign-up form.
 *
 * Lives in a client component so `useSearchParams` can read the `next` redirect
 * without forcing the whole route dynamic; the page itself stays a server
 * component that renders the shell.
 */
export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get('next');

  const [form, setForm] = useState({
    email: '',
    password: '',
    fullName: '',
    company: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [resendStatus, setResendStatus] = useState<string | null>(null);

  const isLogin = mode === 'login';
  const destination = next && next.startsWith('/') ? next : '/account';

  function update(key: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setDetails([]);
    setNeedsVerification(false);
    setResendStatus(null);
    setBusy(true);

    try {
      const res = await fetch(isLogin ? '/api/auth/login' : '/api/auth/signup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(
          isLogin
            ? { email: form.email, password: form.password }
            : {
              email: form.email,
              password: form.password,
              fullName: form.fullName,
              company: form.company || undefined,
            },
        ),
      });

      const data = (await res.json()) as {
        error?: string;
        details?: string[];
        requiresVerification?: boolean;
        code?: string;
      };
      if (!res.ok) {
        setError(data.error ?? 'Something went wrong.');
        setDetails(data.details ?? []);
        if (data.code === 'EMAIL_NOT_VERIFIED') {
          setNeedsVerification(true);
        }
        return;
      }

      if (data.requiresVerification) {
        setVerificationSent(true);
        return;
      }

      router.push(destination);
      router.refresh();
    } catch {
      setError('Network error — check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function resendVerification() {
    setResendStatus(null);
    try {
      const res = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: form.email }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      setResendStatus(data.message ?? data.error ?? 'Verification email sent.');
    } catch {
      setResendStatus('Could not resend verification email. Please try again.');
    }
  }

  if (verificationSent) {
    return (
      <div className="panel reg-mark w-full max-w-[26rem]">
        <div className="border-b border-line px-5 py-4">
          <Eyebrow>Verify your email</Eyebrow>
          <h1 className="display mt-2 text-2xl">Check your inbox</h1>
        </div>
        <div className="space-y-4 p-5 text-sm text-paper/75">
          <p>
            We sent a verification link to <span className="font-mono text-paper">{form.email}</span>.
            Open that link to verify your account before signing in.
          </p>
          <Link href="/login" className="mono-label inline-block text-signal hover:text-signal-2">
            Go to sign in →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="panel reg-mark w-full max-w-[26rem]">
      <div className="border-b border-line px-5 py-4">
        <Eyebrow>{isLogin ? 'Sign in' : 'New account'}</Eyebrow>
        <h1 className="display mt-2 text-2xl">
          {isLogin ? 'Welcome back' : 'Open an account'}
        </h1>
      </div>

      <form onSubmit={submit} className="space-y-4 p-5">
        {!isLogin ? (
          <label className="block">
            <span className="mono-label block text-paper/55">Full name</span>
            <input
              className="field mt-1.5"
              value={form.fullName}
              onChange={(e) => update('fullName', e.target.value)}
              autoComplete="name"
              required
              minLength={2}
              placeholder="A. Rivera"
            />
          </label>
        ) : null}

        <label className="block">
          <span className="mono-label block text-paper/55">Email</span>
          <input
            className="field mt-1.5 font-mono"
            type="email"
            value={form.email}
            onChange={(e) => update('email', e.target.value)}
            autoComplete="email"
            required
            placeholder="you@example.com"
          />
        </label>

        <label className="block">
          <div className="flex items-baseline justify-between gap-2">
            <span className="mono-label block text-paper/55">
              Password {isLogin ? null : <span className="text-paper/35">min 8 characters</span>}
            </span>
            {isLogin ? (
              <Link href="/forgot-password" className="font-mono text-xs text-signal hover:underline">
                Forgot password?
              </Link>
            ) : null}
          </div>
          <input
            className="field mt-1.5 font-mono"
            type="password"
            value={form.password}
            onChange={(e) => update('password', e.target.value)}
            autoComplete={isLogin ? 'current-password' : 'new-password'}
            required
            minLength={8}
          />
        </label>

        {!isLogin ? (
          <label className="block">
            <span className="mono-label block text-paper/55">
              Company <span className="text-paper/35">optional</span>
            </span>
            <input
              className="field mt-1.5"
              value={form.company}
              onChange={(e) => update('company', e.target.value)}
              autoComplete="organization"
              placeholder="Peak CC"
            />
          </label>
        ) : null}

        {error ? (
          <div className="border border-danger/40 bg-danger/10 p-3" role="alert">
            <div className="text-sm text-danger">{error}</div>
            {details.length ? (
              <ul className="mt-1.5 space-y-0.5">
                {details.map((line) => (
                  <li key={line} className="font-mono text-xs text-danger/80">
                    {line}
                  </li>
                ))}
              </ul>
            ) : null}
            {needsVerification ? (
              <div className="mt-2.5">
                <button
                  type="button"
                  onClick={resendVerification}
                  className="mono-label text-signal hover:text-signal-2 underline cursor-pointer"
                >
                  Resend verification email
                </button>
                {resendStatus ? (
                  <p className="mt-1 text-xs text-paper/75">{resendStatus}</p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? 'Working…' : isLogin ? 'Sign in' : 'Create account'}
        </Button>
      </form>

      <div className="border-t border-line px-5 py-4 text-sm text-paper/55">
        {isLogin ? (
          <>
            No account yet?{' '}
            <Link href="/signup" className="text-signal hover:text-signal-2">
              Create one →
            </Link>
          </>
        ) : (
          <>
            Already registered?{' '}
            <Link href="/login" className="text-signal hover:text-signal-2">
              Sign in →
            </Link>
          </>
        )}
      </div>

      {isLogin ? (
        <div className="border-t border-line bg-ink px-5 py-4">
          <div className="mono-label text-paper/40">Demo credentials</div>
          <div className="mt-2 space-y-1 font-mono text-xs leading-relaxed text-paper/60">
            <div>
              <span className="text-signal">customer</span> demo@digitalheroes.test / demo1234
            </div>
            <div>
              <span className="text-race">admin</span> admin@digitalheroes.test / admin1234
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
