import { PROOF_STATUS, STATUS, statusMeta } from '@/lib/ui/status';

/**
 * Order status pill. Tone comes from the shared vocabulary so the customer
 * account and the admin console always colour the same state identically.
 *
 * `kind` selects the vocabulary: orders use `STATUS`, proofs use `PROOF_STATUS`
 * (they have a separate lifecycle: pending → approved / rejected).
 */
export function StatusChip({
  status,
  className = '',
  title,
  kind = 'order',
}: {
  status: string;
  className?: string;
  title?: string;
  kind?: 'order' | 'proof';
}) {
  const meta = kind === 'proof' ? (PROOF_STATUS[status] ?? PROOF_STATUS.pending) : STATUS[status as keyof typeof STATUS] ?? STATUS.completed;
  return (
    <span
      title={title ?? meta.hint}
      className={`mono-label inline-flex items-center gap-1.5 border px-2 py-1 ${meta.tone} ${className}`}
    >
      <span aria-hidden className="h-1.5 w-1.5 shrink-0 bg-current" />
      {meta.label}
    </span>
  );
}

/** Compact variant for dense tables — uses the short label. */
export function StatusDot({ status, className = '', kind = 'order' }: { status: string; className?: string; kind?: 'order' | 'proof' }) {
  const meta = kind === 'proof' ? (PROOF_STATUS[status] ?? PROOF_STATUS.pending) : STATUS[status as keyof typeof STATUS] ?? STATUS.completed;
  return (
    <span
      title={meta.label}
      className={`mono-label inline-flex items-center gap-1.5 border px-1.5 py-0.5 ${meta.tone} ${className}`}
    >
      <span aria-hidden className="h-1 w-1 shrink-0 bg-current" />
      {meta.short}
    </span>
  );
}
