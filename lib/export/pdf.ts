/**
 * Production PDF exporter.
 *
 * Builds a true VECTOR print file (not a rasterised screenshot): text stays
 * selectable, rectangles stay rectangles, and every coordinate is placed in
 * millimetres converted to PostScript points. The same module runs in the
 * browser (customer "download proof") and on the server (artifact stored with
 * the order for the admin console), so both files are byte-identical.
 */

import {
  PDFOperator,
  PDFOperatorNames,
  PDFDocument,
  PDFNumber,
  StandardFonts,
  degrees,
  rgb,
  type PDFDocument as PDFDocType,
  type PDFFont,
  type PDFPage,
} from 'pdf-lib';

import { pdfFontKey, wrapLines } from '../design/text';
import type { DesignDoc, DesignElement, TextElement } from '../design/types';
import { interpolate } from '../design/types';

export const MM_TO_PT = 72 / 25.4;

type RGB = { r: number; g: number; b: number };

/** WinAnsi-safe conversion: print RIPs only understand the Latin-1 repertoire. */
const CHAR_MAP: Record<string, string> = {
  '‘': "'",
  '’': "'",
  '“': '"',
  '”': '"',
  '–': '-',
  '—': '-',
  '•': '*',
  '…': '...',
  '→': '->',
  '←': '<-',
  '×': 'x',
  '÷': '/',
  '€': 'EUR',
  '£': 'GBP',
  '₹': 'INR',
  '™': 'TM',
  '©': '(c)',
  '®': '(R)',
  '°': ' deg',
  '±': '+/-',
  '·': '-',
};

export function sanitizeForPdf(text: string): string {
  let out = '';
  for (const ch of text) {
    if (ch === '\n' || ch === '\r' || ch === '\t') {
      out += ch === '\n' ? '\n' : ' ';
      continue;
    }
    const mapped = CHAR_MAP[ch];
    if (mapped !== undefined) {
      out += mapped;
      continue;
    }
    const code = ch.codePointAt(0) ?? 0;
    if (code >= 32 && code <= 126) out += ch;
    else if (code >= 160 && code <= 255) out += ch;
    // Anything outside WinAnsi (emoji, non-Latin scripts) is dropped rather
    // than crashing the export — flagged in the UI before download.
  }
  return out;
}

function parseColor(hex: string | undefined | null): RGB | null {
  if (!hex || hex === 'transparent') return null;
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
  const num = parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(num)) return null;
  return { r: ((num >> 16) & 255) / 255, g: ((num >> 8) & 255) / 255, b: (num & 255) / 255 };
}

function toPdfPoint(doc: DesignDoc, xMm: number, yMm: number) {
  return { x: xMm * MM_TO_PT, y: (doc.heightMm - yMm) * MM_TO_PT };
}

/** Cubic-bezier constant for circular corner approximation. */
const BEZIER = 0.5523;

/** Rounded rectangles are built from raw path operators (pdf-lib has no radius). */
function drawRoundedRect(
  page: PDFPage,
  opts: {
    x: number;
    y: number;
    w: number;
    h: number;
    r: number;
    fill: RGB | null;
    stroke: RGB | null;
    strokeWidth: number;
  },
): void {
  const { x, y, w, h, r, fill, stroke, strokeWidth } = opts;
  const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  const ops: PDFOperator[] = [];
  /** pdf-lib requires operator operands as PDFNumber, not raw JS numbers. */
  const N = (...values: number[]): PDFNumber[] => values.map((v) => PDFNumber.of(v));

  if (fill) ops.push(PDFOperator.of(PDFOperatorNames.NonStrokingColorRgb, N(fill.r, fill.g, fill.b)));
  if (stroke) {
    ops.push(PDFOperator.of(PDFOperatorNames.StrokingColorRgb, N(stroke.r, stroke.g, stroke.b)));
    ops.push(PDFOperator.of(PDFOperatorNames.SetLineWidth, N(strokeWidth)));
  }

  const k = BEZIER * rr;
  ops.push(PDFOperator.of(PDFOperatorNames.MoveTo, N(x + rr, y)));
  ops.push(PDFOperator.of(PDFOperatorNames.LineTo, N(x + w - rr, y)));
  ops.push(
    PDFOperator.of(PDFOperatorNames.AppendBezierCurve, N(x + w - rr + k, y, x + w, y + rr - k, x + w, y + rr)),
  );
  ops.push(PDFOperator.of(PDFOperatorNames.LineTo, N(x + w, y + h - rr)));
  ops.push(
    PDFOperator.of(PDFOperatorNames.AppendBezierCurve, N(
      x + w,
      y + h - rr + k,
      x + w - rr + k,
      y + h,
      x + w - rr,
      y + h,
    )),
  );
  ops.push(PDFOperator.of(PDFOperatorNames.LineTo, N(x + rr, y + h)));
  ops.push(
    PDFOperator.of(PDFOperatorNames.AppendBezierCurve, N(x + rr - k, y + h, x, y + h - rr + k, x, y + h - rr)),
  );
  ops.push(PDFOperator.of(PDFOperatorNames.LineTo, N(x, y + rr)));
  ops.push(PDFOperator.of(PDFOperatorNames.AppendBezierCurve, N(x, y + rr - k, x + rr - k, y, x + rr, y)));
  ops.push(PDFOperator.of(PDFOperatorNames.ClosePath, []));

  if (fill && stroke) ops.push(PDFOperator.of(PDFOperatorNames.FillNonZeroAndStroke, []));
  else if (fill) ops.push(PDFOperator.of(PDFOperatorNames.FillNonZero, []));
  else if (stroke) ops.push(PDFOperator.of(PDFOperatorNames.StrokePath, []));
  else ops.push(PDFOperator.of(PDFOperatorNames.EndPath, []));

  page.pushOperators(...ops);
}

function decodeDataUrl(dataUrl: string): { bytes: Uint8Array; kind: 'png' | 'jpeg' } | null {
  const match = /^data:image\/(png|jpe?g);base64,(.*)$/i.exec(dataUrl);
  if (!match) return null;
  const kind = /png/i.test(match[1]) ? 'png' : 'jpeg';
  const base64 = match[2];
  if (typeof Buffer !== 'undefined') {
    return { bytes: new Uint8Array(Buffer.from(base64, 'base64')), kind };
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return { bytes, kind };
}

export interface BuildPdfOptions {
  /** Overlay trim/printable/exclusion guides — for proof copies only. */
  includeGuides?: boolean;
  /** Variable-data row for {{token}} resolution. */
  row?: Record<string, string | number> | null;
  title?: string;
}

export async function buildPrintPdf(doc: DesignDoc, options: BuildPdfOptions = {}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setProducer('Digital Heroes Web-to-Print');
  pdf.setCreator('Digital Heroes Designer');
  if (options.title) pdf.setTitle(options.title);

  const page = pdf.addPage([doc.widthMm * MM_TO_PT, doc.heightMm * MM_TO_PT]);

  // Background plate (skip when pure white — saves ink-planning confusion).
  const bg = parseColor(doc.background || '#ffffff');
  if (bg && !(bg.r === 1 && bg.g === 1 && bg.b === 1)) {
    page.drawRectangle({ x: 0, y: 0, width: page.getWidth(), height: page.getHeight(), color: rgb(bg.r, bg.g, bg.b) });
  }

  const fonts = new Map<string, PDFFont>();
  const getFont = async (key: string): Promise<PDFFont> => {
    const cached = fonts.get(key);
    if (cached) return cached;
    const mapping: Record<string, StandardFonts> = {
      HelveticaRegular: StandardFonts.Helvetica,
      HelveticaBold: StandardFonts.HelveticaBold,
      HelveticaOblique: StandardFonts.HelveticaOblique,
      HelveticaBoldOblique: StandardFonts.HelveticaBoldOblique,
      TimesRegular: StandardFonts.TimesRoman,
      TimesBold: StandardFonts.TimesRomanBold,
      TimesItalic: StandardFonts.TimesRomanItalic,
      TimesBoldItalic: StandardFonts.TimesRomanBoldItalic,
      CourierRegular: StandardFonts.Courier,
      CourierBold: StandardFonts.CourierBold,
      CourierOblique: StandardFonts.CourierOblique,
      CourierBoldOblique: StandardFonts.CourierBoldOblique,
    };
    const font = await pdf.embedFont(mapping[key] ?? StandardFonts.Helvetica);
    fonts.set(key, font);
    return font;
  };

  for (const el of doc.elements) {
    await drawElementToPdf(page, pdf, doc, el, options, getFont);
  }

  if (options.includeGuides) drawGuideLayer(page, doc);

  return pdf.save();
}

async function drawElementToPdf(
  page: PDFPage,
  pdf: PDFDocType,
  doc: DesignDoc,
  el: DesignElement,
  options: BuildPdfOptions,
  getFont: (key: string) => Promise<PDFFont>,
): Promise<void> {
  const opacity = el.opacity ?? 1;
  const center = toPdfPoint(doc, el.x + el.w / 2, el.y + el.h / 2);

  await withRotationAsync(page, el.rotation ?? 0, center, async () => {
    switch (el.kind) {
      case 'rect': {
        const fill = parseColor(el.fill);
        const stroke = parseColor(el.stroke);
        const origin = toPdfPoint(doc, el.x, el.y + el.h); // bottom-left in PDF space
        const w = el.w * MM_TO_PT;
        const h = el.h * MM_TO_PT;
        if (el.radius > 0) {
          drawRoundedRect(page, {
            x: origin.x,
            y: origin.y,
            w,
            h,
            r: el.radius * MM_TO_PT,
            fill,
            stroke: el.strokeWidth > 0 ? stroke : null,
            strokeWidth: Math.max(0.1, el.strokeWidth * MM_TO_PT),
          });
        } else {
          page.drawRectangle({
            x: origin.x,
            y: origin.y,
            width: w,
            height: h,
            color: fill ? rgb(fill.r, fill.g, fill.b) : undefined,
            borderColor: el.strokeWidth > 0 && stroke ? rgb(stroke.r, stroke.g, stroke.b) : undefined,
            borderWidth: el.strokeWidth > 0 ? el.strokeWidth * MM_TO_PT : undefined,
            opacity,
          });
        }
        break;
      }
      case 'ellipse': {
        const fill = parseColor(el.fill);
        const stroke = parseColor(el.stroke);
        page.drawEllipse({
          x: center.x,
          y: center.y,
          xScale: (el.w / 2) * MM_TO_PT,
          yScale: (el.h / 2) * MM_TO_PT,
          color: fill ? rgb(fill.r, fill.g, fill.b) : undefined,
          borderColor: el.strokeWidth > 0 && stroke ? rgb(stroke.r, stroke.g, stroke.b) : undefined,
          borderWidth: el.strokeWidth > 0 ? el.strokeWidth * MM_TO_PT : undefined,
          opacity,
        });
        break;
      }
      case 'image': {
        const decoded = decodeDataUrl(el.src);
        if (!decoded) break;
        const embedded =
          decoded.kind === 'png'
            ? await pdf.embedPng(decoded.bytes)
            : await pdf.embedJpg(decoded.bytes);
        const natural = { w: embedded.width, h: embedded.height };
        const scale =
          el.fit === 'cover'
            ? Math.max((el.w * MM_TO_PT) / natural.w, (el.h * MM_TO_PT) / natural.h)
            : Math.min((el.w * MM_TO_PT) / natural.w, (el.h * MM_TO_PT) / natural.h);
        const dw = natural.w * scale;
        const dh = natural.h * scale;
        const topLeft = toPdfPoint(doc, el.x, el.y + el.h);
        page.drawImage(embedded, {
          x: topLeft.x + ((el.w * MM_TO_PT - dw) / 2),
          y: topLeft.y + ((el.h * MM_TO_PT - dh) / 2),
          width: dw,
          height: dh,
          opacity,
        });
        break;
      }
      case 'text':
        await drawTextToPdf(page, doc, el, options, getFont);
        break;
    }
  });
}

/** pdf-lib's async draw helpers must run sequentially inside our transform. */
async function withRotationAsync(
  page: PDFPage,
  rotationDeg: number,
  center: { x: number; y: number },
  draw: () => Promise<void> | void,
): Promise<void> {
  const start = () => {
    if (!rotationDeg) return;
    const th = (-rotationDeg * Math.PI) / 180;
    const c = Math.cos(th);
    const s = Math.sin(th);
    const a = c;
    const b = s;
    const cc = -s;
    const d = c;
    const e = center.x - (a * center.x + cc * center.y);
    const f = center.y - (b * center.x + d * center.y);
    page.pushOperators(
      PDFOperator.of(PDFOperatorNames.PushGraphicsState, []),
      PDFOperator.of(PDFOperatorNames.ConcatTransformationMatrix, [
        PDFNumber.of(a),
        PDFNumber.of(b),
        PDFNumber.of(cc),
        PDFNumber.of(d),
        PDFNumber.of(e),
        PDFNumber.of(f),
      ]),
    );
  };
  const end = () => {
    if (rotationDeg) page.pushOperators(PDFOperator.of(PDFOperatorNames.PopGraphicsState, []));
  };
  start();
  try {
    await draw();
  } finally {
    end();
  }
}

async function drawTextToPdf(
  page: PDFPage,
  doc: DesignDoc,
  el: TextElement,
  options: BuildPdfOptions,
  getFont: (key: string) => Promise<PDFFont>,
): Promise<void> {
  const font = await getFont(pdfFontKey(el));
  const raw = sanitizeForPdf(interpolate(el.text, options.row));
  if (!raw.trim()) return;

  const sizePt = el.fontSize * MM_TO_PT;
  const measure = (text: string, fontSizeMm: number) =>
    font.widthOfTextAtSize(sanitizeForPdf(text), fontSizeMm * MM_TO_PT) / MM_TO_PT;

  const lines = wrapLines({
    text: raw,
    maxWidthMm: el.w,
    fontSizeMm: el.fontSize,
    lineHeight: el.lineHeight,
    measure,
    uppercase: el.uppercase,
  });

  const lineH = el.fontSize * el.lineHeight;
  const totalH = lines.length * lineH;
  const ascent = el.fontSize * 0.8;
  const boxTop = el.y;
  const topOffset =
    el.valign === 'middle' ? (el.h - totalH) / 2 : el.valign === 'bottom' ? el.h - totalH : 0;

  const color = parseColor(el.color) ?? { r: 0, g: 0, b: 0 };

  lines.forEach((line, index) => {
    const text = line.text;
    const widthMm = measure(text, el.fontSize);
    const xMm =
      el.x +
      (el.align === 'center' ? (el.w - widthMm) / 2 : el.align === 'right' ? el.w - widthMm : 0);
    const baselineMm = boxTop + topOffset + ascent + index * lineH;
    const point = toPdfPoint(doc, xMm, baselineMm);
    page.drawText(text, {
      x: point.x,
      y: point.y,
      size: sizePt,
      font,
      color: rgb(color.r, color.g, color.b),
      opacity: el.opacity ?? 1,
      rotate: degrees(0), // rotation is applied by the surrounding CTM
    });
  });
}

function drawGuideLayer(page: PDFPage, doc: DesignDoc): void {
  const printable = doc.zones.find((z) => z.kind === 'printable');
  if (printable) {
    page.drawRectangle({
      x: printable.x * MM_TO_PT,
      y: (doc.heightMm - printable.y - printable.h) * MM_TO_PT,
      width: printable.w * MM_TO_PT,
      height: printable.h * MM_TO_PT,
      borderColor: rgb(0, 0.7, 1),
      borderWidth: 0.5,
      borderDashArray: [4, 3],
    });
  }
  for (const zone of doc.zones.filter((z) => z.kind === 'exclusion')) {
    page.drawRectangle({
      x: zone.x * MM_TO_PT,
      y: (doc.heightMm - zone.y - zone.h) * MM_TO_PT,
      width: zone.w * MM_TO_PT,
      height: zone.h * MM_TO_PT,
      color: rgb(1, 0.9, 0.9),
      borderColor: rgb(1, 0, 0),
      borderWidth: 0.5,
      opacity: 0.5,
    });
  }
}

/** Convenience: base64 for storage in the artifacts table. */
export async function buildPrintPdfBase64(doc: DesignDoc, options: BuildPdfOptions = {}): Promise<string> {
  const bytes = await buildPrintPdf(doc, options);
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
