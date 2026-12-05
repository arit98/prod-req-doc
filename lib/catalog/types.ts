/**
 * Catalogue model — parameter-driven products, not one SKU per dimension.
 *
 * A product is a *definition*: a set of editable parameters plus sizing rules
 * and a pricing rule. The customer's configuration is resolved against that
 * definition at runtime, which means a single catalogue entry can describe
 * thousands of distinct sizes/finishes without a single extra SKU.
 */

export type DivisionId =
  | 'labels'
  | 'race-numbers'
  | 'mtb-boards'
  | 'stamps'
  | 'trophies'
  | 'laser-cut';

export interface Division {
  id: DivisionId;
  name: string;
  /** Short label used in navigation and filters. */
  short: string;
  tagline: string;
  description: string;
  /** Accent colour used across the UI for this division. */
  accent: string;
  /** Human-readable production process, shown on the product page. */
  process: string;
  leadTimeDays: number;
}

/* ----------------------------- Parameters -------------------------------- */

export type ParamType = 'select' | 'number' | 'toggle' | 'text' | 'textarea' | 'color';

export interface ParamOption {
  value: string;
  label: string;
  /** One-off charge in minor units, added to the line total. */
  setupCents?: number;
  /** Multiplier applied to the unit price (e.g. premium material). */
  multiplier?: number;
  /** Recurring per-unit surcharge in minor units. */
  unitSurchargeCents?: number;
  hint?: string;
}

export interface ParamDef {
  id: string;
  label: string;
  type: ParamType;
  help?: string;
  unit?: string;
  placeholder?: string;
  options?: ParamOption[];
  min?: number;
  max?: number;
  step?: number;
  default?: string | number | boolean;
  required?: boolean;
  /** Hide this parameter unless another parameter matches. */
  showWhen?: { param: string; equals: string | boolean };
  /** Marks fields that feed the CSV merge file (variable data). */
  mergeField?: boolean;
}

/* -------------------------------- Sizing --------------------------------- */

export interface SizePreset {
  id: string;
  label: string;
  w: number; // mm
  h: number; // mm
}

export interface SizingDef {
  mode: 'fixed' | 'presets' | 'custom';
  /** Used by `fixed`. */
  fixed?: { w: number; h: number };
  /** Used by `presets`; the customer may also switch to custom if allowed. */
  presets?: SizePreset[];
  allowCustom?: boolean;
  defaultPreset?: string;
  defaultW?: number;
  defaultH?: number;
  minW?: number;
  maxW?: number;
  minH?: number;
  maxH?: number;
  step?: number;
  /** Non-printable margin (mm) inset from the trim edge. */
  marginMm?: number;
  /** Orientation constraint when the customer enters custom dimensions. */
  orientation?: 'free' | 'portrait' | 'landscape';
}

/* ------------------------------- Pricing --------------------------------- */

export interface VolumeTier {
  /** Inclusive lower bound of the tier. */
  minQty: number;
  /** Discount applied to the per-unit price at this tier. */
  discountPct: number;
  label: string;
}

export interface PricingRule {
  /** One-off line charge in minor units (die, artwork, set-up). */
  setupCents: number;
  /** Per-unit price before any area scaling or option modifiers. */
  baseUnitCents: number;
  /**
   * When set, the base unit price scales linearly with the chosen area:
   *   unit = baseUnitCents × (areaCm² ÷ referenceAreaCm²)
   * This is what makes "any size, instant price" possible without SKUs.
   */
  referenceAreaCm2?: number;
  /**
   * Absolute floor for the per-unit price — guards against pathological
   * tiny sizes collapsing the price below cost.
   */
  minUnitCents?: number;
  volumeTiers: VolumeTier[];
  /** Shipping class → cost is resolved at order level. */
  shippingClass: 'letter' | 'courier' | 'freight';
}

/* -------------------------------- Zones ---------------------------------- */

/** Rectangles, in mm, relative to the trim origin (0,0). */
export interface RectMm {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ProductDef {
  id: string;
  slug: string;
  division: DivisionId;
  name: string;
  tagline: string;
  description: string;
  /** Bullet points shown under the configurator. */
  highlights: string[];
  sizing: SizingDef;
  params: ParamDef[];
  pricing: PricingRule;
  /**
   * Exclusion zones (mounting holes, stamp handle, grommets …) in mm.
   * Server-only executable — never crosses into a Client Component.
   */
  exclusions?: (size: { w: number; h: number }, config: Config) => RectMm[];
  /** Variable-data column definitions → drives the CSV merge file. */
  mergeFields?: { key: string; label: string; example: string }[];
  /** Show the design studio step. */
  designable: boolean;
  leadTimeDays: number;
  /** Featured on the landing page. */
  featured?: boolean;
}

/**
 * Catalogue shape safe to render inside a Client Component: the `exclusions`
 * resolver is dropped (see `toClientProduct`).
 */
export type ClientProduct = Omit<ProductDef, 'exclusions'>;

export type Config = Record<string, string | number | boolean>;

export interface ResolvedProduct {
  product: ProductDef;
  config: Config;
  size: { w: number; h: number };
  errors: string[];
}
