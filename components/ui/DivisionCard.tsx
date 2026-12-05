import Link from 'next/link';
import type { Division } from '@/lib/catalog/types';
import { divisionClasses } from '@/lib/ui/catalog';

/**
 * Full-bleed division tile. The accent colour is the division's identity —
 * it appears as a thin rule and a dot rather than a filled card, keeping the
 * press-room chrome monochrome.
 */
export function DivisionCard({ division, productCount }: { division: Division; productCount: number }) {
  const classes = divisionClasses(division.id);

  return (
    <Link
      href={`/products/${division.id}`}
      className="group panel reg-mark relative flex flex-col overflow-hidden transition-colors hover:border-paper/35"
    >
      <span
        aria-hidden
        className="absolute inset-x-0 top-0 h-1 origin-left scale-x-100 transition-transform group-hover:scale-x-100"
        style={{ background: division.accent }}
      />
      <div className="flex flex-1 flex-col p-5 pt-6">
        <div className="flex items-center gap-2">
          <span aria-hidden className="h-2 w-2" style={{ background: division.accent }} />
          <span className={`mono-label ${classes.text}`}>{division.short}</span>
        </div>

        <h3 className="display mt-3 text-2xl text-paper">{division.name}</h3>
        <p className="mt-2 text-sm leading-relaxed text-paper/60">{division.tagline}</p>
        <p className="mt-3 text-sm leading-relaxed text-paper/45">{division.description}</p>

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-line-soft pt-4">
          <span className="mono-label text-paper/45">{productCount} products</span>
          <span className="mono-label text-paper/40 transition-colors group-hover:text-signal">
            {division.process} →
          </span>
        </div>
      </div>
    </Link>
  );
}
