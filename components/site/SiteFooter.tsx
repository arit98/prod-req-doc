import Link from 'next/link';
import { Suspense } from 'react';
import { getSessionUser } from '../../lib/auth/session';
import { listDivisions } from '../../lib/db/divisions';
import { describeBackend } from '../../lib/db/client';
import { CURRENCY, TAX_LABEL, TAX_RATE } from '../../lib/pricing/engine';
import { FooterSignOutButton } from './FooterSignOutButton';

/** Module-scope so static prerendering sees one stable value. */
const CURRENT_YEAR = new Date().getFullYear();

/** Footer carries the demo credentials so any reviewer can sign straight in. */
export function SiteFooter() {
  const backend = describeBackend();

  return (
    <footer className="border-t border-line bg-ink-2">
      <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6">
        <div className="grid gap-10 md:grid-cols-4">
          <div>
            <div className="display text-xl">
              Digital<span className="text-signal">Heroes</span>
            </div>
            <p className="mt-3 max-w-[26ch] text-sm leading-relaxed text-paper/50">
              Transactional web-to-print. No subscriptions, no per-seat fees — you pay for the
              work that goes through the press.
            </p>
          </div>

          <div>
            <div className="mono-label text-paper/40">Divisions</div>
            <Suspense fallback={<ul className="mt-3 space-y-2" />}>
              <FooterDivisionsList />
            </Suspense>
          </div>

          <div>
            <div className="mono-label text-paper/40">Platform</div>
            <ul className="mt-3 space-y-2">
              {[
                { href: '/how-it-works', label: 'How it works' },
                { href: '/products', label: 'Full catalogue' },
                { href: '/account', label: 'Account & reorders' },
              ].map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="text-sm text-paper/70 transition-colors hover:text-signal">
                    {item.label}
                  </Link>
                </li>
              ))}
              <Suspense fallback={null}>
                <FooterAdminLink />
              </Suspense>
              <li>
                <Suspense
                  fallback={
                    <Link href="/login" className="text-sm text-paper/70 transition-colors hover:text-signal">
                      Sign in
                    </Link>
                  }
                >
                  <FooterAuthLink />
                </Suspense>
              </li>
            </ul>
          </div>

          <div>
            <div className="mono-label text-paper/40">Test credentials</div>
            <div className="mt-3 space-y-2 border border-line bg-ink p-3 font-mono text-xs leading-relaxed text-paper/70">
              <div>
                <span className="text-signal">customer</span> demo@digitalheroes.test
                <br />
                demo1234
              </div>
              <div className="border-t border-line pt-2">
                <span className="text-race">admin</span> admin@digitalheroes.test
                <br />
                admin1234
              </div>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-line pt-6 text-xs text-paper/40 sm:flex-row sm:items-center sm:justify-between">
          <span className="font-mono">© {CURRENT_YEAR} Digital Heroes Press Ltd.</span>
          <span className="font-mono">
            backend: <span className="text-paper/70">{backend}</span> · currency {CURRENCY} · {TAX_LABEL} {Math.round(TAX_RATE * 100)}%
          </span>
        </div>
      </div>
    </footer>
  );
}

async function FooterDivisionsList() {
  const divisions = await listDivisions();
  return (
    <ul className="mt-3 space-y-2">
      {divisions.map((division) => (
        <li key={division.id}>
          <Link
            href={`/products/${division.id}`}
            className="text-sm text-paper/70 transition-colors hover:text-signal"
          >
            {division.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}

async function FooterAdminLink() {
  const user = await getSessionUser();
  if (user?.role !== 'admin') {
    return null;
  }
  return (
    <li>
      <Link href="/admin" className="text-sm text-paper/70 transition-colors hover:text-signal">
        Production console
      </Link>
    </li>
  );
}

async function FooterAuthLink() {
  const user = await getSessionUser();
  if (user) {
    return <FooterSignOutButton />;
  }
  return (
    <Link href="/login" className="text-sm text-paper/70 transition-colors hover:text-signal">
      Sign in
    </Link>
  );
}
