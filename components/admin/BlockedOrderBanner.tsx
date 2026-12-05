'use client';

import { AlertTriangle, Info } from 'lucide-react';

interface BlockedOrderBannerProps {
  /** Optional order number or label to show alongside the Blocked badge. */
  orderNumber?: string;
  /** Optional custom tooltip text. Defaults to the proof-approval requirement. */
  reason?: string;
  className?: string;
}

const DEFAULT_REASON =
  'Every line item requires an approved proof before production can proceed.';

/**
 * Visual warning banner for the admin dashboard flagging an order as Blocked,
 * with an accessible hover/focus tooltip explaining the proof-approval gate.
 */
export function BlockedOrderBanner({
  orderNumber,
  reason = DEFAULT_REASON,
  className = '',
}: BlockedOrderBannerProps) {
  return (
    <div
      role="status"
      className={`flex flex-wrap items-center justify-between gap-3 border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-amber-200 ${className}`.trim()}
    >
      <div className="flex items-center gap-3">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
        <div className="flex flex-wrap items-center gap-2">
          <span className="border border-amber-400/50 bg-amber-400/15 px-2 py-0.5 font-mono text-[0.65rem] font-semibold uppercase tracking-wider text-amber-300">
            Blocked
          </span>
          <span className="text-xs text-paper/90">
            {orderNumber ? `Order ${orderNumber} cannot enter production.` : 'Order cannot enter production.'}
          </span>
        </div>
      </div>

      <div className="group relative inline-flex items-center">
        <button
          type="button"
          aria-label={reason}
          className="inline-flex items-center gap-1.5 border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 font-mono text-[0.68rem] text-amber-200 transition-colors hover:border-amber-400/60 hover:bg-amber-500/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
        >
          <Info className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
          <span>Why?</span>
        </button>

        <div
          role="tooltip"
          className="pointer-events-none absolute right-0 bottom-full z-20 mb-2 hidden w-64 border border-line bg-ink px-3 py-2 text-xs leading-relaxed text-paper shadow-lg group-hover:block group-focus-within:block"
        >
          {reason}
        </div>
      </div>
    </div>
  );
}
