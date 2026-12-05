/**
 * The catalogue: six divisions, twelve parameter-driven products.
 *
 * Everything a customer can change is described here as a *parameter* or a
 * *sizing rule* — there is deliberately no `SKU` table. Prices derive from the
 * pricing rule + chosen size + quantity, so a 137×64mm label and a 400×260mm
 * label are the same product, priced correctly, with no extra row anywhere.
 */

import type { ClientProduct, ParamDef, ProductDef, VolumeTier } from './types';

/* -------------------------------------------------------------------------- */
/* Shared building blocks                                                     */
/* -------------------------------------------------------------------------- */

/** Standard ladder — every product may override. Tiers must ascend by minQty. */
export const STANDARD_TIERS: VolumeTier[] = [
  { minQty: 1, discountPct: 0, label: '1–24' },
  { minQty: 25, discountPct: 8, label: '25–49' },
  { minQty: 50, discountPct: 15, label: '50–99' },
  { minQty: 100, discountPct: 22, label: '100–249' },
  { minQty: 250, discountPct: 30, label: '250–499' },
  { minQty: 500, discountPct: 38, label: '500+' },
];

/** Short-run ladder for items with a hard set-up cost (dies, etched rubber). */
const SHORT_RUN_TIERS: VolumeTier[] = [
  { minQty: 1, discountPct: 0, label: '1–4' },
  { minQty: 5, discountPct: 10, label: '5–9' },
  { minQty: 10, discountPct: 20, label: '10–24' },
  { minQty: 25, discountPct: 30, label: '25–49' },
  { minQty: 50, discountPct: 40, label: '50+' },
];

/** Consumable/print ladder — deep discounts from 250 up. */
const CONSUMABLE_TIERS: VolumeTier[] = [
  { minQty: 10, discountPct: 0, label: '10–49' },
  { minQty: 50, discountPct: 10, label: '50–99' },
  { minQty: 100, discountPct: 18, label: '100–249' },
  { minQty: 250, discountPct: 26, label: '250–499' },
  { minQty: 500, discountPct: 34, label: '500–999' },
  { minQty: 1000, discountPct: 42, label: '1000+' },
];

/** Quantity picker — powers the one-tap quantity chips in the configurator. */
function qty(min: number, presets: number[], def: number): ParamDef {
  return {
    id: 'quantity',
    label: 'Quantity',
    type: 'number',
    min,
    max: 100_000,
    step: 1,
    default: def,
    help: `Minimum ${min}. Unit price drops automatically as quantity rises.`,
  };
}

const COLOUR_OPTIONS = [
  { value: 'full', label: 'Full colour (CMYK)', multiplier: 1 },
  { value: 'mono', label: '1 colour black', multiplier: 0.86 },
  { value: 'mono2', label: '2 colour', multiplier: 0.93 },
];

/* -------------------------------------------------------------------------- */
/* Labels                                                                     */
/* -------------------------------------------------------------------------- */

const dieCutLabels: ProductDef = {
  id: 'p-die-cut-labels',
  slug: 'die-cut-labels',
  division: 'labels',
  name: 'Die-cut labels',
  tagline: 'Any shape, any size, cut to your artwork.',
  description:
    'Kiss-cut labels supplied on sheets or rolled. Pick a stock, a finish and dimensions down to the millimetre — the die charge is a one-off, the unit price follows the area you print.',
  highlights: [
    'Free die on repeat orders',
    'Matt, gloss and satin stocks',
    'Waterproof polyester option',
    'Corner radius previewed live',
  ],
  sizing: {
    mode: 'presets',
    allowCustom: true,
    presets: [
      { id: 'p50x25', label: '50 × 25 mm', w: 50, h: 25 },
      { id: 'p63x38', label: '63 × 38 mm', w: 63, h: 38 },
      { id: 'p100x50', label: '100 × 50 mm', w: 100, h: 50 },
      { id: 'p100x100', label: '100 × 100 mm', w: 100, h: 100 },
    ],
    defaultPreset: 'p100x50',
    minW: 10,
    maxW: 400,
    minH: 10,
    maxH: 400,
    step: 1,
    marginMm: 3,
    orientation: 'free',
  },
  params: [
    {
      id: 'stock',
      label: 'Stock',
      type: 'select',
      default: 'gloss',
      required: true,
      options: [
        { value: 'gloss', label: 'Gloss paper', multiplier: 1 },
        { value: 'matt', label: 'Matt paper', multiplier: 1.05 },
        { value: 'poly', label: 'Waterproof polyester', multiplier: 1.42 },
        { value: 'vinyl', label: 'Permanent vinyl', multiplier: 1.55 },
        { value: 'freezer', label: 'Freezer-grade film', multiplier: 1.7 },
      ],
    },
    {
      id: 'finish',
      label: 'Finish',
      type: 'select',
      default: 'none',
      options: [
        { value: 'none', label: 'No lamination', multiplier: 1 },
        { value: 'matt', label: 'Matt laminate', multiplier: 1.12, unitSurchargeCents: 4 },
        { value: 'gloss', label: 'Gloss laminate', multiplier: 1.12, unitSurchargeCents: 4 },
      ],
    },
    { id: 'colour', label: 'Print', type: 'select', default: 'full', options: COLOUR_OPTIONS },
    {
      id: 'corners',
      label: 'Corners',
      type: 'select',
      default: 'round',
      help: 'Rounded corners tear less on application.',
      options: [
        { value: 'square', label: 'Square', multiplier: 1 },
        { value: 'round', label: 'Rounded 3 mm', multiplier: 1 },
        { value: 'full', label: 'Full radius (oval)', multiplier: 1.04 },
      ],
    },
    qty(10, [10, 25, 50, 100, 250, 500, 1000], 100),
  ],
  pricing: {
    setupCents: 450,
    baseUnitCents: 9,
    referenceAreaCm2: 12.5,
    minUnitCents: 3,
    volumeTiers: CONSUMABLE_TIERS,
    shippingClass: 'letter',
  },
  mergeFields: [
    { key: 'sku', label: 'SKU', example: 'DH-1042' },
    { key: 'name', label: 'Product name', example: 'Rear derailleur hanger' },
    { key: 'batch', label: 'Batch', example: 'B24-118' },
  ],
  designable: true,
  leadTimeDays: 3,
  featured: true,
};

const barcodeLabels: ProductDef = {
  id: 'p-barcode-labels',
  slug: 'barcode-labels',
  division: 'labels',
  name: 'Barcode & asset labels',
  tagline: 'Variable data merged from your spreadsheet.',
  description:
    'Upload a CSV, map the columns and every label renders with its own barcode, SKU and description. One artwork, one file, one print run.',
  highlights: [
    'CSV merge with live preview',
    'Code 128 + QR rendering',
    'Sheet or roll supply',
    'Audit-friendly sequential numbering',
  ],
  sizing: {
    mode: 'presets',
    allowCustom: false,
    presets: [
      { id: 'l38x14', label: '38 × 14 mm', w: 38, h: 14 },
      { id: 'l50x25', label: '50 × 25 mm', w: 50, h: 25 },
      { id: 'l70x35', label: '70 × 35 mm', w: 70, h: 35 },
      { id: 'l100x50', label: '100 × 50 mm', w: 100, h: 50 },
    ],
    defaultPreset: 'l50x25',
    marginMm: 2,
  },
  params: [
    {
      id: 'stock',
      label: 'Stock',
      type: 'select',
      default: 'poly',
      options: [
        { value: 'poly', label: 'Waterproof polyester', multiplier: 1 },
        { value: 'paper', label: 'Thermal paper', multiplier: 0.82 },
        { value: 'vinyl', label: 'Removable vinyl', multiplier: 1.3 },
      ],
    },
    {
      id: 'supply',
      label: 'Supply',
      type: 'select',
      default: 'sheet',
      options: [
        { value: 'sheet', label: 'Sheets (A4)', multiplier: 1 },
        { value: 'roll', label: 'Roll (core 76 mm)', multiplier: 1.14, setupCents: 600 },
      ],
    },
    { id: 'colour', label: 'Print', type: 'select', default: 'mono', options: COLOUR_OPTIONS },
    qty(50, [50, 100, 250, 500, 1000, 2500, 5000], 250),
  ],
  pricing: {
    setupCents: 0,
    baseUnitCents: 4,
    referenceAreaCm2: 12.5,
    minUnitCents: 1,
    volumeTiers: [
      { minQty: 50, discountPct: 0, label: '50–99' },
      { minQty: 100, discountPct: 12, label: '100–249' },
      { minQty: 250, discountPct: 22, label: '250–499' },
      { minQty: 500, discountPct: 30, label: '500–999' },
      { minQty: 1000, discountPct: 40, label: '1000–2499' },
      { minQty: 2500, discountPct: 48, label: '2500+' },
    ],
    shippingClass: 'letter',
  },
  mergeFields: [
    { key: 'sku', label: 'SKU', example: 'A-77341' },
    { key: 'description', label: 'Description', example: 'Bearing 6002-2RS' },
    { key: 'barcode', label: 'Barcode value', example: '05012345678900' },
    { key: 'location', label: 'Location', example: 'BIN-C14' },
  ],
  designable: true,
  leadTimeDays: 3,
};

/* -------------------------------------------------------------------------- */
/* Race numbers                                                               */
/* -------------------------------------------------------------------------- */

const coroplastNumbers: ProductDef = {
  id: 'p-coroplast-numbers',
  slug: 'coroplast-race-numbers',
  division: 'race-numbers',
  name: 'Coroplast race numbers',
  tagline: 'The club standard — light, rigid, reusable.',
  description:
    'Weatherproof 5mm coroplast numbers with optional corner grommets. Set the artwork once, then merge the whole start list from a spreadsheet.',
  highlights: [
    'Grommet positions enforced as no-print zones',
    'Double-sided option',
    'Whole-field CSV merge',
    'Guillotined to the millimetre',
  ],
  sizing: {
    mode: 'presets',
    allowCustom: true,
    presets: [
      { id: 'a4', label: 'A4 · 210 × 297', w: 210, h: 297 },
      { id: 'a3', label: 'A3 · 297 × 420', w: 297, h: 420 },
      { id: 'a2', label: 'A2 · 420 × 594', w: 420, h: 594 },
      { id: 'wide', label: 'Wide · 297 × 210', w: 297, h: 210 },
    ],
    defaultPreset: 'a4',
    minW: 100,
    maxW: 600,
    minH: 100,
    maxH: 900,
    step: 1,
    marginMm: 14,
    orientation: 'free',
  },
  params: [
    {
      id: 'material',
      label: 'Material',
      type: 'select',
      default: 'coro5',
      options: [
        { value: 'coro5', label: '5 mm coroplast', multiplier: 1 },
        { value: 'coro3', label: '3 mm coroplast (lighter)', multiplier: 0.92 },
        { value: 'vinyl', label: 'Iron-on vinyl', multiplier: 0.74 },
      ],
    },
    {
      id: 'sides',
      label: 'Printed sides',
      type: 'select',
      default: 'single',
      options: [
        { value: 'single', label: 'Single-sided', multiplier: 1 },
        { value: 'double', label: 'Double-sided', multiplier: 1.7 },
      ],
    },
    {
      id: 'grommets',
      label: 'Grommets',
      type: 'select',
      default: 'four',
      help: 'Holes become exclusion zones in the designer — artwork cannot cover them.',
      options: [
        { value: 'none', label: 'None' },
        { value: 'four', label: '4 corners' },
        { value: 'sides', label: '2 sides (left/right)' },
      ],
    },
    { id: 'colour', label: 'Print', type: 'select', default: 'full', options: COLOUR_OPTIONS },
    qty(10, [10, 25, 50, 100, 250, 500], 50),
  ],
  pricing: {
    setupCents: 0,
    baseUnitCents: 285,
    referenceAreaCm2: 624,
    minUnitCents: 90,
    volumeTiers: [
      { minQty: 10, discountPct: 0, label: '10–24' },
      { minQty: 25, discountPct: 8, label: '25–49' },
      { minQty: 50, discountPct: 14, label: '50–99' },
      { minQty: 100, discountPct: 20, label: '100–249' },
      { minQty: 250, discountPct: 27, label: '250+' },
    ],
    shippingClass: 'courier',
  },
  exclusions: (size, config) => {
    if (config.grommets === 'none') return [];
    const r = 9; // grommet keep-out radius, mm
    const inset = 10;
    const corners: [number, number][] = [
      [inset, inset],
      [size.w - inset - r * 2, inset],
      [inset, size.h - inset - r * 2],
      [size.w - inset - r * 2, size.h - inset - r * 2],
    ];
    if (config.grommets === 'sides') {
      return [
        { x: corners[0][0], y: corners[0][1], w: r * 2, h: r * 2 },
        { x: corners[2][0], y: corners[2][1], w: r * 2, h: r * 2 },
      ];
    }
    return corners.map(([x, y]) => ({ x, y, w: r * 2, h: r * 2 }));
  },
  mergeFields: [
    { key: 'number', label: 'Race number', example: '147' },
    { key: 'name', label: 'Rider name', example: 'A. Rivera' },
    { key: 'club', label: 'Club', example: 'Peak CC' },
    { key: 'category', label: 'Category', example: 'V4' },
  ],
  designable: true,
  leadTimeDays: 2,
  featured: true,
};

const vinylDecals: ProductDef = {
  id: 'p-vinyl-decals',
  slug: 'vinyl-race-decals',
  division: 'race-numbers',
  name: 'Iron-on race decals',
  tagline: 'Numbers that survive the wash.',
  description:
    'Flex vinyl numbers and names cut and pressed for skinsuits, club kit and tri suits. Merge names for a full team in one pass.',
  highlights: [
    'Wash-rated to 60 °C',
    'Heat-transfer press finished',
    'Names merge from CSV',
    'Single or multi-colour',
  ],
  sizing: {
    mode: 'presets',
    allowCustom: true,
    presets: [
      { id: 'd60x60', label: '60 × 60 mm', w: 60, h: 60 },
      { id: 'd100x100', label: '100 × 100 mm', w: 100, h: 100 },
      { id: 'd150x150', label: '150 × 150 mm', w: 150, h: 150 },
      { id: 'd200x80', label: '200 × 80 mm', w: 200, h: 80 },
    ],
    defaultPreset: 'd100x100',
    minW: 30,
    maxW: 400,
    minH: 20,
    maxH: 400,
    step: 1,
    marginMm: 4,
  },
  params: [
    {
      id: 'vinyl',
      label: 'Vinyl',
      type: 'select',
      default: 'standard',
      options: [
        { value: 'standard', label: 'Standard flex', multiplier: 1 },
        { value: 'premium', label: 'Premium stretch', multiplier: 1.28 },
        { value: 'reflective', label: 'Reflective', multiplier: 1.85 },
      ],
    },
    {
      id: 'application',
      label: 'Supplied as',
      type: 'select',
      default: 'precut',
      options: [
        { value: 'precut', label: 'Pre-cut + weeded', multiplier: 1 },
        { value: 'sheet', label: 'Sheet, unweeded', multiplier: 0.9 },
      ],
    },
    { id: 'colour', label: 'Colours', type: 'select', default: 'full', options: COLOUR_OPTIONS },
    qty(5, [5, 10, 25, 50, 100, 250], 25),
  ],
  pricing: {
    setupCents: 750,
    baseUnitCents: 320,
    referenceAreaCm2: 100,
    minUnitCents: 80,
    volumeTiers: SHORT_RUN_TIERS,
    shippingClass: 'letter',
  },
  mergeFields: [
    { key: 'name', label: 'Rider name', example: 'RIVERA' },
    { key: 'number', label: 'Number', example: '147' },
    { key: 'size', label: 'Kit size', example: 'M' },
  ],
  designable: true,
  leadTimeDays: 4,
};

/* -------------------------------------------------------------------------- */
/* MTB boards                                                                 */
/* -------------------------------------------------------------------------- */

const mtbPlates: ProductDef = {
  id: 'p-mtb-plates',
  slug: 'mtb-number-plates',
  division: 'mtb-boards',
  name: 'MTB number plates',
  tagline: 'Drill zones built into the designer.',
  description:
      'Gravity plates in coroplast, foamex or alu-composite. Choose a hole pattern and the designer refuses to let artwork sit over a mounting point.',
  highlights: [
    'Hole pattern becomes a hard exclusion zone',
    'CNC drilled and deburred',
    'UV stable inks, 3-year outdoor rating',
    'Rider + class merge from CSV',
  ],
  sizing: {
    mode: 'presets',
    allowCustom: true,
    presets: [
      { id: 'std', label: 'Standard · 240 × 160', w: 240, h: 160 },
      { id: 'a4l', label: 'A4 landscape · 297 × 210', w: 297, h: 210 },
      { id: 'mini', label: 'Mini · 180 × 120', w: 180, h: 120 },
      { id: 'junior', label: 'Junior · 150 × 100', w: 150, h: 100 },
    ],
    defaultPreset: 'std',
    minW: 80,
    maxW: 400,
    minH: 60,
    maxH: 300,
    step: 1,
    marginMm: 12,
    orientation: 'free',
  },
  params: [
    {
      id: 'material',
      label: 'Material',
      type: 'select',
      default: 'coro5',
      options: [
        { value: 'coro5', label: '5 mm coroplast', multiplier: 1 },
        { value: 'foamex3', label: '3 mm foamex', multiplier: 1.45 },
        { value: 'alu3', label: '1.5 mm alu-composite', multiplier: 1.95 },
      ],
    },
    {
      id: 'holes',
      label: 'Mounting holes',
      type: 'select',
      default: 'four',
      help: 'Exclusion zones update the instant you change this.',
      options: [
        { value: 'four', label: '4 corner holes' },
        { value: 'zip', label: '2 zip-tie slots' },
        { value: 'none', label: 'None (adhesive)' },
      ],
    },
    {
      id: 'finish',
      label: 'Finish',
      type: 'select',
      default: 'none',
      options: [
        { value: 'none', label: 'As printed', multiplier: 1 },
        { value: 'lam', label: 'Anti-scuff lam', multiplier: 1.18 },
      ],
    },
    { id: 'colour', label: 'Print', type: 'select', default: 'full', options: COLOUR_OPTIONS },
    qty(5, [5, 10, 25, 50, 100, 250], 25),
  ],
  pricing: {
    setupCents: 0,
    baseUnitCents: 320,
    referenceAreaCm2: 384,
    minUnitCents: 120,
    volumeTiers: [
      { minQty: 5, discountPct: 0, label: '5–9' },
      { minQty: 10, discountPct: 8, label: '10–24' },
      { minQty: 25, discountPct: 16, label: '25–49' },
      { minQty: 50, discountPct: 24, label: '50–99' },
      { minQty: 100, discountPct: 32, label: '100+' },
    ],
    shippingClass: 'courier',
  },
  exclusions: (size, config) => {
    const holes = config.holes ?? 'four';
    if (holes === 'none') return [];
    const r = 6;
    if (holes === 'zip') {
      const y = size.h / 2 - 10;
      return [
        { x: 8, y, w: 30, h: 20 },
        { x: size.w - 38, y, w: 30, h: 20 },
      ];
    }
    const inset = 8;
    const pts: [number, number][] = [
      [inset, inset],
      [size.w - inset - r * 2, inset],
      [inset, size.h - inset - r * 2],
      [size.w - inset - r * 2, size.h - inset - r * 2],
    ];
    return pts.map(([x, y]) => ({ x, y, w: r * 2, h: r * 2 }));
  },
  mergeFields: [
    { key: 'number', label: 'Plate number', example: '7' },
    { key: 'rider', label: 'Rider', example: 'J. Okonkwo' },
    { key: 'category', label: 'Category', example: 'Elite Men' },
    { key: 'team', label: 'Team', example: 'Ridgeline Racing' },
  ],
  designable: true,
  leadTimeDays: 4,
  featured: true,
};

const pitBoards: ProductDef = {
  id: 'p-pit-boards',
  slug: 'mtb-pit-boards',
  division: 'mtb-boards',
  name: 'Pit & team boards',
  tagline: 'Big format branding for the team area.',
  description:
    'Large-format boards for pits, feed zones and course markings. Rigid, drilled to your pattern and finished flat.',
  highlights: [
    'Up to 1200 × 800 mm',
    'Stake or fence fixings',
    'Double-sided available',
    'Outdoor 3-year inks',
  ],
  sizing: {
    mode: 'presets',
    allowCustom: true,
    presets: [
      { id: 'pb600', label: '600 × 400 mm', w: 600, h: 400 },
      { id: 'pb900', label: '900 × 600 mm', w: 900, h: 600 },
      { id: 'pb1200', label: '1200 × 800 mm', w: 1200, h: 800 },
    ],
    defaultPreset: 'pb600',
    minW: 300,
    maxW: 1500,
    minH: 200,
    maxH: 1200,
    step: 10,
    marginMm: 20,
  },
  params: [
    {
      id: 'material',
      label: 'Material',
      type: 'select',
      default: 'coro5',
      options: [
        { value: 'coro5', label: '5 mm coroplast', multiplier: 1 },
        { value: 'foamex5', label: '5 mm foamex', multiplier: 1.5 },
      ],
    },
    {
      id: 'fixings',
      label: 'Fixings',
      type: 'select',
      default: 'none',
      options: [
        { value: 'none', label: 'None', multiplier: 1 },
        { value: 'eyelets', label: 'Eyelets (6)', multiplier: 1.09, setupCents: 500 },
        { value: 'stakes', label: 'Ground stakes (4)', multiplier: 1.18, setupCents: 1200 },
      ],
    },
    { id: 'sides', label: 'Printed sides', type: 'select', default: 'single', options: [
      { value: 'single', label: 'Single-sided', multiplier: 1 },
      { value: 'double', label: 'Double-sided', multiplier: 1.7 },
    ] },
    qty(2, [2, 5, 10, 25, 50], 5),
  ],
  pricing: {
    setupCents: 1500,
    baseUnitCents: 4200,
    referenceAreaCm2: 2400,
    minUnitCents: 1500,
    volumeTiers: [
      { minQty: 2, discountPct: 0, label: '2–4' },
      { minQty: 5, discountPct: 10, label: '5–9' },
      { minQty: 10, discountPct: 18, label: '10–24' },
      { minQty: 25, discountPct: 26, label: '25+' },
    ],
    shippingClass: 'freight',
  },
  exclusions: (size, _config) => {
    const pts: [number, number][] = [
      [15, 15],
      [size.w - 35, 15],
      [15, size.h - 35],
      [size.w - 35, size.h - 35],
    ];
    return pts.map(([x, y]) => ({ x, y, w: 20, h: 20 }));
  },
  mergeFields: [
    { key: 'zone', label: 'Zone code', example: 'ZN-04' },
    { key: 'message', label: 'Message', example: 'FEED ZONE AHEAD' },
  ],
  designable: true,
  leadTimeDays: 5,
};

/* -------------------------------------------------------------------------- */
/* Stamps                                                                     */
/* -------------------------------------------------------------------------- */

const selfInking: ProductDef = {
  id: 'p-self-inking',
  slug: 'self-inking-stamps',
  division: 'stamps',
  name: 'Self-inking stamps',
  tagline: 'Trodat-class mounts, laser-etched dies.',
  description:
    'Pick a mount, type the copy, we etch the die and fit the pad. Impressions up to 120 × 65 mm, 5000+ strikes before re-inking.',
  highlights: [
    'Seven mount sizes, priced by impression area',
    'Four ink colours',
    'Artwork proofed at true plate size',
    '5000+ impressions per pad',
  ],
  sizing: {
    mode: 'presets',
    allowCustom: false,
    presets: [
      { id: 's38x14', label: '38 × 14 mm', w: 38, h: 14 },
      { id: 's47x18', label: '47 × 18 mm', w: 47, h: 18 },
      { id: 's59x28', label: '59 × 28 mm', w: 59, h: 28 },
      { id: 's69x28', label: '69 × 28 mm', w: 69, h: 28 },
      { id: 's84x40', label: '84 × 40 mm', w: 84, h: 40 },
      { id: 's100x50', label: '100 × 50 mm', w: 100, h: 50 },
      { id: 's120x65', label: '120 × 65 mm', w: 120, h: 65 },
    ],
    defaultPreset: 's69x28',
    marginMm: 3,
  },
  params: [
    {
      id: 'ink',
      label: 'Ink colour',
      type: 'select',
      default: 'black',
      options: [
        { value: 'black', label: 'Black', multiplier: 1 },
        { value: 'blue', label: 'Blue', multiplier: 1 },
        { value: 'red', label: 'Red', multiplier: 1 },
        { value: 'green', label: 'Green', multiplier: 1, unitSurchargeCents: 50 },
      ],
    },
    {
      id: 'pad',
      label: 'Ink type',
      type: 'select',
      default: 'standard',
      options: [
        { value: 'standard', label: 'Standard (paper)', multiplier: 1 },
        { value: 'oil', label: 'Oil-based (non-porous)', multiplier: 1.16 },
        { value: 'food', label: 'Food-safe date ink', multiplier: 1.42 },
      ],
    },
    {
      id: 'mount',
      label: 'Housing',
      type: 'select',
      default: 'trodat',
      options: [
        { value: 'trodat', label: 'Original mount', multiplier: 1 },
        { value: 'value', label: 'Value mount', multiplier: 0.84 },
      ],
    },
    qty(1, [1, 2, 5, 10, 25, 50], 5),
  ],
  pricing: {
    setupCents: 900,
    baseUnitCents: 1150,
    referenceAreaCm2: 19.3,
    minUnitCents: 650,
    volumeTiers: SHORT_RUN_TIERS,
    shippingClass: 'letter',
  },
  mergeFields: [
    { key: 'line1', label: 'Text line 1', example: 'RECEIVED' },
    { key: 'line2', label: 'Text line 2', example: '14 MAR 2026' },
  ],
  designable: true,
  leadTimeDays: 3,
};

const rubberStamps: ProductDef = {
  id: 'p-rubber-stamps',
  slug: 'laser-etched-rubber-stamps',
  division: 'stamps',
  name: 'Laser-etched rubber stamps',
  tagline: 'Bare dies for mounts, books and jigs.',
  description:
    'Unmounted rubber dies cut from 2.3 mm red rubber — drop them into an existing holder, a pocket stamp or a registration jig.',
  highlights: [
    '1.5 mm relief, crisp on textured stock',
    'Unmounted or on a wooden handle',
    'Fine text down to 1.2 mm',
    'Deep-etch for uneven surfaces',
  ],
  sizing: {
    mode: 'presets',
    allowCustom: true,
    presets: [
      { id: 'r38x14', label: '38 × 14 mm', w: 38, h: 14 },
      { id: 'r60x30', label: '60 × 30 mm', w: 60, h: 30 },
      { id: 'r100x40', label: '100 × 40 mm', w: 100, h: 40 },
      { id: 'r140x60', label: '140 × 60 mm', w: 140, h: 60 },
    ],
    defaultPreset: 'r60x30',
    minW: 15,
    maxW: 200,
    minH: 10,
    maxH: 120,
    step: 1,
    marginMm: 3,
  },
  params: [
    {
      id: 'relief',
      label: 'Relief',
      type: 'select',
      default: 'std',
      options: [
        { value: 'std', label: 'Standard 1.5 mm', multiplier: 1 },
        { value: 'deep', label: 'Deep 2.5 mm', multiplier: 1.3 },
      ],
    },
    {
      id: 'backing',
      label: 'Backing',
      type: 'select',
      default: 'none',
      options: [
        { value: 'none', label: 'None', multiplier: 1 },
        { value: 'cling', label: 'Cling foam', multiplier: 1.22 },
        { value: 'wood', label: 'Wooden handle', multiplier: 1.6, setupCents: 400 },
      ],
    },
    qty(1, [1, 2, 5, 10, 25, 50], 5),
  ],
  pricing: {
    setupCents: 500,
    baseUnitCents: 690,
    referenceAreaCm2: 18,
    minUnitCents: 300,
    volumeTiers: SHORT_RUN_TIERS,
    shippingClass: 'letter',
  },
  mergeFields: [{ key: 'code', label: 'Reference', example: 'QC-02' }],
  designable: true,
  leadTimeDays: 3,
};

/* -------------------------------------------------------------------------- */
/* Trophies                                                                    */
/* -------------------------------------------------------------------------- */

const engravedTrophies: ProductDef = {
  id: 'p-engraved-trophies',
  slug: 'engraved-trophies',
  division: 'trophies',
  name: 'Engraved trophies',
  tagline: 'Cups, shields and figures with a fixed plate zone.',
  description:
    'Choose the award height and metal finish; the engraving plate is a hard printable zone so copy never runs off the mount. Merge recipient names for the whole podium.',
  highlights: [
    'Engraving zone enforced in the designer',
    'Gold, silver, bronze and nickel plates',
    'Recipient merge from CSV',
    'Blister-packed for safe delivery',
  ],
  sizing: {
    mode: 'presets',
    allowCustom: false,
    presets: [
      { id: 't100', label: 'Small · 100 mm', w: 80, h: 100 },
      { id: 't150', label: 'Medium · 150 mm', w: 100, h: 150 },
      { id: 't200', label: 'Large · 200 mm', w: 120, h: 200 },
      { id: 't300', label: 'Presentation · 300 mm', w: 150, h: 300 },
    ],
    defaultPreset: 't150',
    marginMm: 18,
    orientation: 'portrait',
  },
  params: [
    {
      id: 'finish',
      label: 'Plate finish',
      type: 'select',
      default: 'gold',
      options: [
        { value: 'gold', label: 'Gold', multiplier: 1 },
        { value: 'silver', label: 'Silver', multiplier: 1 },
        { value: 'bronze', label: 'Bronze', multiplier: 1 },
        { value: 'nickel', label: 'Nickel', multiplier: 1.14 },
      ],
    },
    {
      id: 'fill',
      label: 'Engraving',
      type: 'select',
      default: 'filled',
      options: [
        { value: 'filled', label: 'Black filled', multiplier: 1 },
        { value: 'plain', label: 'Etched, no fill', multiplier: 0.94 },
        { value: 'colour', label: 'Colour filled', multiplier: 1.18 },
      ],
    },
    {
      id: 'packaging',
      label: 'Packaging',
      type: 'select',
      default: 'indiv',
      options: [
        { value: 'indiv', label: 'Individual boxes', multiplier: 1 },
        { value: 'bulk', label: 'Bulk packed', multiplier: 0.95 },
      ],
    },
    qty(1, [1, 3, 5, 10, 25, 50], 5),
  ],
  pricing: {
    setupCents: 1200,
    baseUnitCents: 2450,
    referenceAreaCm2: 150,
    minUnitCents: 950,
    volumeTiers: [
      { minQty: 1, discountPct: 0, label: '1–2' },
      { minQty: 3, discountPct: 8, label: '3–9' },
      { minQty: 10, discountPct: 16, label: '10–24' },
      { minQty: 25, discountPct: 24, label: '25–49' },
      { minQty: 50, discountPct: 32, label: '50+' },
    ],
    shippingClass: 'courier',
  },
  mergeFields: [
    { key: 'recipient', label: 'Recipient', example: 'S. Bhatt' },
    { key: 'achievement', label: 'Achievement', example: '1st Place · V4 Men' },
    { key: 'event', label: 'Event', example: 'Peak Spring Crit' },
    { key: 'date', label: 'Date', example: '12 April 2026' },
  ],
  designable: true,
  leadTimeDays: 5,
  featured: true,
};

const acrylicAwards: ProductDef = {
  id: 'p-acrylic-awards',
  slug: 'acrylic-awards',
  division: 'trophies',
  name: 'Acrylic awards',
  tagline: 'Frosted edge, deep-etched face.',
  description:
    'Contemporary flat awards in 5 mm acrylic, laser-etched on the reverse so the copy floats. Choose a size and a stand colour.',
  highlights: [
    'Deep etch on the reverse face',
    'Polished bevelled edges',
    'Black or clear display stand',
    'Gift box included',
  ],
  sizing: {
    mode: 'presets',
    allowCustom: true,
    presets: [
      { id: 'a130', label: '130 × 180 mm', w: 130, h: 180 },
      { id: 'a150', label: '150 × 200 mm', w: 150, h: 200 },
      { id: 'a200', label: '200 × 250 mm', w: 200, h: 250 },
      { id: 'a250', label: '250 × 300 mm', w: 250, h: 300 },
    ],
    defaultPreset: 'a150',
    minW: 80,
    maxW: 400,
    minH: 100,
    maxH: 500,
    step: 5,
    marginMm: 20,
    orientation: 'portrait',
  },
  params: [
    {
      id: 'stand',
      label: 'Stand',
      type: 'select',
      default: 'clear',
      options: [
        { value: 'clear', label: 'Clear acrylic', multiplier: 1 },
        { value: 'black', label: 'Black acrylic', multiplier: 1.06 },
        { value: 'wood', label: 'Walnut base', multiplier: 1.34 },
      ],
    },
    {
      id: 'etch',
      label: 'Etch finish',
      type: 'select',
      default: 'frost',
      options: [
        { value: 'frost', label: 'Frost white', multiplier: 1 },
        { value: 'black', label: 'Black backed', multiplier: 1.12 },
      ],
    },
    qty(1, [1, 3, 5, 10, 25], 3),
  ],
  pricing: {
    setupCents: 950,
    baseUnitCents: 3100,
    referenceAreaCm2: 300,
    minUnitCents: 1800,
    volumeTiers: [
      { minQty: 1, discountPct: 0, label: '1–2' },
      { minQty: 3, discountPct: 8, label: '3–9' },
      { minQty: 10, discountPct: 15, label: '10–24' },
      { minQty: 25, discountPct: 22, label: '25+' },
    ],
    shippingClass: 'courier',
  },
  mergeFields: [
    { key: 'recipient', label: 'Recipient', example: 'M. Lindqvist' },
    { key: 'achievement', label: 'Achievement', example: 'Service 10 years' },
    { key: 'date', label: 'Date', example: '03 June 2026' },
  ],
  designable: true,
  leadTimeDays: 5,
};

/* -------------------------------------------------------------------------- */
/* Laser cut                                                                   */
/* -------------------------------------------------------------------------- */

const laserSigns: ProductDef = {
  id: 'p-laser-signs',
  slug: 'laser-cut-signs',
  division: 'laser-cut',
  name: 'Laser-cut signs',
  tagline: 'Ply and acrylic, kerf-compensated.',
  description:
    'Interior and wayfinding signs cut to your outline with engraved fills. Standoff fixings become exclusion zones so nothing drills through a letter.',
  highlights: [
    'Birch ply and cast acrylic',
    'Engraved fill + cut outline',
    'Standoff holes auto-excluded',
    'Edges polished on acrylic',
  ],
  sizing: {
    mode: 'presets',
    allowCustom: true,
    presets: [
      { id: 'ls100', label: '100 × 100 mm', w: 100, h: 100 },
      { id: 'ls200', label: '200 × 200 mm', w: 200, h: 200 },
      { id: 'ls300', label: '300 × 150 mm', w: 300, h: 150 },
      { id: 'ls450', label: '450 × 200 mm', w: 450, h: 200 },
    ],
    defaultPreset: 'ls200',
    minW: 50,
    maxW: 1200,
    minH: 50,
    maxH: 800,
    step: 5,
    marginMm: 12,
  },
  params: [
    {
      id: 'material',
      label: 'Material',
      type: 'select',
      default: 'ply3',
      options: [
        { value: 'ply3', label: 'Birch ply 3 mm', multiplier: 1 },
        { value: 'ply6', label: 'Birch ply 6 mm', multiplier: 1.42 },
        { value: 'acr3', label: 'Cast acrylic 3 mm', multiplier: 1.55 },
        { value: 'acr5', label: 'Cast acrylic 5 mm', multiplier: 1.9 },
      ],
    },
    {
      id: 'finish',
      label: 'Finish',
      type: 'select',
      default: 'raw',
      options: [
        { value: 'raw', label: 'Natural', multiplier: 1 },
        { value: 'stain', label: 'Dark stain', multiplier: 1.16 },
        { value: 'paint', label: 'Spray painted edge', multiplier: 1.32 },
      ],
    },
    {
      id: 'fixings',
      label: 'Fixings',
      type: 'select',
      default: 'none',
      options: [
        { value: 'none', label: 'None', multiplier: 1 },
        { value: 'standoff', label: '4 × 25 mm standoffs', multiplier: 1.2, setupCents: 1500 },
        { value: 'keyhole', label: '2 × keyhole slots', multiplier: 1.08 },
      ],
    },
    qty(1, [1, 2, 5, 10, 25, 50], 5),
  ],
  pricing: {
    setupCents: 1800,
    baseUnitCents: 3800,
    referenceAreaCm2: 400,
    minUnitCents: 900,
    volumeTiers: [
      { minQty: 1, discountPct: 0, label: '1–4' },
      { minQty: 5, discountPct: 10, label: '5–9' },
      { minQty: 10, discountPct: 18, label: '10–24' },
      { minQty: 25, discountPct: 26, label: '25+' },
    ],
    shippingClass: 'courier',
  },
  exclusions: (size, config) => {
    if (config.fixings !== 'standoff') return [];
    const inset = 14;
    const r = 8;
    const pts: [number, number][] = [
      [inset, inset],
      [size.w - inset - r * 2, inset],
      [inset, size.h - inset - r * 2],
      [size.w - inset - r * 2, size.h - inset - r * 2],
    ];
    return pts.map(([x, y]) => ({ x, y, w: r * 2, h: r * 2 }));
  },
  mergeFields: [
    { key: 'room', label: 'Room / code', example: 'STUDIO 2' },
    { key: 'detail', label: 'Detail', example: 'No entry' },
  ],
  designable: true,
  leadTimeDays: 4,
};

const coasters: ProductDef = {
  id: 'p-laser-coasters',
  slug: 'laser-cut-coasters',
  division: 'laser-cut',
  name: 'Laser-cut coasters',
  tagline: 'Sets engraved with your mark.',
  description:
    'Square, round or hex coasters engraved with a logo or a short message. Sold in sets — the unit price steps down as the set count climbs.',
  highlights: [
    'Square, round or hex outline',
    'Engraved logo or line art',
    'Sets of 4, 6 or 12',
    'Optional felt backing',
  ],
  sizing: {
    mode: 'presets',
    allowCustom: false,
    presets: [
      { id: 'c90r', label: 'Round ⌀90 mm', w: 90, h: 90 },
      { id: 'c100s', label: 'Square 100 mm', w: 100, h: 100 },
      { id: 'c110h', label: 'Hex 110 mm', w: 110, h: 95 },
      { id: 'c120r', label: 'Round ⌀120 mm', w: 120, h: 120 },
    ],
    defaultPreset: 'c100s',
    marginMm: 8,
  },
  params: [
    {
      id: 'material',
      label: 'Material',
      type: 'select',
      default: 'ply3',
      options: [
        { value: 'ply3', label: 'Birch ply 3 mm', multiplier: 1 },
        { value: 'ply4', label: 'Birch ply 4 mm', multiplier: 1.2 },
        { value: 'cork', label: 'Cork 3 mm', multiplier: 1.35 },
        { value: 'acr4', label: 'Acrylic 4 mm', multiplier: 1.6 },
      ],
    },
    {
      id: 'backing',
      label: 'Backing',
      type: 'select',
      default: 'none',
      options: [
        { value: 'none', label: 'None', multiplier: 1 },
        { value: 'felt', label: 'Felt pad', multiplier: 1.14, setupCents: 300 },
      ],
    },
    {
      id: 'shape',
      label: 'Outline',
      type: 'select',
      default: 'square',
      options: [
        { value: 'square', label: 'Square', multiplier: 1 },
        { value: 'round', label: 'Round', multiplier: 1.06 },
        { value: 'hex', label: 'Hexagonal', multiplier: 1.1 },
      ],
    },
    qty(4, [4, 8, 12, 24, 48, 96, 200], 12),
  ],
  pricing: {
    setupCents: 600,
    baseUnitCents: 450,
    referenceAreaCm2: 100,
    minUnitCents: 180,
    volumeTiers: [
      { minQty: 4, discountPct: 0, label: '4–11' },
      { minQty: 12, discountPct: 12, label: '12–23' },
      { minQty: 24, discountPct: 20, label: '24–47' },
      { minQty: 48, discountPct: 28, label: '48–95' },
      { minQty: 96, discountPct: 36, label: '96–199' },
      { minQty: 200, discountPct: 44, label: '200+' },
    ],
    shippingClass: 'courier',
  },
  mergeFields: [
    { key: 'message', label: 'Message', example: 'THANK YOU' },
    { key: 'edition', label: 'Edition', example: 'No. 042' },
  ],
  designable: true,
  leadTimeDays: 4,
};

/* -------------------------------------------------------------------------- */
/* Registry                                                                    */
/* -------------------------------------------------------------------------- */

export const PRODUCTS: ProductDef[] = [
  dieCutLabels,
  barcodeLabels,
  coroplastNumbers,
  vinylDecals,
  mtbPlates,
  pitBoards,
  selfInking,
  rubberStamps,
  engravedTrophies,
  acrylicAwards,
  laserSigns,
  coasters,
];

const BY_SLUG = new Map(PRODUCTS.map((p) => [p.slug, p]));
const BY_ID = new Map(PRODUCTS.map((p) => [p.id, p]));

export function getProduct(slug: string): ProductDef | undefined {
  return BY_SLUG.get(slug);
}

/**
 * Server → client catalogue hand-off: drops the `exclusions` resolver (server
 * only) so the client bundle never receives executable functions.
 */
export function toClientProduct(product: ProductDef): ClientProduct {
  const { exclusions: _omit, ...rest } = product;
  return rest;
}

export function getProductById(id: string): ProductDef | undefined {
  return BY_ID.get(id);
}

export function productsByDivision(division: string): ProductDef[] {
  return PRODUCTS.filter((p) => p.division === division);
}
