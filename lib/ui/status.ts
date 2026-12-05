import type { OrderStatus } from '@/lib/db/types';

/**
 * Status vocabulary shared by the customer account and the admin console.
 *
 * Kept separate from `STATUS_META` in the order service so UI copy can evolve
 * without touching the transition table that guards the pipeline.
 */
export interface StatusMeta {
  label: string;
  short: string;
  tone: string;
  hint: string;
}

export const STATUS: Record<OrderStatus, StatusMeta> = {
  awaiting_approval: {
    label: 'Awaiting proof',
    short: 'Proof',
    tone: 'bg-warn/15 text-warn border-warn/40',
    hint: 'Your proof is waiting for sign-off before we can print.',
  },
  approved: {
    label: 'Approved',
    short: 'Approved',
    tone: 'bg-ok/15 text-ok border-ok/40',
    hint: 'Artwork signed off and released to the press room.',
  },
  queued: {
    label: 'Queued',
    short: 'Queued',
    tone: 'bg-race/15 text-race border-race/40',
    hint: 'On the press schedule.',
  },
  in_production: {
    label: 'In production',
    short: 'Press',
    tone: 'bg-signal/15 text-signal border-signal/40',
    hint: 'On press, on the laser or on the engraver.',
  },
  finishing: {
    label: 'Finishing',
    short: 'Finish',
    tone: 'bg-violet/15 text-violet border-violet/40',
    hint: 'Trimming, drilling, laminating, assembling.',
  },
  quality_check: {
    label: 'Quality check',
    short: 'QC',
    tone: 'bg-trophies/15 text-trophies border-trophies/40',
    hint: 'Measured against your approved proof.',
  },
  ready_to_ship: {
    label: 'Ready to ship',
    short: 'Packed',
    tone: 'bg-ok/15 text-ok border-ok/40',
    hint: 'Packed and labelled, waiting for collection.',
  },
  shipped: {
    label: 'Shipped',
    short: 'Shipped',
    tone: 'bg-race/15 text-race border-race/40',
    hint: 'With the courier.',
  },
  completed: {
    label: 'Completed',
    short: 'Done',
    tone: 'bg-paper/10 text-paper/70 border-line',
    hint: 'Delivered and closed.',
  },
  on_hold: {
    label: 'On hold',
    short: 'Hold',
    tone: 'bg-danger/15 text-danger border-danger/40',
    hint: 'Paused — see the order notes.',
  },
  cancelled: {
    label: 'Cancelled',
    short: 'Cancelled',
    tone: 'bg-paper/5 text-paper/40 border-line',
    hint: 'No longer being produced.',
  },
};

/** Proof lifecycle statuses (pending / approved / rejected) — separate from orders. */
export const PROOF_STATUS: Record<string, StatusMeta> = {
  pending: {
    label: 'Pending',
    short: 'Pending',
    tone: 'bg-warn/15 text-warn border-warn/40',
    hint: 'Proof waiting for customer sign-off.',
  },
  approved: {
    label: 'Approved',
    short: 'Approved',
    tone: 'bg-ok/15 text-ok border-ok/40',
    hint: 'Proof signed off — released to production.',
  },
  rejected: {
    label: 'Rejected',
    short: 'Rejected',
    tone: 'bg-danger/15 text-danger border-danger/40',
    hint: 'Customer requested changes on this version.',
  },
};

/** Column order for the admin kanban board. */
export const BOARD_COLUMNS: OrderStatus[] = [
  'awaiting_approval',
  'approved',
  'queued',
  'in_production',
  'finishing',
  'quality_check',
  'ready_to_ship',
  'shipped',
];

/** Terminal states that sit outside the main board. */
export const SIDE_STATUSES: OrderStatus[] = ['on_hold', 'completed', 'cancelled'];

export function statusMeta(status: string): StatusMeta {
  return STATUS[status as OrderStatus] ?? STATUS.completed;
}

/** Short, human date — "12 Apr" for this year, "3 Mar 25" otherwise. */
export function shortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const now = new Date();
  return d.getFullYear() === now.getFullYear()
    ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' });
}

export function longDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
