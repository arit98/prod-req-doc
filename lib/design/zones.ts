/**
 * Printable-zone construction.
 *
 * Every product declares a trim size and a non-printable margin; some also
 * declare exclusion zones (grommets, drill holes, standoff fixings). Those
 * zones are what the designer enforces — artwork physically cannot be left
 * sitting on a mounting hole.
 */

import type { ProductDef } from '../catalog/types';
import type { Config } from '../catalog/types';
import type { Zone } from './types';

export function buildZones(
  product: ProductDef,
  size: { w: number; h: number },
  config: Config = {},
): Zone[] {
  const margin = Math.max(0, Math.min(product.sizing.marginMm ?? 0, Math.min(size.w, size.h) / 2 - 1));

  const zones: Zone[] = [
    { id: 'trim', kind: 'trim', name: 'Trim edge', x: 0, y: 0, w: size.w, h: size.h },
  ];

  if (margin > 0) {
    zones.push({
      id: 'printable',
      kind: 'printable',
      name: 'Printable area',
      x: margin,
      y: margin,
      w: size.w - margin * 2,
      h: size.h - margin * 2,
    });
  } else {
    // No declared margin → the whole trim is printable.
    zones.push({ id: 'printable', kind: 'printable', name: 'Printable area', x: 0, y: 0, w: size.w, h: size.h });
  }

  const exclusions = product.exclusions?.(size, config) ?? [];
  exclusions.forEach((rect, i) => {
    zones.push({
      id: `exclusion-${i + 1}`,
      kind: 'exclusion',
      name: 'No-print zone',
      x: rect.x,
      y: rect.y,
      w: rect.w,
      h: rect.h,
    });
  });

  return zones;
}

export function printableZone(zones: Zone[]): Zone {
  return zones.find((z) => z.kind === 'printable') ?? zones[0];
}

export function exclusionZones(zones: Zone[]): Zone[] {
  return zones.filter((z) => z.kind === 'exclusion');
}
