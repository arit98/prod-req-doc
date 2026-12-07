'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { StatusChip } from '@/components/ui/StatusChip';
import { Money } from '@/components/ui/Money';
import { EmptyState } from '@/components/ui/primitives';
import { statusMeta } from '@/lib/ui/status';
import { CURRENCY, formatCents } from '@/lib/pricing/engine';

/**
 * Admin dashboard: revenue, production load and the live order mix.
 */
interface AdminStats {
  backend: string;
  orders: { status: string; count: number; total_cents: number }[];
  totals: { orders: number; open: number; revenue_cents: number; units: number; customers: number; designs: number };
  recent: {
    id: string;
    order_number: string;
    status: string;
    total_cents: number;
    quantity: number;
    created_at: string;
    full_name: string;
    product_name: string | null;
  }[];
  byDivision: { division: string; orders: number; revenue_cents: number }[];
}
export function AdminDashboard() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    void (async () => {
      try {
        const res = await fetch('/api/admin/stats');
        const data = (await res.json().catch(() => ({}))) as Partial<AdminStats> & {
          error?: string;
          stats?: AdminStats;
        };
        const resolved = data.stats ?? (data.totals ? (data as AdminStats) : null);
        if (!res.ok || !resolved) {
          setError(data.error ?? 'Could not load the dashboard.');
          return;
        }
        setStats(resolved);
        setError(null);
      } catch {
        setError('Could not load the dashboard.');
      }
    })();
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (error) {
    return <div className="mx-auto max-w-6xl px-4 py-12"><p className="text-sm text-danger" role="alert">{error}</p></div>;
  }
  if (!stats) {
    return <div className="mx-auto max-w-6xl px-4 py-12 font-mono text-xs text-paper/50">Loading dashboard…</div>;
  }

  const openOrders = stats.totals.open;
  const revenue = stats.totals.revenue_cents;

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <p className="mono-label text-signal">Internal console</p>
          <h1 className="display text-3xl text-paper">Production dashboard</h1>
        </div>
        {/* <span className="mono-label border border-line px-2 py-1 text-paper/50">backend: {stats.backend}</span> */}
        <span className="mono-label border border-line px-2 py-1 text-paper/50"><Link href="/admin/products">Products</Link></span>
      </header>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Open orders" value={String(openOrders)} />
        <StatTile label={`Revenue (${CURRENCY})`} value={<Money cents={revenue} />} tone="ok" />
        <StatTile label="Units in production" value={String(stats.totals.units)} />
        <StatTile label="Designs on file" value={String(stats.totals.designs)} />
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="panel">
          <div className="border-b border-line px-4 py-3">
            <h2 className="mono-label text-paper/55">Order status mix</h2>
          </div>
          <div className="p-4">
            {stats.orders.length ? (
              <ul className="space-y-2">
                {stats.orders.map((row) => {
                  const meta = statusMeta(row.status);
                  return (
                    <li key={row.status} className="flex items-center justify-between gap-3 border-b border-line-soft pb-2 last:border-0 last:pb-0">
                      <span className={`border px-2 py-0.5 font-mono text-[0.65rem] uppercase tracking-wider ${meta.tone}`}>{meta.label}</span>
                      <span className="font-mono text-xs text-paper/60">{row.count} orders</span>
                      <span className="font-mono text-xs tabular-nums text-paper">{formatMoney(row.total_cents)}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState title="No orders yet" hint="The ledger is quiet — new orders will appear here." />
            )}
          </div>
        </section>

        <aside className="space-y-6">
          <section className="panel">
            <div className="border-b border-line px-4 py-3">
              <h2 className="mono-label text-paper/55">By division</h2>
            </div>
            <div className="p-4">
              {stats.byDivision.length ? (
                <ul className="space-y-2">
                  {stats.byDivision.map((row) => (
                    <li key={row.division} className="flex items-center justify-between gap-3 font-mono text-xs text-paper/70">
                      <span className="capitalize">{row.division.replace(/-/g, ' ')}</span>
                      <span className="text-paper/45">{row.orders} orders</span>
                      <span className="tabular-nums text-paper">{formatMoney(row.revenue_cents)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="font-mono text-xs text-paper/45">No revenue yet.</p>
              )}
            </div>
          </section>

          <section className="panel">
            <div className="border-b border-line px-4 py-3">
              <h2 className="mono-label text-paper/55">Live now</h2>
            </div>
            <div className="p-4">
              {stats.recent.length ? (
                <ul className="space-y-2">
                  {stats.recent.map((r) => (
                    <li key={r.id}>
                      <Link href={`/admin/orders/${r.id}`} className="font-mono text-xs text-signal hover:text-signal-2">
                        {r.order_number}
                      </Link>
                      <div className="mt-0.5 font-mono text-[0.65rem] text-paper/45">
                        {r.full_name} · {r.product_name ?? 'product'}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="font-mono text-xs text-paper/45">Nothing recent.</p>
              )}
            </div>
          </section>
        </aside>
      </div>

      <section className="panel mt-8">
        <div className="border-b border-line px-4 py-3">
          <h2 className="mono-label text-paper/55">Recent orders</h2>
        </div>
        {stats.recent.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead>
                <tr className="border-b border-line text-paper/35">
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Qty</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {stats.recent.map((r) => (
                  <tr key={r.id} className="border-b border-line-soft last:border-0 hover:bg-ink-3/40">
                    <td className="px-4 py-3 text-paper/80">{r.order_number}</td>
                    <td className="px-4 py-3 text-paper/60">{r.full_name}</td>
                    <td className="px-4 py-3 text-paper/60">{r.product_name ?? '—'}</td>
                    <td className="px-4 py-3 text-paper/60">{r.quantity}</td>
                    <td className="px-4 py-3 text-paper tabular-nums">{formatMoney(r.total_cents)}</td>
                    <td className="px-4 py-3">
                      <StatusChip status={r.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/admin/orders/${r.id}`} className="mono-label text-signal hover:text-signal-2">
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
            <EmptyState title="No orders yet" hint="Orders will land here the moment a customer checks out." />
          </div>
        )}
      </section>
    </div>
  );
}

function StatTile({ label, value, tone }: { label: string; value: ReactNode; tone?: 'ok' }) {
  return (
    <div className="panel p-4">
      <div className="mono-label text-paper/40">{label}</div>
      <div className={`mt-2 font-mono text-2xl tabular-nums ${tone === 'ok' ? 'text-ok' : 'text-paper'}`}>{value}</div>
    </div>
  );
}

function formatMoney(cents: number): string {
  return formatCents(cents);
}
