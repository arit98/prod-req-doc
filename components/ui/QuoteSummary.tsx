import type { PriceQuote, OrderTotals } from '@/lib/pricing/engine';
import { TAX_LABEL, formatCents, FREE_SHIPPING_OVER_CENTS } from '@/lib/pricing/engine';
import { Money } from './Money';

/**
 * Live price breakdown.
 *
 * Renders exactly the structure the pricing engine returns — line items,
 * the active volume tier, the ladder, and the "buy X more" nudge — so the
 * number on screen is never re-derived in the view layer.
 */
export function QuoteSummary({
  quote,
  totals,
  compact = false,
}: {
  quote: PriceQuote;
  totals?: OrderTotals;
  compact?: boolean;
}) {
  return (
    <div className="space-y-4">
      <div>
        <div className="mono-label text-paper/40">Per unit</div>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="display text-4xl text-signal">
            {formatCents(quote.unitCents)}
          </span>
          {quote.discountPct > 0 ? (
            <>
              <span className="font-mono text-sm text-paper/40 line-through">
                {formatCents(quote.listUnitCents)}
              </span>
              <span className="mono-label border border-ok/40 bg-ok/10 px-1.5 py-0.5 text-ok">
                −{quote.discountPct}%
              </span>
            </>
          ) : null}
        </div>
        <div className="mt-1 font-mono text-xs text-paper/45">
          {quote.quantity} × {quote.size.w} × {quote.size.h} mm · {quote.areaCm2} cm²
        </div>
      </div>

      <ul className="divide-y divide-line-soft border-y border-line">
        {quote.lines.map((line) => (
          <li key={line.id} className="flex items-start justify-between gap-4 py-2.5">
            <div>
              <div className="text-sm text-paper/85">{line.label}</div>
              {line.detail ? (
                <div className="mt-0.5 font-mono text-xs text-paper/40">{line.detail}</div>
              ) : null}
            </div>
            <Money
              cents={line.amountCents}
              className={`shrink-0 text-sm ${line.kind === 'discount' ? 'text-ok' : 'text-paper'}`}
            />
          </li>
        ))}
        {!quote.lines.length ? (
          <li className="py-3 text-sm text-paper/45">Adjust the configuration to see a price.</li>
        ) : null}
      </ul>

      {totals ? (
        <div className="space-y-2 border border-line bg-ink p-3">
          <TotalRow label="Subtotal" cents={totals.subtotalCents} />
          {totals.discountCents > 0 ? (
            <TotalRow label="Volume discount" cents={-totals.discountCents} accent />
          ) : null}
          <TotalRow
            label={totals.freeShipping ? `Shipping (free over ${formatCents(FREE_SHIPPING_OVER_CENTS)})` : 'Shipping'}
            cents={totals.shippingCents}
          />
          <TotalRow label={TAX_LABEL} cents={totals.taxCents} />
          <div className="mt-1 flex items-center justify-between border-t border-line pt-2">
            <span className="mono-label text-paper">Total</span>
            <Money cents={totals.totalCents} className="text-lg text-signal" />
          </div>
        </div>
      ) : null}

      {!compact ? <TierLadder quote={quote} /> : null}
    </div>
  );
}

function TotalRow({ label, cents, accent = false }: { label: string; cents: number; accent?: boolean }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-paper/55">{label}</span>
      <Money cents={cents} className={accent ? 'text-ok' : 'text-paper/85'} />
    </div>
  );
}

/** The whole discount ladder, with the tier the customer currently sits in. */
export function TierLadder({ quote }: { quote: PriceQuote }) {
  return (
    <div>
      <div className="mono-label mb-2 text-paper/40">Volume pricing</div>
      <div className="grid grid-cols-3 gap-px border border-line bg-line sm:grid-cols-6">
        {quote.tiers.map((tier) => (
          <div
            key={tier.minQty}
            className={`px-2 py-2 text-center ${tier.active ? 'bg-signal text-ink' : 'bg-ink text-paper/70'}`}
          >
            <div className="font-mono text-xs tabular-nums">{tier.label}</div>
            <div className={`mono-label ${tier.active ? 'text-ink/70' : 'text-paper/40'}`}>
              −{tier.discountPct}%
            </div>
          </div>
        ))}
      </div>

      {quote.nextTier ? (
        <p className="mt-2 border-l-2 border-signal pl-3 text-xs leading-relaxed text-paper/60">
          Add <span className="font-mono text-paper">{quote.nextTier.qtyNeeded}</span> more to reach{' '}
          <span className="text-paper">{quote.nextTier.minQty}+</span> and save{' '}
          <span className="font-mono text-ok">
            {formatCents(quote.nextTier.savingCents)}
          </span>
          .
        </p>
      ) : null}
    </div>
  );
}
