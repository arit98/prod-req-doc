'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Button, EmptyState } from '@/components/ui/primitives';
import { StatusChip } from '@/components/ui/StatusChip';
import { BlockedOrderBanner } from '@/components/admin/BlockedOrderBanner';
import { TRANSITIONS, STATUS_META } from '@/lib/orders/service';
import type { OrderStatus } from '@/lib/db/types';

interface AdminOrderDetailPayload {
  order: {
    id: string;
    order_number: string;
    status: string;
    total_cents: number;
    quantity: number;
    created_at: string;
    user_id: string;
  };
  items: { id: string; product_slug: string; division: string; product_name: string; config: Record<string, unknown>; width_mm: number; height_mm: number; quantity: number; design_id: string | null }[];
  proofs: Record<string, { id: string; version: number; doc: unknown; status: string; note: string | null }[]>;
  events: { id: string; from_status: string | null; to_status: string; actor_id: string | null; actor_role: string; note: string | null; created_at: string }[];
  artifacts: { id: string; kind: string; filename: string; byte_size: number; checksum: string | null }[];
}

/**
 * Internal order detail: lines, production files and pipeline transition
 * controls. The hard gate (every line needs an approved proof) is enforced
 * server-side in `transitionOrder`.
 */
export function AdminOrderDetail({ orderId }: { orderId: string }) {
  const [payload, setPayload] = useState<AdminOrderDetailPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [transitioning, setTransitioning] = useState<OrderStatus | null>(null);
  const [note, setNote] = useState('');

  const load = useCallback(() => {
    void (async () => {
      const res = await fetch(`/api/orders/${orderId}`);
      const data = (await res.json().catch(() => ({}))) as { order?: AdminOrderDetailPayload['order']; items?: AdminOrderDetailPayload['items']; proofs?: AdminOrderDetailPayload['proofs']; events?: AdminOrderDetailPayload['events']; artifacts?: AdminOrderDetailPayload['artifacts']; error?: string };
      if (!res.ok || !data.order) {
        setError(data.error ?? 'Could not load this order.');
        return;
      }
      setPayload({
        order: data.order,
        items: data.items ?? [],
        proofs: data.proofs ?? {},
        events: data.events ?? [],
        artifacts: data.artifacts ?? [],
      });
      setError(null);
    })();
  }, [orderId]);

  useEffect(() => {
    load();
  }, [load]);

  const order = payload?.order ?? null;
  const allowed = (order?.status ? (TRANSITIONS[order.status as OrderStatus] ?? []) : []) as OrderStatus[];

  const runTransition = async (status: OrderStatus) => {
    setTransitioning(status);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status, note: note || undefined }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'That transition was rejected.');
        return;
      }
      setError(null);
      await load();
    } finally {
      setTransitioning(null);
    }
  };

  const regenerate = async () => {
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, { method: 'PUT' });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Could not regenerate the files.');
        return;
      }
      setError(null);
      await load();
    } catch {
      setError('Could not reach the press-file service.');
    }
  };

  if (error && !payload) {
    return <div className="mx-auto max-w-6xl px-4 py-12"><p className="text-sm text-danger" role="alert">{error}</p></div>;
  }
  if (!payload || !order) {
    return <div className="mx-auto max-w-6xl px-4 py-12 font-mono text-xs text-paper/50">Loading order…</div>;
  }

  const item = payload.items[0] ?? null;
  const proof = item ? payload.proofs[item.id]?.[0] ?? null : null;
  const hasUnapprovedProof = payload.items.some(
    (line) => payload.proofs[line.id]?.[0]?.status !== 'approved',
  );
  const isBlocked =
    hasUnapprovedProof &&
    !['completed', 'cancelled', 'shipped', 'ready_to_ship'].includes(order.status);

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <Link href="/admin/orders" className="mono-label text-paper/50 hover:text-paper">
        ← Pipeline
      </Link>
      <header className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="display text-3xl text-paper">{order.order_number}</h1>
          <div className="mt-3 flex items-center gap-3">
            <StatusChip status={order.status} />
            <span className="mono-label text-paper/40">{order.quantity} unit(s)</span>
          </div>
        </div>
        <Button variant="secondary" onClick={() => void regenerate()}>Regenerate production files</Button>
      </header>
      {isBlocked && <BlockedOrderBanner orderNumber={order.order_number} className="mt-6" />}
      {error && (
        <p className="mt-4 border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm text-danger" role="alert">
          {error}
        </p>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-8">
          <section className="panel">
            <div className="border-b border-line px-4 py-3">
              <h2 className="mono-label text-paper/55">Lines</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-xs">
                <thead>
                  <tr className="border-b border-line text-paper/35">
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Size</th>
                    <th className="px-4 py-3">Qty</th>
                    <th className="px-4 py-3">Design</th>
                  </tr>
                </thead>
                <tbody>
                  {payload.items.map((i) => (
                    <tr key={i.id} className="border-b border-line-soft last:border-0">
                      <td className="px-4 py-3 text-paper/80">{i.product_name}</td>
                      <td className="px-4 py-3 text-paper/60">{i.width_mm} × {i.height_mm} mm</td>
                      <td className="px-4 py-3 text-paper/60">{i.quantity}</td>
                      <td className="px-4 py-3">{i.design_id ? <Link href={`/studio/${i.design_id}`} className="text-signal hover:text-signal-2">open artwork</Link> : <span className="text-paper/35">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <div className="border-b border-line px-4 py-3">
              <h2 className="mono-label text-paper/55">Production files</h2>
            </div>
            {payload.artifacts.length ? (
              <ul className="divide-y divide-line-soft">
                {payload.artifacts.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <a href={`/api/orders/${orderId}/artifacts/${a.id}`} download className="font-mono text-xs text-signal hover:text-signal-2">
                        {a.filename}
                      </a>
                      <div className="mt-1 font-mono text-[0.65rem] text-paper/40">{a.kind} · {a.byte_size} B</div>
                    </div>
                    <span className="mono-label text-paper/35">{a.checksum ? `${a.checksum.slice(0, 12)}…` : '—'}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-6">
                <EmptyState title="No files yet" hint="Regenerate after the customer approves the proof." />
              </div>
            )}
          </section>
        </div>

        <aside className="space-y-6 lg:sticky lg:top-28 lg:h-fit">
          <section className="panel">
            <div className="border-b border-line px-4 py-3">
              <h2 className="mono-label text-paper/55">Move order</h2>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <label className="mono-label block text-paper/55" htmlFor="admin-note">Note (optional)</label>
                <input id="admin-note" className="field font-mono text-xs" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Press-room note" />
              </div>
              <div className="flex flex-wrap gap-2">
                {allowed.map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => void runTransition(status)}
                    disabled={transitioning !== null}
                    className={`mono-label border px-2.5 py-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                      status === 'cancelled'
                        ? 'border-danger/40 text-danger hover:bg-danger/10'
                        : status === 'on_hold'
                          ? 'border-warn/40 text-warn hover:bg-warn/10'
                          : 'border-line text-paper/70 hover:border-paper/40 hover:text-paper'
                    }`}
                  >
                    {STATUS_META[status].label}
                  </button>
                ))}
              </div>
              {!allowed.length ? <p className="font-mono text-xs text-paper/40">Terminal state — no further moves.</p> : null}
            </div>
          </section>

          <section className="panel">
            <div className="border-b border-line px-4 py-3">
              <h2 className="mono-label text-paper/55">Timeline</h2>
            </div>
            <ol className="space-y-0 p-4">
              {payload.events.slice(0, 12).reverse().map((e) => (
                <li key={e.id} className="relative border-l border-line pl-6 pb-4 last:border-0 last:pb-0">
                  <span className="absolute -left-[5px] top-1 h-2 w-2 rounded-full bg-signal" />
                  <div className="font-mono text-xs text-paper/70">{STATUS_META[e.to_status as OrderStatus]?.label ?? e.to_status}</div>
                  {e.note ? <div className="mt-1 text-sm text-paper/55">{e.note}</div> : null}
                  <div className="mt-1 font-mono text-[0.65rem] text-paper/35">{new Date(e.created_at).toLocaleString('en-GB')} · {e.actor_role}</div>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}
