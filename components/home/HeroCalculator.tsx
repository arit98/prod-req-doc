'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { ClientProduct, Config } from '@/lib/catalog/types';
import { resolveProduct } from '@/lib/catalog/resolve';
import { formatCents, quoteProduct } from '@/lib/pricing/engine';

function initialValues(product: ClientProduct): { w: number; h: number; quantity: number } {
  const resolved = resolveProduct(product, {
    quantity: 150,
  });
  return {
    w: resolved.size.w,
    h: resolved.size.h,
    quantity: Number(resolved.config.quantity ?? 150),
  };
}

export function HeroCalculator({
  products,
  defaultSlug = 'coroplast-race-numbers',
}: {
  products: ClientProduct[];
  defaultSlug?: string;
}) {
  const initialProduct = useMemo(
    () => products.find((p) => p.slug === defaultSlug) ?? products[0],
    [products, defaultSlug],
  );

  const [slug, setSlug] = useState(initialProduct.slug);
  const [dims, setDims] = useState(() => initialValues(initialProduct));

  const product = useMemo(
    () => products.find((p) => p.slug === slug) ?? initialProduct,
    [products, slug, initialProduct],
  );

  const handleProductChange = (nextSlug: string) => {
    setSlug(nextSlug);
    const nextProduct = products.find((p) => p.slug === nextSlug) ?? initialProduct;
    setDims(initialValues(nextProduct));
  };

  const rawConfig: Config = useMemo(
    () => ({
      preset: 'custom',
      width: dims.w,
      height: dims.h,
      quantity: dims.quantity,
    }),
    [dims],
  );

  const resolved = useMemo(() => resolveProduct(product, rawConfig), [product, rawConfig]);
  const quantity = Number(resolved.config.quantity ?? 1);
  const quote = useMemo(
    () => quoteProduct(product, resolved.config, resolved.size, quantity),
    [product, resolved, quantity],
  );

  const isFixedSize = product.sizing.mode === 'fixed';

  return (
    <aside className="panel reg-mark h-fit lg:sticky lg:top-28">
      <div className="border-b border-line px-5 py-4">
        <div className="mono-label text-paper/45">Instant calculator · live engine</div>
        <select
          aria-label="Product"
          value={product.slug}
          onChange={(e) => handleProductChange(e.target.value)}
          className="field mt-2 font-mono text-sm"
        >
          {products.map((p) => (
            <option key={p.slug} value={p.slug}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-3 gap-3 border-b border-line px-5 py-4">
        <label className="block">
          <span className="mono-label block text-[11px] text-paper/55">Width (mm)</span>
          <input
            type="number"
            min={1}
            disabled={isFixedSize}
            value={dims.w}
            onChange={(e) => setDims((prev) => ({ ...prev, w: Math.max(1, Number(e.target.value) || 1) }))}
            className="field mt-1 font-mono text-sm"
          />
        </label>
        <label className="block">
          <span className="mono-label block text-[11px] text-paper/55">Height (mm)</span>
          <input
            type="number"
            min={1}
            disabled={isFixedSize}
            value={dims.h}
            onChange={(e) => setDims((prev) => ({ ...prev, h: Math.max(1, Number(e.target.value) || 1) }))}
            className="field mt-1 font-mono text-sm"
          />
        </label>
        <label className="block">
          <span className="mono-label block text-[11px] text-paper/55">Quantity</span>
          <input
            type="number"
            min={1}
            value={dims.quantity}
            onChange={(e) =>
              setDims((prev) => ({ ...prev, quantity: Math.max(1, Number(e.target.value) || 1) }))
            }
            className="field mt-1 font-mono text-sm"
          />
        </label>
      </div>

      <div className="divide-y divide-line-soft">
        <CalcRow k="Resolved size" v={`${resolved.size.w} × ${resolved.size.h} mm`} />
        <CalcRow k="Quantity" v={String(quote.quantity)} />
        <CalcRow k="List unit" v={formatCents(quote.listUnitCents)} />
        <CalcRow k="Volume tier" v={quote.discountLabel ?? '—'} />
        <CalcRow k="Discount" v={`−${quote.discountPct}%`} />
        <CalcRow k="Set-up" v={formatCents(quote.setupCents)} />
        <CalcRow k="Line total" v={formatCents(quote.lineCents)} />
      </div>

      <div className="flex items-center justify-between gap-4 bg-signal px-5 py-4 text-ink">
        <span className="mono-label">Unit after discount</span>
        <span className="display text-2xl">{formatCents(quote.unitCents)}</span>
      </div>

      <div className="px-5 py-4">
        <p className="text-xs leading-relaxed text-paper/50">
          Updates live from the same resolver and pricing engine the order path uses.
        </p>
        <Link
          href={`/products/${product.division}/${product.slug}`}
          className="mono-label mt-3 inline-block text-signal hover:text-signal-2"
        >
          Configure this →
        </Link>
      </div>
    </aside>
  );
}

function CalcRow({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-5 py-2.5 text-sm">
      <span className="mono-label text-paper/45">{k}</span>
      <span className="font-mono text-paper/85">{v}</span>
    </div>
  );
}
