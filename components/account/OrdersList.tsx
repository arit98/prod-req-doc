'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { PublicUser } from '@/lib/db/types';
import type { CustomerOrderRow } from '@/lib/db/types';
import { StatusChip } from '@/components/ui/StatusChip';
import { Money } from '@/components/ui/Money';
import { EmptyState } from '@/components/ui/primitives';
import { shortDate } from '@/lib/ui/status';
import { formatCents } from '@/lib/pricing/engine';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'awaiting_approval', label: 'Awaiting proof' },
  { id: 'approved', label: 'Approved' },
  { id: 'in_production', label: 'In production' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
] as const;

/**
 * Full order history for the signed-in customer, with status filtering.
 */
export function OrdersList({ user }: { user: PublicUser }) {
  const [orders, setOrders] = useState<CustomerOrderRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>('all');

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

  const visible = useMemo(() => {
    if (!orders) return [];
    if (filter === 'all') return orders;
    return orders.filter((o) => o.status === filter);
  }, [orders, filter]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <p className="mono-label text-signal">Customer panel</p>
          <h1 className="display text-3xl text-paper">Order history</h1>
        </div>
        <Link href="/products" className="mono-label bg-signal px-4 py-2.5 text-ink transition-colors hover:bg-signal-2">
          New job
        </Link>
      </header>

      <div className="mt-6 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`mono-label border px-3 py-1.5 transition-colors ${
              filter === f.id ? 'border-signal bg-signal/10 text-signal' : 'border-line text-paper/60 hover:border-paper/40 hover:text-paper'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error ? <p className="mt-4 text-sm text-danger" role="alert">{error}</p> : null}

      <section className="panel mt-6">
        {visible.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead>
                <tr className="border-b border-line text-paper/35">
                  <th className="px-4 py-3 font-mono">Order</th>
                  <th className="px-4 py-3 font-mono">Product</th>
                  <th className="px-4 py-3 font-mono">Qty</th>
                  <th className="px-4 py-3 font-mono">Total</th>
                  <th className="px-4 py-3 font-mono">Placed</th>
                  <th className="px-4 py-3 font-mono">Status</th>
                  <th className="px-4 py-3 font-mono" />
                </tr>
              </thead>
              <tbody>
                {visible.map((o) => (
                  <tr key={o.id} className="border-b border-line-soft last:border-0 hover:bg-ink-3/40">
                    <td className="px-4 py-3 text-paper/80">{o.order_number}</td>
                    <td className="px-4 py-3 text-paper/60">{o.product_name ?? '—'}</td>
                    <td className="px-4 py-3 text-paper/60">{o.quantity}</td>
                    <td className="px-4 py-3 text-paper tabular-nums">{format(o.total_cents)}</td>
                    <td className="px-4 py-3 text-paper/45">{shortDate(o.created_at)}</td>
                    <td className="px-4 py-3">
                      <StatusChip status={o.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/account/orders/${o.id}`} className="mono-label text-signal hover:text-signal-2">
                        Open →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-6">
            <EmptyState
              title="Nothing here"
              hint={filter === 'all' ? 'No orders yet — your placed orders will appear here.' : `No orders match “${filter}”.`}
              action={
                <Link href="/products" className="mono-label bg-signal px-4 py-2.5 text-ink transition-colors hover:bg-signal-2">
                  Design something
                </Link>
              }
            />
          </div>
        )}
      </section>
    </div>
  );
}

function format(cents: number): string {
  return formatCents(cents);
}
