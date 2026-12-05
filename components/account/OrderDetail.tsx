'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PreviewCanvas } from '@/components/configurator/PreviewCanvas';
import { Button, EmptyState } from '@/components/ui/primitives';
import { Money } from '@/components/ui/Money';
import { StatusChip } from '@/components/ui/StatusChip';
import { statusMeta, longDate } from '@/lib/ui/status';
import { TAX_LABEL, formatCents } from '@/lib/pricing/engine';
import type { DesignDoc } from '@/lib/design/types';
import type { ArtifactRow, OrderItemRow, ProofRow } from '@/lib/db/types';

interface OrderPayload {
  order: {
    id: string;
    order_number: string;
    status: string;
    subtotal_cents: number;
    discount_cents: number;
    shipping_cents: number;
    tax_cents: number;
    total_cents: number;
    quantity: number;
    customer_note: string | null;
    shipping: { name: string; line1: string; line2?: string; city: string; postcode: string; country: string } | null;
    placed_at: string | null;
    approved_at: string | null;
    shipped_at: string | null;
    completed_at: string | null;
    created_at: string;
    updated_at: string;
  };
  items: OrderItemRow[];
  proofs: Record<string, ProofRow[]>;
  events: { id: string; from_status: string | null; to_status: string; actor_id: string | null; actor_role: string; note: string | null; created_at: string }[];
  artifacts: ArtifactRow[];
  viewer: { id: string; role: string };
}

/**
 * Customer-facing order detail: money, proof gate, production files, timeline
 * and one-click reorder.
 */
export function OrderDetail({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [payload, setPayload] = useState<OrderPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<'approve' | 'reject' | 'resubmit' | 'appeal' | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [appealNote, setAppealNote] = useState('');
  const [confirmingApprove, setConfirmingApprove] = useState(false);
  const [reorderBusy, setReorderBusy] = useState(false);

  const load = useCallback(() => {
    void (async () => {
      const res = await fetch(`/api/orders/${orderId}`);
      const data = (await res.json().catch(() => ({}))) as {
        order?: OrderPayload['order'];
        items?: OrderItemRow[];
        proofs?: Record<string, ProofRow[]>;
        events?: OrderPayload['events'];
        artifacts?: ArtifactRow[];
        viewer?: { id: string; role: string };
        error?: string;
      };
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
        viewer: data.viewer ?? { id: '', role: 'customer' },
      });
      setError(null);
    })();
  }, [orderId]);

  useEffect(() => {
    load();
  }, [load]);

  if (error) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <p className="text-sm text-danger" role="alert">{error}</p>
        <Link href="/account/orders" className="mono-label mt-4 inline-block text-signal hover:text-signal-2">
          ← Back to orders
        </Link>
      </div>
    );
  }

  if (!payload) {
    return <div className="mx-auto max-w-6xl px-4 py-12 font-mono text-xs text-paper/50">Loading order…</div>;
  }

  const order = payload.order;
  const item = payload.items[0] ?? null;
  const proofs = payload.proofs;
  const proof = item ? proofs[item.id]?.[0] ?? null : null;

  const awaiting = order.status === 'awaiting_approval';
  const canAppeal = order.status === 'on_hold' || order.status === 'cancelled';
  const proofPending = proof?.status === 'pending';
  const doc = proof ? (proof.doc as DesignDoc) : null;

  async function decide(next: 'approve' | 'reject' | 'resubmit' | 'appeal') {
    if (!order) return;
    setAction(next);
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: next,
          ...(next === 'reject' && rejectNote ? { note: rejectNote } : {}),
          ...(next === 'appeal' && appealNote ? { note: appealNote } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; orderId?: string };
      if (!res.ok) {
        setError(data.error ?? 'That decision could not be recorded.');
        return;
      }
      if (next === 'appeal') setAppealNote('');
      if (next === 'resubmit') return load();
      await load();
    } finally {
      setAction(null);
    }
  }

  async function reorder() {
    setReorderBusy(true);
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => ({}))) as { orderId?: string; error?: string };
      if (!res.ok || !data.orderId) {
        setError(data.error ?? 'Could not place the reorder.');
        return;
      }
      router.push(`/account/orders/${data.orderId}`);
    } finally {
      setReorderBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <Link href="/account/orders" className="mono-label text-paper/50 hover:text-paper">
        ← All orders
      </Link>

      <header className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="display text-3xl text-paper">{order.order_number}</h1>
          <div className="mt-3 flex items-center gap-3">
            <StatusChip status={order.status} />
            <span className="mono-label text-paper/40">placed {longDate(order.created_at)}</span>
          </div>
        </div>
        <Button variant="secondary" onClick={() => void reorder()} disabled={reorderBusy || order.status === 'cancelled'}>
          {reorderBusy ? 'Placing reorder…' : 'One-click reorder'}
        </Button>
      </header>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-8">
          {/* ------------------------------ proof ------------------------------ */}
          <section className="panel">
            <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-line px-4 py-3">
              <h2 className="mono-label text-paper/55">Proof · version {proof?.version ?? '—'}</h2>
              {proof ? <StatusChip status={proof.status} kind="proof" /> : null}
            </div>
            <div className="grid gap-6 p-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
              <div>
                {doc ? (
                  <PreviewCanvas doc={doc} showGuides maxWidth={560} />
                ) : (
                  <EmptyState title="No artwork" hint="The proof artwork could not be loaded." />
                )}
              </div>
              <div className="space-y-3">
                {proof?.note ? <p className="border-l-2 border-warn pl-3 text-sm text-paper/60">{proof.note}</p> : null}
                {proof?.decided_at ? <p className="font-mono text-xs text-paper/40">decided {longDate(proof.decided_at)}</p> : null}

                {proofPending ? (
                  <div className="space-y-3 border-t border-line pt-4">
                    {!confirmingApprove ? (
                      <Button className="w-full" onClick={() => setConfirmingApprove(true)} disabled={!awaiting}>Approve proof</Button>
                    ) : (
                      <div className="space-y-3 border border-ok/40 bg-ok/5 p-3">
                        <p className="text-sm text-paper/80">Approve version {proof.version}? The order releases to production and the print files are generated.</p>
                        <Button onClick={() => void decide('approve')} disabled={!awaiting || action !== null}>
                          {action === 'approve' ? 'Approving…' : 'Confirm approval'}
                        </Button>
                      </div>
                    )}

                    {!canAppeal ? (
                      <div className="border-t border-line pt-4">
                        <label className="mono-label block text-paper/55" htmlFor="reject-note">Revision note</label>
                        <textarea id="reject-note" className="field mt-2 min-h-20" value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} placeholder="What should the press change?" disabled={!awaiting} />
                        <Button variant="secondary" className="mt-3" onClick={() => void decide('reject')} disabled={!awaiting || action !== null || !rejectNote.trim()}>
                          {action === 'reject' ? 'Sending…' : 'Request changes'}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {awaiting && !proofPending ? (
                  <p className="border-t border-line pt-4 text-sm text-paper/50">This proof has already been decided — refresh the page if you think there is a newer version.</p>
                ) : null}

                {proof ? (
                  <Button variant="secondary" className="w-full" onClick={() => void decide('resubmit')} disabled={(!awaiting && !canAppeal) || action !== null}>
                    {action === 'resubmit' ? 'Submitting…' : 'Resubmit current artwork'}
                  </Button>
                ) : null}

                {canAppeal ? (
                  <div className="border-t border-line pt-4">
                    <label className="mono-label block text-paper/55" htmlFor="appeal-note">Appeal to admin</label>
                    <textarea
                      id="appeal-note"
                      className="field mt-2 min-h-20"
                      value={appealNote}
                      onChange={(e) => setAppealNote(e.target.value)}
                      placeholder="Explain why this order should be reconsidered…"
                    />
                    <Button
                      variant="secondary"
                      className="mt-3 w-full"
                      onClick={() => void decide('appeal')}
                      disabled={action !== null || !appealNote.trim()}
                    >
                      {action === 'appeal' ? 'Sending appeal…' : 'Send appeal'}
                    </Button>
                  </div>
                ) : null}
              </div>
            </div>
          </section>

          {/* ------------------------------ files ------------------------------ */}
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
                      <div className="mt-1 font-mono text-[0.65rem] text-paper/40">
                        {labelKind(a.kind)} · {formatBytes(a.byte_size)}
                      </div>
                    </div>
                    <span className="mono-label text-paper/35">{shortChecksum(a.checksum)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-6">
                <EmptyState title="No files yet" hint="Production files are generated the moment a proof is approved." />
              </div>
            )}
          </section>

          {/* ---------------------------- timeline ---------------------------- */}
          <section className="panel">
            <div className="border-b border-line px-4 py-3">
              <h2 className="mono-label text-paper/55">Timeline</h2>
            </div>
            <ol className="space-y-0 p-4">
              {[...payload.events].reverse().map((e) => (
                <li key={e.id} className="relative border-l border-line pl-6 pb-5 last:border-0 last:pb-0">
                  <span className="absolute -left-[5px] top-1 h-2 w-2 rounded-full bg-signal" />
                  <div className="font-mono text-xs text-paper/70">{statusMeta(e.to_status).label}</div>
                  {e.note ? <div className="mt-1 text-sm text-paper/55">{e.note}</div> : null}
                  <div className="mt-1 font-mono text-[0.65rem] text-paper/35">{longDate(e.created_at)} · {e.actor_role}</div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        {/* ------------------------------ aside ------------------------------ */}
        <aside className="space-y-6 lg:sticky lg:top-28 lg:h-fit">
          <section className="panel">
            <div className="border-b border-line px-4 py-3">
              <h2 className="mono-label text-paper/55">Payment</h2>
            </div>
            <div className="space-y-1.5 p-4 font-mono text-sm text-paper/70">
              <Row label="Subtotal" value={formatMoney(order.subtotal_cents)} />
              {order.discount_cents > 0 ? <Row label="Volume discount" value={`−${formatMoney(order.discount_cents)}`} accent /> : null}
              <Row label="Shipping" value={order.shipping_cents === 0 ? 'Free' : formatMoney(order.shipping_cents)} />
              <Row label={TAX_LABEL} value={formatMoney(order.tax_cents)} />
              <div className="flex justify-between border-t border-line pt-2">
                <span className="mono-label text-paper/55">Total</span>
                <span className="font-mono text-base text-signal tabular-nums">{formatMoney(order.total_cents)}</span>
              </div>
            </div>
          </section>

          {order.shipping ? (
            <section className="panel">
              <div className="border-b border-line px-4 py-3">
                <h2 className="mono-label text-paper/55">Delivery</h2>
              </div>
              <div className="space-y-1 p-4 font-mono text-xs text-paper/60">
                <div>{order.shipping.name}</div>
                <div>{order.shipping.line1}</div>
                {order.shipping.line2 ? <div>{order.shipping.line2}</div> : null}
                <div>{order.shipping.city}</div>
                <div>{order.shipping.postcode}</div>
                <div>{order.shipping.country}</div>
              </div>
            </section>
          ) : null}

          {item?.design_id ? (
            <section className="panel">
              <div className="border-b border-line px-4 py-3">
                <h2 className="mono-label text-paper/55">Artwork</h2>
              </div>
              <div className="p-4">
                <Link href={`/studio/${item.design_id}`} className="mono-label text-signal hover:text-signal-2">
                  Open in studio →
                </Link>
              </div>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function Row({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex justify-between font-mono text-sm text-paper/70">
      <span>{label}</span>
      <span className={accent ? 'text-ok' : 'tabular-nums'}>{value}</span>
    </div>
  );
}

function labelKind(kind: string): string {
  switch (kind) {
    case 'print_pdf':
      return 'Print PDF';
    case 'merge_csv':
      return 'Merge CSV';
    case 'manifest_json':
      return 'Job manifest';
    default:
      return kind;
  }
}

function formatMoney(cents: number): string {
  return formatCents(cents);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function shortChecksum(checksum: string | null): string {
  if (!checksum) return '—';
  return `${checksum.slice(0, 10)}…`;
}
