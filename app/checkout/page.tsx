import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CheckoutSuspense } from '@/components/checkout/Checkout';

export const metadata: Metadata = { title: 'Checkout' };

/**
 * The checkout reads its design from the query string, so the search param is
 * consumed inside a client component — wrapped in Suspense for static prerender.
 */
export const instant = false;

export default function CheckoutPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl px-4 py-24 font-mono text-xs text-paper/50">Loading checkout…</div>}>
      <CheckoutSuspense />
    </Suspense>
  );
}
