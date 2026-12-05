/**
 * Canvas renderer — one code path for the live editor preview, the proof
 * image and the "what you see is what prints" panel.
 *
 * Everything is laid out in millimetres and scaled by `pxPerMm`, so zooming
 * never changes the geometry the customer is approving.
 */

import { canvasFont, wrapLines } from './text';
import type { DesignDoc, DesignElement, TextElement, Zone } from './types';
import { interpolate } from './types';

export interface RenderOptions {
  /** Pixels per millimetre. Defaults to 96 dpi (≈3.78 px/mm) for screen. */
  pxPerMm?: number;
  /** Draw trim/printable/exclusion overlays (never exported to production). */
  showGuides?: boolean;
  /** Variable-data row used to resolve {{token}} placeholders. */
  row?: Record<string, string | number> | null;
  /** Paint the background colour (set false for transparent artwork). */
  background?: boolean;
}

const imageCache = new Map<string, HTMLImageElement>();

async function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (typeof window === 'undefined') return null;
  const cached = imageCache.get(src);
  if (cached && cached.complete) return cached;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      imageCache.set(src, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function hexToRgba(hex: string, alpha = 1): string {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return hex;
  return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
}

/** Draws a single element, already positioned in mm. */
async function drawElement(
  ctx: CanvasRenderingContext2D,
  el: DesignElement,
  doc: DesignDoc,
  pxPerMm: number,
  row?: Record<string, string | number> | null,
): Promise<void> {
  ctx.save();
  ctx.globalAlpha = el.opacity ?? 1;

  const cx = (el.x + el.w / 2) * pxPerMm;
  const cy = (el.y + el.h / 2) * pxPerMm;
  ctx.translate(cx, cy);
  ctx.rotate(((el.rotation ?? 0) * Math.PI) / 180);
  const w = el.w * pxPerMm;
  const h = el.h * pxPerMm;
  const left = -w / 2;
  const top = -h / 2;

  switch (el.kind) {
    case 'rect': {
      ctx.beginPath();
      if (el.radius > 0 && 'roundRect' in ctx) {
        ctx.roundRect(left, top, w, h, el.radius * pxPerMm);
      } else {
        ctx.rect(left, top, w, h);
      }
      if (el.fill && el.fill !== 'transparent') {
        ctx.fillStyle = el.fill;
        ctx.fill();
      }
      if (el.strokeWidth > 0 && el.stroke) {
        ctx.strokeStyle = el.stroke;
        ctx.lineWidth = el.strokeWidth * pxPerMm;
        ctx.stroke();
      }
      break;
    }
    case 'ellipse': {
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(w / 2, 0.5), Math.max(h / 2, 0.5), 0, 0, Math.PI * 2);
      if (el.fill && el.fill !== 'transparent') {
        ctx.fillStyle = el.fill;
        ctx.fill();
      }
      if (el.strokeWidth > 0 && el.stroke) {
        ctx.strokeStyle = el.stroke;
        ctx.lineWidth = el.strokeWidth * pxPerMm;
        ctx.stroke();
      }
      break;
    }
    case 'image': {
      const img = await loadImage(el.src);
      if (img) {
        const scale =
          el.fit === 'cover'
            ? Math.max(w / img.naturalWidth, h / img.naturalHeight)
            : Math.min(w / img.naturalWidth, h / img.naturalHeight);
        const dw = img.naturalWidth * scale;
        const dh = img.naturalHeight * scale;
        if (el.fit === 'cover') {
          ctx.save();
          ctx.beginPath();
          ctx.rect(left, top, w, h);
          ctx.clip();
          ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
          ctx.restore();
        } else {
          ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
        }
      } else {
        // Placeholder so a broken/unsupported image is still visible in proofing.
        ctx.fillStyle = '#e8e8e8';
        ctx.fillRect(left, top, w, h);
        ctx.fillStyle = '#8a8a8a';
        ctx.font = canvasFont(
          { fontFamily: 'sans', fontWeight: 'normal', fontStyle: 'normal', fontSize: 3 },
          pxPerMm,
        );
        ctx.fillText('image unavailable', left + 2 * pxPerMm, top + 5 * pxPerMm);
      }
      break;
    }
    case 'text': {
      drawText(ctx, el, doc, pxPerMm, left, top, w, h, row);
      break;
    }
  }

  ctx.restore();
}

function drawText(
  ctx: CanvasRenderingContext2D,
  el: TextElement,
  doc: DesignDoc,
  pxPerMm: number,
  left: number,
  top: number,
  w: number,
  h: number,
  row?: Record<string, string | number> | null,
): void {
  const content = interpolate(el.text, row);
  ctx.font = canvasFont(el, pxPerMm);
  ctx.fillStyle = el.color;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  const measure = (text: string, fontSizeMm: number) => {
    ctx.font = canvasFont({ ...el, fontSize: fontSizeMm }, pxPerMm);
    const width = ctx.measureText(text).width / pxPerMm;
    ctx.font = canvasFont(el, pxPerMm);
    return width;
  };

  const lines = wrapLines({
    text: content,
    maxWidthMm: el.w,
    fontSizeMm: el.fontSize,
    lineHeight: el.lineHeight,
    measure,
    uppercase: el.uppercase,
  });

  const lineH = el.fontSize * el.lineHeight * pxPerMm;
  const totalH = lines.length * lineH;
  const ascent = el.fontSize * 0.8 * pxPerMm;

  let y =
    top +
    (el.valign === 'middle'
      ? (h - totalH) / 2
      : el.valign === 'bottom'
        ? h - totalH
        : 0) +
    ascent;

  for (const line of lines) {
    const widthMm = measure(line.text, el.fontSize);
    const widthPx = widthMm * pxPerMm;
    const x =
      left +
      (el.align === 'center' ? (w - widthPx) / 2 : el.align === 'right' ? w - widthPx : 0);
    ctx.fillText(line.text, x, y);
    y += lineH;
  }
}

/** Zone overlays — shown in the editor and in interactive proofs only. */
function drawGuides(ctx: CanvasRenderingContext2D, doc: DesignDoc, pxPerMm: number): void {
  const line = (zone: Zone, color: string, dash: number[]) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.setLineDash(dash);
    ctx.strokeRect(
      zone.x * pxPerMm,
      zone.y * pxPerMm,
      zone.w * pxPerMm,
      zone.h * pxPerMm,
    );
    ctx.restore();
  };

  const printable = doc.zones.find((z) => z.kind === 'printable');
  if (printable) line(printable, 'rgba(0, 190, 255, 0.9)', [6, 4]);

  for (const zone of doc.zones.filter((z) => z.kind === 'exclusion')) {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 60, 60, 0.14)';
    ctx.strokeStyle = 'rgba(255, 60, 60, 0.9)';
    ctx.lineWidth = 1;
    ctx.fillRect(zone.x * pxPerMm, zone.y * pxPerMm, zone.w * pxPerMm, zone.h * pxPerMm);
    ctx.strokeRect(zone.x * pxPerMm, zone.y * pxPerMm, zone.w * pxPerMm, zone.h * pxPerMm);
    ctx.restore();
  }

  line(doc.zones[0] ?? { x: 0, y: 0, w: doc.widthMm, h: doc.heightMm } as Zone, 'rgba(20,20,20,0.55)', []);
}

/**
 * Renders the document into a fresh canvas.
 * Returns the canvas so callers can size it, composite it or export a PNG.
 */
export async function renderDesignToCanvas(
  doc: DesignDoc,
  options: RenderOptions = {},
): Promise<HTMLCanvasElement> {
  const pxPerMm = options.pxPerMm ?? 96 / 25.4;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(doc.widthMm * pxPerMm));
  canvas.height = Math.max(1, Math.round(doc.heightMm * pxPerMm));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable in this browser.');

  await drawDesign(ctx, doc, pxPerMm, options);
  return canvas;
}

/** Core draw routine — also used directly by the interactive editor canvas. */
export async function drawDesign(
  ctx: CanvasRenderingContext2D,
  doc: DesignDoc,
  pxPerMm: number,
  options: RenderOptions = {},
): Promise<void> {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  if (options.background !== false) {
    ctx.fillStyle = doc.background || '#ffffff';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }
  for (const el of doc.elements) {
    await drawElement(ctx, el, doc, pxPerMm, options.row);
  }
  if (options.showGuides) drawGuides(ctx, doc, pxPerMm);
}

/** Renders a proof image as a PNG data URL (stored with the proof record). */
export async function renderProofPng(
  doc: DesignDoc,
  options: RenderOptions = {},
): Promise<string> {
  const canvas = await renderDesignToCanvas(doc, { ...options, showGuides: false });
  return canvas.toDataURL('image/png');
}
