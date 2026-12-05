'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { PublicUser } from '../../lib/db/types';
import { UserMenu } from './UserMenu';

const TICKER_ITEMS = [
  'NO SUBSCRIPTIONS',
  'PAY PER JOB',
  'PROOF BEFORE PRINT',
  'ANY SIZE · INSTANT PRICE',
  'PRODUCTION-READY PDF + CSV MERGE',
  'SIX DIVISIONS · ONE PRESS ROOM',
];

function BrandMark() {
  return (
    <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden="true">
      <rect x="0.5" y="0.5" width="31" height="31" fill="none" stroke="currentColor" strokeOpacity="0.4" />
      <circle cx="16" cy="16" r="9" fill="none" stroke="currentColor" strokeOpacity="0.7" />
      <path d="M16 3v26M3 16h26" stroke="currentColor" strokeOpacity="0.5" />
      <circle cx="16" cy="16" r="3.5" fill="#ff5c1a" />
    </svg>
  );
}

/**
 * Header chrome. Hides itself entirely inside the design studio so the canvas
 * gets the full viewport, and drops the marketing ticker on the admin console.
 */
export function HeaderShell({ user }: { user: PublicUser | null }) {
  const pathname = usePathname();

  if (pathname.startsWith('/studio')) return null;

  const isAdmin = pathname.startsWith('/admin');

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line bg-ink/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="group flex shrink-0 items-center gap-3 text-paper">
            <BrandMark />
            <span className="display text-lg leading-none sm:text-xl">
              Digital<span className="text-signal">Heroes</span>
            </span>
          </Link>
          <UserMenu user={user} />
        </div>
      </header>

      {!isAdmin && (
        <div className="overflow-hidden border-b border-line-soft bg-ink-2 py-1.5">
          <div className="ticker flex w-max items-center gap-10">
            {[0, 1].map((copy) => (
              <div key={copy} className="flex items-center gap-10" aria-hidden={copy === 1}>
                {TICKER_ITEMS.map((item) => (
                  <span key={item} className="mono-label flex items-center gap-10 text-paper/45">
                    {item}
                    <span className="text-signal">◆</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
