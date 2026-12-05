/**
 * Production file generation: CSV merge files and the JSON job manifest.
 *
 * Both are produced server-side when a proof is approved (and re-generated on
 * demand), then stored as artifacts so the admin console can hand them to the
 * press without touching the application.
 */

import type { OrderItemRow, OrderRow } from '../db/types';
import { formatAmount } from '../pricing/engine';

/* ------------------------------- CSV ------------------------------------- */

/** RFC 4180 quoting, with Excel-friendly UTF-8 BOM. */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

export function buildMergeCsv(
  fields: { key: string; label: string }[],
  rows: Record<string, string | number>[],
): string {
  const header = fields.map((f) => csvCell(f.label)).join(',');
  const body = rows.map((row) => fields.map((f) => csvCell(row[f.key])).join(',')).join('\r\n');
  // BOM keeps Excel from mangling non-ASCII rider names.
  return `\uFEFF${header}${rows.length ? `\r\n${body}` : ''}\r\n`;
}

/* ---------------------------- Job manifest -------------------------------- */

export interface ManifestItem {
  line: number;
  product: string;
  division: string;
  sizeMm: { w: number; h: number };
  quantity: number;
  material: string;
  finish: string;
  unitPrice: string;
  lineTotal: string;
  proofVersion: number | null;
  proofStatus: string;
  mergeRows: number;
}

export interface JobManifest {
  orderNumber: string;
  generatedAt: string;
  currency: string;
  customer: { name: string; email: string; company?: string | null };
  status: string;
  shipping: Record<string, unknown> | null;
  note: string | null;
  totals: { subtotal: string; discount: string; shipping: string; tax: string; total: string };
  items: ManifestItem[];
  files: string[];
  production: {
    colourMode: 'CMYK';
    resolution: '300dpi';
    bleedMm: number;
    notes: string;
  };
};

export function buildManifest(input: {
  order: OrderRow;
  items: (OrderItemRow & { proofVersion?: number | null; proofStatus?: string })[];
  customer: { full_name: string; email: string; company: string | null };
  filenames: string[];
}): JobManifest {
  const { order, items, customer, filenames } = input;

  return {
    orderNumber: order.order_number,
    generatedAt: new Date().toISOString(),
    currency: order.currency,
    customer: {
      name: customer.full_name,
      email: customer.email,
      company: customer.company,
    },
    status: order.status,
    shipping: (order.shipping as unknown as Record<string, unknown>) ?? null,
    note: order.customer_note,
    totals: {
      subtotal: formatAmount(order.subtotal_cents),
      discount: formatAmount(order.discount_cents),
      shipping: formatAmount(order.shipping_cents),
      tax: formatAmount(order.tax_cents),
      total: formatAmount(order.total_cents),
    },
    items: items.map((item, index) => ({
      line: index + 1,
      product: item.product_name,
      division: item.division,
      sizeMm: { w: item.width_mm, h: item.height_mm },
      quantity: item.quantity,
      material: String(item.config.material ?? item.config.stock ?? '—'),
      finish: String(item.config.finish ?? item.config.ink ?? '—'),
      unitPrice: formatAmount(item.unit_price_cents),
      lineTotal: formatAmount(item.line_total_cents),
      proofVersion: item.proofVersion ?? null,
      proofStatus: item.proofStatus ?? 'n/a',
      mergeRows: item.merge_rows?.length ?? 0,
    })),
    files: filenames,
    production: {
      colourMode: 'CMYK',
      resolution: '300dpi',
      bleedMm: 3,
      notes:
        'Artwork supplied at final trim size. No bleed required for cut-to-size work; ' +
        'add 3 mm internally for edge-to-edge fills. Verify exclusion zones before plating.',
    },
  };
}

/** Downloads generated text content from the browser without a server round-trip. */
export function downloadText(filename: string, content: string, mime = 'text/plain'): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  downloadBlob(filename, blob);
}

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Base64 (as stored in `artifacts.content`) → Blob for browser downloads. */
export function base64ToBlob(base64: string, mime: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}
