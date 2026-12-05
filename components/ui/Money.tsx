import { formatCents } from '@/lib/pricing/engine';

/**
 * Money is integer minor units everywhere; this is the single place that
 * turns it into a human string so no screen ever hand-rolls a formatter.
 */
export function Money({
  cents,
  className = '',
  muted = false,
}: {
  cents: number;
  className?: string;
  muted?: boolean;
}) {
  return (
    <span className={`font-mono tabular-nums ${muted ? 'text-paper/50' : ''} ${className}`}>
      {formatCents(cents)}
    </span>
  );
}

/** Signed delta used for discount rows: −£12.00 in the "ok" colour. */
export function MoneyDelta({ cents, className = '' }: { cents: number; className?: string }) {
  const sign = cents < 0 ? '−' : cents > 0 ? '+' : '';
  return (
    <span
      className={`font-mono tabular-nums ${cents < 0 ? 'text-ok' : 'text-paper/70'} ${className}`}
    >
      {sign}
      {formatCents(Math.abs(cents))}
    </span>
  );
}
