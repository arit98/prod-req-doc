import type { DivisionId } from '@/lib/catalog/types';
import { DIVISIONS, getDivision } from '@/lib/catalog/divisions';
import type { ProductDef } from '@/lib/catalog/types';
import { getProduct } from '@/lib/catalog/products';
import { resolveProduct } from '@/lib/catalog/resolve';
import { formatCents, quoteProduct } from '@/lib/pricing/engine';

/**
 * Tailwind class sets per division.
 *
 * Division accents are declared as CSS custom properties in `@theme`, so the
 * classes are static strings (safe for Tailwind's scanner) while the hex value
 * stays in one place.
 */
export interface DivisionClasses {
  id: DivisionId;
  name: string;
  tagline: string;
  description: string;
  process: string;
  accent: string;
  text: string;
  bg: string;
  border: string;
  dot: string;
  leadTimeDays: number;
}

const CLASS_MAP: Record<DivisionId, { text: string; bg: string; border: string; dot: string }> = {
  labels: { text: 'text-labels', bg: 'bg-labels/10', border: 'border-labels/40', dot: 'bg-labels' },
  'race-numbers': { text: 'text-race', bg: 'bg-race/10', border: 'border-race/40', dot: 'bg-race' },
  'mtb-boards': { text: 'text-mtb', bg: 'bg-mtb/10', border: 'border-mtb/40', dot: 'bg-mtb' },
  stamps: { text: 'text-stamps', bg: 'bg-stamps/10', border: 'border-stamps/40', dot: 'bg-stamps' },
  trophies: { text: 'text-trophies', bg: 'bg-trophies/10', border: 'border-trophies/40', dot: 'bg-trophies' },
  'laser-cut': { text: 'text-laser', bg: 'bg-laser/10', border: 'border-laser/40', dot: 'bg-laser' },
};

export function divisionClasses(id: string): DivisionClasses {
  const division = getDivision(id);
  const key: DivisionId = division ? division.id : 'labels';
  const mapped = CLASS_MAP[key];
  return {
    id: key,
    name: division?.name ?? key,
    tagline: division?.tagline ?? '',
    description: division?.description ?? '',
    process: division?.process ?? '',
    accent: division?.accent ?? DIVISIONS.labels?.accent ?? '#FF5C1A',
    leadTimeDays: division?.leadTimeDays ?? 3,
    ...mapped,
  };
}

/**
 * The "from £x each" figure on a catalogue card: the cheapest legal unit
 * price for the product's default configuration at its first volume tier.
 */
export function fromPriceFor(product: ProductDef): { cents: number; qty: number } {
  const resolved = resolveProduct(product, {});
  const firstTier = [...product.pricing.volumeTiers].sort((a, b) => a.minQty - b.minQty)[0];
  const qty = firstTier?.minQty ?? 1;
  const quote = quoteProduct(product, resolved.config, resolved.size, qty);
  return { cents: quote.unitCents, qty };
}

export { formatCents };

/** "3–5 working days" style lead-time copy. */
export function leadTimeLabel(days: number): string {
  return days <= 1 ? 'Next day' : `${days} working days`;
}
