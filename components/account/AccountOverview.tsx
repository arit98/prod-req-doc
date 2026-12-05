'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { PublicUser, CustomerOrderRow } from '@/lib/db/types';
import { StatusChip } from '@/components/ui/StatusChip';
import { Money } from '@/components/ui/Money';
import { EmptyState } from '@/components/ui/primitives';
import { shortDate } from '@/lib/ui/status';
import { formatCents } from '@/lib/pricing/engine';

/**
 * Customer dashboard — aggregate view over the signed-in user's orders.
 * Data comes from `/api/orders` (single source: the transactional ledger).
 */
export function AccountOverview({ user }: { user: PublicUser }) {
  const router = useRouter();
  const [orders, setOrders] = useState<CustomerOrderRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    void (async () => {
      const res = await fetch('/api/orders');
      const data = (await res.json().catch(() => ({}))) as { orders?: CustomerOrderRow[]; error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Could not load your orders.');
        return;
      }
      setOrders(data.orders ?? []);
      setError(null);
    })();
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const awaiting = (orders ?? []).filter((o) => o.status === 'awaiting_approval');
  const live = (orders ?? []).filter((o) => !['completed', 'cancelled'].includes(o.status));
  const spend = (orders ?? [])
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + o.total_cents, 0);

  const firstName = user.full_name.split(' ')[0];

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <p className="mono-label text-signal">Customer panel</p>
          <h1 className="display text-3xl text-paper">Hey, {firstName}</h1>
          <p className="mt-2 text-sm text-paper/55">{user.email}</p>
        </div>
        <Link href="/products" className="mono-label border border-line px-3 py-2 text-paper/70 transition-colors hover:border-paper/40 hover:text-paper">
          Start a new job
        </Link>
      </header>

      {error ? <p className="mt-4 text-sm text-danger" role="alert">{error}</p> : null}

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Orders placed" value={String((orders ?? []).length)} />
        <Stat label="Awaiting proof" value={String(awaiting.length)} tone="warn" />
        <Stat label="In production" value={String(live.filter((o) => ['approved', 'queued', 'in_production', 'finishing', 'quality_check'].includes(o.status)).length)} tone="ok" />
        <Stat label="Total spend" value={<Money cents={spend} />} />
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="panel">
          <div className="border-b border-line px-4 py-3">
            <h2 className="mono-label text-paper/55">Recent orders</h2>
          </div>
          {orders && orders.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-xs">
                <thead>
                  <tr className="border-b border-line text-paper/35">
                    <th className="px-4 py-3 font-mono">Order</th>
                    <th className="px-4 py-3 font-mono">Product</th>
                    <th className="px-4 py-3 font-mono">Placed</th>
                    <th className="px-4 py-3 font-mono">Total</th>
                    <th className="px-4 py-3 font-mono">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.slice(0, 5).map((o) => (
                    <tr key={o.id} className="border-b border-line-soft last:border-0 hover:bg-ink-3/40">
                      <td className="px-4 py-3 text-paper/80">{o.order_number}</td>
                      <td className="px-4 py-3 text-paper/60">{o.product_name ?? '—'}</td>
                      <td className="px-4 py-3 text-paper/45">{shortDate(o.created_at)}</td>
                      <td className="px-4 py-3 text-paper tabular-nums">{format(o.total_cents)}</td>
                      <td className="px-4 py-3">
                        <StatusChip status={o.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-6">
              <EmptyState
                title="No orders yet"
                hint="Design your first label, race number, board, stamp, trophy or laser piece and it will show up here."
                action={
                  <Link href="/products" className="mono-label bg-signal px-4 py-2.5 text-ink transition-colors hover:bg-signal-2">
                    Browse the catalogue
                  </Link>
                }
              />
            </div>
          )}
        </section>

        <aside className="space-y-6">
          <section className="panel">
            <div className="border-b border-line px-4 py-3">
              <h2 className="mono-label text-paper/55">Needs your action</h2>
            </div>
            <div className="p-4">
              {awaiting.length ? (
                <ul className="space-y-3">
                  {awaiting.slice(0, 3).map((o) => (
                    <li key={o.id} className="border-b border-line-soft pb-3 last:border-0 last:pb-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-mono text-xs text-paper/80">{o.order_number}</span>
                        <StatusChip status={o.status} />
                      </div>
                      <p className="mt-1 text-sm text-paper/55">{o.product_name ?? 'Product'}</p>
                      <Link href={`/account/orders/${o.id}`} className="mono-label mt-2 inline-block text-signal hover:text-signal-2">
                        Review proof v{o.proof_version} →
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-paper/45">Nothing waiting on you — the press room is clear.</p>
              )}
            </div>
          </section>

          <section className="panel">
            <div className="border-b border-line px-4 py-3">
              <h2 className="mono-label text-paper/55">Saved designs</h2>
            </div>
            <div className="p-4">
              <Link href="/account/designs" className="mono-label text-signal hover:text-signal-2">
                Open your design library →
              </Link>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: 'warn' | 'ok' }) {
  return (
    <div className="panel p-4">
      <div className="mono-label text-paper/40">{label}</div>
      <div className={`mt-2 font-mono text-2xl tabular-nums ${tone === 'warn' ? 'text-warn' : tone === 'ok' ? 'text-ok' : 'text-paper'}`}>{value}</div>
    </div>
  );
}

function format(cents: number): string {
  return formatCents(cents);
}
