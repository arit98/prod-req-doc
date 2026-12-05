import Link from 'next/link';
import type { ClientProduct } from '@/lib/catalog/types';
import { divisionClasses, fromPriceFor, leadTimeLabel } from '@/lib/ui/catalog';
import { CURRENCY, formatCents } from '@/lib/pricing/engine';

/**
 * Catalogue tile. Price is derived from the live pricing engine (never a
 * hard-coded "from" figure), so a card can never drift from the configurator.
 */
export function ProductCard({ product }: { product: ClientProduct }) {
  const division = divisionClasses(product.division);
  const from = fromPriceFor(product);

  return (
    <Link
      href={`/products/${product.division}/${product.slug}`}
      className="group panel reg-mark flex flex-col transition-colors hover:border-paper/35"
    >
      <div
        className="flex items-center justify-between border-b border-line px-4 py-2"
        style={{ background: `${division.accent}14` }}
      >
        <span className={`mono-label ${division.text}`}>{division.name}</span>
        <span aria-hidden className="h-2 w-2" style={{ background: division.accent }} />
      </div>

      <div className="flex flex-1 flex-col p-4">
        <h3 className="display text-lg text-paper transition-colors group-hover:text-signal">
          {product.name}
        </h3>
        <p className="mt-1.5 text-sm leading-relaxed text-paper/55">{product.tagline}</p>

        <ul className="mt-3 space-y-1">
          {product.highlights.slice(0, 3).map((line) => (
            <li key={line} className="flex gap-2 text-xs leading-relaxed text-paper/45">
              <span aria-hidden className="mt-1 h-1 w-1 shrink-0 bg-signal" />
              {line}
            </li>
          ))}
        </ul>

        <div className="mt-auto flex items-end justify-between gap-3 border-t border-line-soft pt-4">
          <div>
            <div className="mono-label text-paper/40">
              From {formatQty(from.qty)}
            </div>
            <div className="display text-xl text-paper">{formatMoney(from.cents)}</div>
          </div>
          <div className="text-right">
            <div className="mono-label text-paper/40">Lead time</div>
            <div className="font-mono text-xs text-paper/70">{leadTimeLabel(product.leadTimeDays)}</div>
          </div>
        </div>
      </div>
    </Link>
  );
}

const formatMoney = (cents: number) => formatCents(cents);

const formatQty = (qty: number) => (qty > 1 ? `${qty}+` : '1');
