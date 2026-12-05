'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { StatusDot } from '@/components/ui/StatusChip';
import { Money } from '@/components/ui/Money';
import { EmptyState } from '@/components/ui/primitives';
import { BOARD_COLUMNS, statusMeta, shortDate } from '@/lib/ui/status';
import { formatCents } from '@/lib/pricing/engine';
import type { AdminOrderRow } from '@/lib/db/types';

/**
 * Production kanban: orders travel through the pipeline column by column.
 * The hard proof gate is enforced server-side; the board is the visualisation.
 */
export function PipelineBoard() {
  const [orders, setOrders] = useState<AdminOrderRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const load = useCallback(() => {
    void (async () => {
      const res = await fetch('/api/admin/orders');
      const data = (await res.json().catch(() => ({}))) as { orders?: AdminOrderRow[]; error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Could not load the board.');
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
    const q = query.trim().toLowerCase();
    if (!q) return orders ?? [];
    return (orders ?? []).filter(
      (o) =>
        o.order_number.toLowerCase().includes(q) ||
        o.full_name.toLowerCase().includes(q) ||
        (o.product_name ?? '').toLowerCase().includes(q),
    );
  }, [orders, query]);

  const byStatus = useMemo(() => {
    const map = new Map<string, AdminOrderRow[]>();
    for (const status of BOARD_COLUMNS) map.set(status, []);
    for (const o of visible) {
      const list = map.get(o.status);
      if (list) list.push(o);
    }
    return map;
  }, [visible]);

  const sideOrders = useMemo(() => visible.filter((o) => ['on_hold', 'completed', 'cancelled'].includes(o.status)), [visible]);

  if (error) {
    return <div className="mx-auto max-w-6xl px-4 py-12"><p className="text-sm text-danger" role="alert">{error}</p></div>;
  }
  if (!orders) {
    return <div className="mx-auto max-w-6xl px-4 py-12 font-mono text-xs text-paper/50">Loading board…</div>;
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <p className="mono-label text-signal">Internal console</p>
          <h1 className="display text-3xl text-paper">Production pipeline</h1>
        </div>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search order, rider, product…"
          className="field w-full max-w-sm font-mono text-xs"
          aria-label="Search orders"
        />
      </header>

      {visible.length ? (
        <div className="mt-8 flex gap-4 overflow-x-auto pb-6">
          {BOARD_COLUMNS.map((status) => {
            const column = byStatus.get(status) ?? [];
            const meta = statusMeta(status);
            return (
              <section key={status} className="min-w-[17rem] flex-1">
                <header className={`border px-3 py-2 font-mono text-[0.65rem] uppercase tracking-wider ${meta.tone}`}>
                  <span className="flex items-center justify-between">
                    {meta.label}
                    <span className="tabular-nums">{column.length}</span>
                  </span>
                </header>
                <div className="mt-2 space-y-2">
                  {column.map((o) => (
                    <Link
                      key={o.id}
                      href={`/admin/orders/${o.id}`}
                      className="panel block p-3 transition-colors hover:border-signal/50"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-mono text-xs text-paper/90">{o.order_number}</span>
                        <Money cents={o.total_cents} />
                      </div>
                      <div className="mt-1 font-mono text-[0.65rem] text-paper/45">
                        {o.full_name} · {o.product_name ?? 'product'} × {o.quantity}
                      </div>
                      <div className="mt-2 flex items-center justify-between">
                        <StatusDot status={o.status} />
                        <span className="font-mono text-[0.65rem] text-paper/35">{shortDate(o.created_at)}</span>
                      </div>
                    </Link>
                  ))}
                  {!column.length ? <div className="border border-line border-dashed p-3 font-mono text-[0.65rem] text-paper/30">empty</div> : null}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="mt-8">
          <EmptyState title="No orders found" hint="Try a different search, or wait for the first order to be placed." />
        </div>
      )}

      {sideOrders.length ? (
        <section className="panel mt-8">
          <div className="border-b border-line px-4 py-3">
            <h2 className="mono-label text-paper/55">Hold / terminal</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead>
                <tr className="border-b border-line text-paper/35">
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Total</th>
                </tr>
              </thead>
              <tbody>
                {sideOrders.map((o) => (
                  <tr key={o.id} className="border-b border-line-soft last:border-0 hover:bg-ink-3/40">
                    <td className="px-4 py-3 text-paper/80">{o.order_number}</td>
                    <td className="px-4 py-3 text-paper/60">{o.full_name}</td>
                    <td className="px-4 py-3">
                      <StatusDot status={o.status} />
                    </td>
                    <td className="px-4 py-3 text-paper tabular-nums">{format(o.total_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function format(cents: number): string {
  return formatCents(cents);
}
