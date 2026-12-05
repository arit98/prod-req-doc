/**
 * Zone constraints — the part of the designer that makes it *web-to-print*
 * rather than a generic canvas app.
 *
 * Everything is computed from the element's rotated bounding box, so a 45°
 * rotated badge is still held inside the printable area.
 */

import { exclusionZones, printableZone } from './zones';
import type { DesignDoc, DesignElement, Zone } from './types';

export interface BBox {
  cx: number;
  cy: number;
  w: number;
  h: number;
  x: number;
  y: number;
}

export type ViolationCode = 'outside-printable' | 'overlaps-exclusion';

export interface Violation {
  code: ViolationCode;
  message: string;
  zoneId?: string;
}

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

/** Axis-aligned bounding box of the element *after* rotation, in mm. */
export function boundingBox(el: DesignElement): BBox {
  const rad = ((el.rotation ?? 0) * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  const w = el.w * c + el.h * s;
  const h = el.w * s + el.h * c;
  const cx = el.x + el.w / 2;
  const cy = el.y + el.h / 2;
  return { cx, cy, w, h, x: cx - w / 2, y: cy - h / 2 };
}

export function overlaps(a: BBox, b: { x: number; y: number; w: number; h: number }): boolean {
  return (
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
  );
}

export function contains(outer: Zone, inner: BBox): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.w <= outer.x + outer.w &&
    inner.y + inner.h <= outer.y + outer.h
  );
}

/** Reports why an element is not legally printable (empty array = good to go). */
export function violations(el: DesignElement, doc: DesignDoc): Violation[] {
  const out: Violation[] = [];
  const box = boundingBox(el);
  const printable = printableZone(doc.zones);

  if (!contains(printable, box)) {
    out.push({
      code: 'outside-printable',
      message: `“${labelFor(el)}” sits outside the printable area — it would be trimmed off.`,
      zoneId: printable.id,
    });
  }

  for (const zone of exclusionZones(doc.zones)) {
    if (overlaps(box, zone)) {
      out.push({
        code: 'overlaps-exclusion',
        message: `“${labelFor(el)}” overlaps the ${zone.name.toLowerCase()}.`,
        zoneId: zone.id,
      });
    }
  }
  return out;
}

export function labelFor(el: DesignElement): string {
  if (el.kind === 'text') return el.text.slice(0, 24) || 'Text';
  if (el.kind === 'image') return 'Image';
  if (el.kind === 'rect') return 'Rectangle';
  return 'Ellipse';
}

/** True when every element is inside the printable area and clear of exclusions. */
export function validateDesign(doc: DesignDoc): Violation[] {
  return doc.elements.flatMap((el) => violations(el, doc));
}

/**
 * Snaps an element back into the legal area.
 *
 * 1. Shrink anything larger than the printable area.
 * 2. Clamp the centre so the rotated bbox fits inside the printable zone.
 * 3. Push the element out of any exclusion zone along the axis of least
 *    penetration (a hole in the corner should nudge, not teleport, the artwork).
 */
export function constrainElement(el: DesignElement, doc: DesignDoc): DesignElement {
  const printable = printableZone(doc.zones);

  let w = Math.min(el.w, printable.w);
  let h = Math.min(el.h, printable.h);
  w = Math.max(w, 1);
  h = Math.max(h, 1);

  const rad = ((el.rotation ?? 0) * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  const bw = w * c + h * s;
  const bh = w * s + h * c;

  let cx = el.x + el.w / 2;
  let cy = el.y + el.h / 2;

  // 1+2 — fit inside the printable area.
  cx = bw >= printable.w ? printable.x + printable.w / 2 : clamp(cx, printable.x + bw / 2, printable.x + printable.w - bw / 2);
  cy = bh >= printable.h ? printable.y + printable.h / 2 : clamp(cy, printable.y + bh / 2, printable.y + printable.h - bh / 2);

  // 3 — escape exclusion zones.
  const exclusions = exclusionZones(doc.zones);
  for (let pass = 0; pass <= exclusions.length; pass++) {
    const box: BBox = { cx, cy, w: bw, h: bh, x: cx - bw / 2, y: cy - bh / 2 };
    const hit = exclusions.find((zone) => overlaps(box, zone));
    if (!hit) break;

    const left = box.x + box.w - hit.x; // pushed left
    const right = hit.x + hit.w - box.x; // pushed right
    const up = box.y + box.h - hit.y;
    const down = hit.y + hit.h - box.y;

    const moves: { dist: number; apply: () => void }[] = [
      { dist: right, apply: () => (cx += right) },
      { dist: left, apply: () => (cx -= left) },
      { dist: down, apply: () => (cy += down) },
      { dist: up, apply: () => (cy -= up) },
    ].sort((a, b) => a.dist - b.dist);

    moves[0].apply();

    cx = bw >= printable.w ? printable.x + printable.w / 2 : clamp(cx, printable.x + bw / 2, printable.x + printable.w - bw / 2);
    cy = bh >= printable.h ? printable.y + printable.h / 2 : clamp(cy, printable.y + bh / 2, printable.y + printable.h - bh / 2);
  }

  return { ...el, x: Math.round((cx - w / 2) * 100) / 100, y: Math.round((cy - h / 2) * 100) / 100, w, h };
}
