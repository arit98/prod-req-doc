'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ButtonLink, Eyebrow } from '@/components/ui/primitives';

function VerifyEmailContent() {
  const params = useSearchParams();
  const token = params.get('token') ?? '';
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('Verifying your email address…');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Verification token is missing.');
      return;
    }

    let cancelled = false;
    fetch(`/api/auth/verify?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = (await res.json()) as { message?: string; error?: string };
        if (cancelled) return;
        if (res.ok) {
          setStatus('success');
          setMessage(data.message ?? 'Email verified. You can now sign in.');
        } else {
          setStatus('error');
          setMessage(data.error ?? 'Could not verify your email.');
        }
      })
      .catch(() => {
        if (cancelled) return;
        setStatus('error');
        setMessage('Network error — please try again.');
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <div className="panel reg-mark w-full max-w-[26rem]">
      <div className="border-b border-line px-5 py-4">
        <Eyebrow>Email verification</Eyebrow>
        <h1 className="display mt-2 text-2xl">
          {status === 'loading'
            ? 'Verifying…'
            : status === 'success'
              ? 'Email verified'
              : 'Verification failed'}
        </h1>
      </div>
      <div className="space-y-4 p-5 text-sm text-paper/75">
        <p>{message}</p>
        {status === 'success' ? (
          <ButtonLink href="/login">Sign in</ButtonLink>
        ) : status === 'error' ? (
          <Link href="/login" className="mono-label inline-block text-signal hover:text-signal-2">
            Back to sign in →
          </Link>
        ) : null}
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-[1440px] items-center justify-center px-4 py-12 sm:px-6">
      <Suspense fallback={<div className="panel p-5 text-sm text-paper/60">Loading…</div>}>
        <VerifyEmailContent />
      </Suspense>
    </div>
  );
}
