/**
 * Turns a raw configuration payload into a validated, fully-resolved product:
 * defaults applied, numbers clamped, size negotiated, errors collected.
 *
 * This runs identically on the client (live preview) and the server (order
 * creation), which is what keeps the price the customer saw equal to the price
 * they are charged.
 */

import type { Config, ProductDef, ResolvedProduct } from './types';

export interface ConfigInput {
  preset?: string;
  width?: number | string;
  height?: number | string;
  [key: string]: unknown;
}

const num = (v: unknown): number | undefined => {
  if (v === undefined || v === null || v === '') return undefined;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : undefined;
};

function clampToStep(value: number, min?: number, max?: number, step?: number): number {
  let v = value;
  if (min !== undefined) v = Math.max(min, v);
  if (max !== undefined) v = Math.min(max, v);
  if (step && step > 0) {
    // Guard against float drift (e.g. 0.1 * 3) by snapping to the nearest step.
    v = Math.round(v / step) * step;
    if (min !== undefined) v = Math.max(min, v);
    if (max !== undefined) v = Math.min(max, v);
  }
  return Math.round(v * 1000) / 1000;
}

function resolveSize(product: ProductDef, raw: ConfigInput, errors: string[]): { w: number; h: number; preset?: string } {
  const s = product.sizing;

  if (s.mode === 'fixed' && s.fixed) {
    return { w: s.fixed.w, h: s.fixed.h };
  }

  const wantsCustom =
    s.allowCustom === true &&
    (raw.preset === 'custom' || (raw.preset === undefined && raw.width !== undefined));

  if (s.mode === 'presets' && !wantsCustom) {
    const requested = typeof raw.preset === 'string' ? raw.preset : s.defaultPreset;
    const preset =
      s.presets?.find((p) => p.id === requested) ??
      s.presets?.find((p) => p.id === s.defaultPreset) ??
      s.presets?.[0];
    if (!preset) {
      errors.push('Choose a size to continue.');
      return { w: s.defaultW ?? 100, h: s.defaultH ?? 100 };
    }
    return { w: preset.w, h: preset.h, preset: preset.id };
  }

  // Custom / free sizing
  const w = num(raw.width) ?? s.defaultW ?? s.presets?.[0]?.w ?? 100;
  const h = num(raw.height) ?? s.defaultH ?? s.presets?.[0]?.h ?? 100;

  if (num(raw.width) === undefined && num(raw.height) === undefined && !s.allowCustom) {
    errors.push('Enter both a width and a height.');
    return { w: s.defaultW ?? 100, h: s.defaultH ?? 100 };
  }

  let width = clampToStep(w, s.minW, s.maxW, s.step);
  let height = clampToStep(h, s.minH, s.maxH, s.step);

  if (s.orientation === 'portrait' && width > height) [width, height] = [height, width];
  if (s.orientation === 'landscape' && height > width) [width, height] = [height, width];

  return { w: width, h: height, preset: 'custom' };
}

export function resolveProduct(product: ProductDef, raw: ConfigInput): ResolvedProduct {
  const errors: string[] = [];
  const config: Config = {};

  for (const def of product.params) {
    let value = raw[def.id];
    if (value === undefined || value === null || value === '') value = def.default;

    if (value === undefined || value === null || value === '') {
      if (def.required) errors.push(`${def.label} is required.`);
      continue;
    }

    switch (def.type) {
      case 'number': {
        const n = num(value);
        if (n === undefined) {
          errors.push(`${def.label} must be a number.`);
          break;
        }
        if (def.min !== undefined && n < def.min) {
          errors.push(`${def.label} must be at least ${def.min}.`);
        }
        if (def.max !== undefined && n > def.max) {
          errors.push(`${def.label} must be ${def.max} or less.`);
        }
        config[def.id] = clampToStep(n, def.min, def.max, def.step);
        break;
      }
      case 'toggle':
        config[def.id] = value === true || value === 'true' || value === 'on';
        break;
      case 'select': {
        const s = String(value);
        if (def.options && !def.options.some((o) => o.value === s)) {
          errors.push(`${def.label}: “${s}” is not a valid choice.`);
          break;
        }
        config[def.id] = s;
        break;
      }
      default:
        config[def.id] = String(value).slice(0, 500);
    }
  }

  const size = resolveSize(product, raw, errors);
  if (size.preset) config.preset = size.preset;

  return { product, config, size: { w: size.w, h: size.h }, errors };
}

/** The size a preset id maps to — used by the designer before any config exists. */
export function presetSize(product: ProductDef, presetId?: string) {
  const preset =
    product.sizing.presets?.find((p) => p.id === presetId) ??
    product.sizing.presets?.find((p) => p.id === product.sizing.defaultPreset) ??
    product.sizing.presets?.[0];
  if (preset) return { w: preset.w, h: preset.h };
  if (product.sizing.fixed) return { ...product.sizing.fixed };
  return { w: product.sizing.defaultW ?? 100, h: product.sizing.defaultH ?? 100 };
}
