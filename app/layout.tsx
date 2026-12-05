import type { Metadata } from 'next';
import { Suspense } from 'react';
import './globals.css';
import { SiteFooter } from '@/components/site/SiteFooter';
import { SiteHeader } from '@/components/site/SiteHeader';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
  title: {
    default: 'Digital Heroes — parameter-driven web-to-print',
    template: '%s · Digital Heroes',
  },
  description:
    'Labels, race numbers, MTB boards, stamps, trophies and laser cutting. Configure any size, design in the browser, approve a proof, and get production-ready files.',
};

/**
 * The header resolves the session cookie, which can never be part of a
 * prerendered shell. Streaming it behind a Suspense boundary keeps every page
 * beneath this layout instant while the signed-in chrome fills in.
 */
function HeaderSlot() {
  return (
    <Suspense
      fallback={
        <div className="sticky top-0 z-40 border-b border-line bg-ink">
          <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-6">
            <span className="display text-lg leading-none sm:text-xl">
              Digital<span className="text-signal">Heroes</span>
            </span>
            <span className="mono-label text-paper/30">press room</span>
          </div>
        </div>
      }
    >
      <SiteHeader />
    </Suspense>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-screen flex-col bg-ink text-paper">
        <HeaderSlot />
        <main className="flex-1">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
