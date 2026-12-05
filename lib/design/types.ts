/**
 * Design document model.
 *
 * Every coordinate is MILLIMETRES from the top-left of the trim. Working in mm
 * (rather than px) is what makes the on-screen preview, the proof PNG and the
 * exported PDF agree with each other and with the physical print.
 */

export type ElementKind = 'text' | 'image' | 'rect' | 'ellipse';

export type ZoneKind = 'trim' | 'printable' | 'exclusion';

export interface Zone {
  id: string;
  kind: ZoneKind;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface BaseElement {
  id: string;
  kind: ElementKind;
  /** Top-left corner, mm. */
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number; // degrees, clockwise
  opacity: number; // 0–1
  locked?: boolean;
}

export interface TextElement extends BaseElement {
  kind: 'text';
  text: string;
  fontFamily: 'sans' | 'serif' | 'mono';
  fontWeight: 'normal' | 'bold';
  fontStyle: 'normal' | 'italic';
  /** Type size in mm — matches the physical scale of the artwork. */
  fontSize: number;
  lineHeight: number; // multiplier
  align: 'left' | 'center' | 'right';
  valign: 'top' | 'middle' | 'bottom';
  color: string;
  uppercase: boolean;
  /** Bound variable-data column, e.g. `number` for {{number}} placeholders. */
  mergeField?: string;
}

export interface ImageElement extends BaseElement {
  kind: 'image';
  src: string; // data URL (png/jpeg)
  fit: 'contain' | 'cover';
}

export interface RectElement extends BaseElement {
  kind: 'rect';
  fill: string;
  stroke: string;
  strokeWidth: number;
  radius: number;
}

export interface EllipseElement extends BaseElement {
  kind: 'ellipse';
  fill: string;
  stroke: string;
  strokeWidth: number;
}

export type DesignElement = TextElement | ImageElement | RectElement | EllipseElement;

export interface DesignDoc {
  version: 1;
  widthMm: number;
  heightMm: number;
  background: string;
  zones: Zone[];
  elements: DesignElement[];
  meta: {
    productSlug: string;
    preset?: string;
    /**
     * The resolved configuration this artwork was built for (stock, material,
     * quantity …). Carried on the document because an order is *derived* from
     * the design — without it the server could not re-price or rebuild zones.
     */
    config?: Record<string, string | number | boolean>;
  };
}

/** Replaces `{{key}}` tokens with values from a variable-data row. */
export function interpolate(text: string, row?: Record<string, string | number> | null): string {
  if (!row) return text;
  return text.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (match, key: string) =>
    key in row ? String(row[key]) : match,
  );
}

/** Every `{{token}}` referenced by the artwork, de-duplicated. */
export function usedMergeFields(doc: DesignDoc): string[] {
  const found = new Set<string>();
  for (const el of doc.elements) {
    if (el.kind !== 'text') continue;
    for (const m of el.text.matchAll(/\{\{\s*([\w.-]+)\s*\}\}/g)) found.add(m[1]);
    if (el.mergeField) found.add(el.mergeField);
  }
  return [...found];
}
