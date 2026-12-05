/**
 * Pricing engine.
 *
 * Pure, dependency-free and deterministic: same inputs → same price, on the
 * client for the live quote and on the server when the order is written.
 *
 * Price model
 * -----------
 *   unitBase   = baseUnitCents × (chosenAreaCm² ÷ referenceAreaCm²)
 *                floored at minUnitCents          ← size-driven, no SKU needed
 *   unitBase  × ∏ option.multiplier + Σ option.unitSurchargeCents
 *   listUnit   = round(unitBase)                  ← per-unit, before discount
 *   setup      = pricing.setupCents + Σ option.setupCents   (one-off, never discounted)
 *   tier       = deepest volume tier whose minQty ≤ quantity
 *   unit       = round(listUnit × (1 − discountPct/100))
 *   line       = unit × quantity + setup
 *
 * Money is integer minor units end-to-end; the per-unit price is rounded once
 * and then multiplied, so every displayed figure multiplies back exactly to the
 * line total the customer is charged.
 */

import type { Config, ProductDef, VolumeTier } from '../catalog/types';

export const CURRENCY = 'INR';

/** GST, applied to goods + shipping. Configurable per deployment. */
export const TAX_RATE = Number(process.env.NEXT_PUBLIC_TAX_RATE ?? 0.18);
export const TAX_LABEL = process.env.NEXT_PUBLIC_TAX_LABEL ?? 'GST';

export const SHIPPING_RATES_CENTS: Record<string, number> = {
  letter: 395,
  courier: 895,
  freight: 2495,
};

/** Orders at or above this net value ship free. */
export const FREE_SHIPPING_OVER_CENTS = 20_000;

export interface QuoteLine {
  id: string;
  label: string;
  amountCents: number;
  kind: 'charge' | 'discount' | 'info';
  detail?: string;
}

export interface TierView extends VolumeTier {
  active: boolean;
}

export interface PriceQuote {
  productSlug: string;
  division: string;
  currency: string;
  size: { w: number; h: number };
  areaCm2: number;
  quantity: number;
  /** Per-unit price before the volume discount. */
  listUnitCents: number;
  /** Per-unit price after the volume discount (what is actually charged). */
  unitCents: number;
  setupCents: number;
  listLineCents: number;
  discountPct: number;
  discountLabel: string | null;
  discountValueCents: number;
  lineCents: number;
  shippingClass: string;
  tiers: TierView[];
  /** The next tier up, if any — powers the “buy X more, save Y%” nudge. */
  nextTier: { minQty: number; discountPct: number; qtyNeeded: number; savingCents: number } | null;
  lines: QuoteLine[];
  errors: string[];
}

export const roundCents = (n: number): number => Math.round(n);

export function areaCm2(w: number, h: number): number {
  return (w * h) / 100;
}

/** Deepest tier whose minimum quantity is satisfied, or null. */
export function selectTier(tiers: VolumeTier[], quantity: number): VolumeTier | null {
  let found: VolumeTier | null = null;
  for (const tier of [...tiers].sort((a, b) => a.minQty - b.minQty)) {
    if (quantity >= tier.minQty) found = tier;
  }
  return found;
}

/** Applies every option modifier declared on the product's parameters. */
function applyOptionModifiers(product: ProductDef, config: Config) {
  let multiplier = 1;
  let unitSurcharge = 0;
  let setupSurcharge = 0;

  for (const def of product.params) {
    const value = config[def.id];
    if (value === undefined || !def.options?.length) continue;
    const option = def.options.find((o) => o.value === String(value));
    if (!option) continue;
    multiplier *= option.multiplier ?? 1;
    unitSurcharge += option.unitSurchargeCents ?? 0;
    setupSurcharge += option.setupCents ?? 0;
  }
  return { multiplier, unitSurcharge, setupSurcharge };
}

export function quoteProduct(
  product: ProductDef,
  config: Config,
  size: { w: number; h: number },
  quantity: number,
): PriceQuote {
  const errors: string[] = [];
  const qty = Math.max(0, Math.trunc(quantity || 0));
  const area = areaCm2(size.w, size.h);
  const rule = product.pricing;

  // --- Size-driven unit price -------------------------------------------
  let base = rule.baseUnitCents;
  if (rule.referenceAreaCm2) base = base * (area / rule.referenceAreaCm2);
  if (rule.minUnitCents !== undefined) base = Math.max(base, rule.minUnitCents);

  const mods = applyOptionModifiers(product, config);
  const listUnitCents = Math.max(1, Math.round(base * mods.multiplier) + mods.unitSurcharge);
  const setupCents = rule.setupCents + mods.setupSurcharge;

  // --- Volume discount ---------------------------------------------------
  const tiers = [...rule.volumeTiers].sort((a, b) => a.minQty - b.minQty);
  const firstTier = tiers[0];
  if (firstTier && qty < firstTier.minQty) {
    errors.push(`Minimum quantity for ${product.name} is ${firstTier.minQty}.`);
  }
  const tier = selectTier(tiers, qty);
  const discountPct = tier?.discountPct ?? 0;

  const unitCents = Math.max(1, Math.round(listUnitCents * (1 - discountPct / 100)));
  const listLineCents = listUnitCents * qty + setupCents;
  const lineCents = unitCents * qty + setupCents;
  const discountValueCents = Math.max(0, listLineCents - lineCents);

  // --- Next-tier nudge ---------------------------------------------------
  let nextTier: PriceQuote['nextTier'] = null;
  const next = tiers.find((t) => t.minQty > qty);
  if (next && qty > 0) {
    const unitAtNext = Math.max(1, Math.round(listUnitCents * (1 - next.discountPct / 100)));
    nextTier = {
      minQty: next.minQty,
      discountPct: next.discountPct,
      qtyNeeded: next.minQty - qty,
      savingCents: (unitCents - unitAtNext) * qty,
    };
  }

  // --- Human-readable breakdown -----------------------------------------
  const lines: QuoteLine[] = [
    {
      id: 'unit',
      label: `${qty} × unit`,
      amountCents: listUnitCents * qty,
      kind: 'charge',
      detail: `${formatCents(listUnitCents)} each · ${size.w} × ${size.h} mm`,
    },
  ];
  if (setupCents > 0) {
    lines.push({
      id: 'setup',
      label: 'Set-up / tooling',
      amountCents: setupCents,
      kind: 'charge',
      detail: 'One-off charge, not discounted',
    });
  }
  if (discountPct > 0) {
    lines.push({
      id: 'discount',
      label: `Volume discount ${tier?.label ? `(${tier.label})` : ''} −${discountPct}%`,
      amountCents: -discountValueCents,
      kind: 'discount',
    });
  }

  return {
    productSlug: product.slug,
    division: product.division,
    currency: CURRENCY,
    size,
    areaCm2: Math.round(area * 100) / 100,
    quantity: qty,
    listUnitCents,
    unitCents,
    setupCents,
    listLineCents,
    discountPct,
    discountLabel: tier?.label ?? null,
    discountValueCents,
    lineCents,
    shippingClass: rule.shippingClass,
    tiers: tiers.map((t) => ({ ...t, active: t === tier })),
    nextTier,
    lines,
    errors,
  };
}

/* -------------------------------------------------------------------------- */
/* Order-level totals                                                         */
/* -------------------------------------------------------------------------- */

export interface OrderTotalsInput {
  lineCents: number;
  listLineCents: number;
  shippingClass: string;
}

export interface OrderTotals {
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  freeShipping: boolean;
}

export function quoteOrderTotals(items: OrderTotalsInput[]): OrderTotals {
  const subtotalCents = items.reduce((sum, i) => sum + i.listLineCents, 0);
  const chargedCents = items.reduce((sum, i) => sum + i.lineCents, 0);
  const discountCents = Math.max(0, subtotalCents - chargedCents);

  const classes = items.map((i) => i.shippingClass);
  const shippingClass = classes.includes('freight')
    ? 'freight'
    : classes.includes('courier')
      ? 'courier'
      : 'letter';
  const freeShipping = chargedCents >= FREE_SHIPPING_OVER_CENTS;
  const shippingCents = items.length === 0 ? 0 : freeShipping ? 0 : (SHIPPING_RATES_CENTS[shippingClass] ?? 0);

  const taxCents = roundCents((chargedCents + shippingCents) * TAX_RATE);
  return {
    subtotalCents,
    discountCents,
    shippingCents,
    taxCents,
    totalCents: chargedCents + shippingCents + taxCents,
    freeShipping,
  };
}

/* -------------------------------------------------------------------------- */
/* Formatting                                                                 */
/* -------------------------------------------------------------------------- */

const formatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: CURRENCY,
  minimumFractionDigits: 2,
});

/** 1250 → "£12.50" */
export function formatCents(cents: number): string {
  return formatter.format(cents / 100);
}

/** 1250 → "12.50" (no symbol — for inputs and CSV export) */
export function formatAmount(cents: number): string {
  return (cents / 100).toFixed(2);
}
