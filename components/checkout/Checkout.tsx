'use client';

import { Suspense, useEffect, useMemo, useState, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { getProduct } from '@/lib/catalog/products';
import type { DivisionId, ProductDef } from '@/lib/catalog/types';
import { resolveProduct } from '@/lib/catalog/resolve';
import { quoteOrderTotals, quoteProduct, formatCents, SHIPPING_RATES_CENTS, TAX_LABEL } from '@/lib/pricing/engine';
import type { DesignDoc } from '@/lib/design/types';
import type { DesignRow } from '@/lib/db/types';
import { Button } from '@/components/ui/primitives';

/**
 * Checkout — Razorpay sandbox integration.
 *
 * Flow:
 * 1. Load design + recompute quote from live catalogue
 * 2. User fills delivery details
 * 3. On "Pay", create Razorpay order on server → get order_id
 * 4. Open Razorpay checkout modal with order_id
 * 5. On success, send payment details to /verify → creates order
 * 6. Redirect to order detail
 */

export function Checkout() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const designId = searchParams.get('design') ?? '';

  const [design, setDesign] = useState<DesignRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [shippingName, setShippingName] = useState('');
  const [shippingLine1, setShippingLine1] = useState('');
  const [shippingLine2, setShippingLine2] = useState('');
  const [shippingCity, setShippingCity] = useState('');
  const [shippingPostcode, setShippingPostcode] = useState('');
  const [shippingCountry, setShippingCountry] = useState('IN'); // Default to India for INR
  const [customerNote, setCustomerNote] = useState('');

  const [mergeRows, setMergeRows] = useState<Record<string, string>[]>([]);
  const [placing, setPlacing] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [rzpOrderId, setRzpOrderId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!designId) {
      setError('No design selected — open the studio and design something first.');
      setLoading(false);
      return;
    }
    void (async () => {
      const res = await fetch(`/api/designs/${designId}`);
      const data = (await res.json().catch(() => ({}))) as { design?: DesignRow; error?: string };
      if (cancelled) return;
      if (!res.ok || !data.design) {
        setError(data.error ?? 'Could not load that artwork.');
        setLoading(false);
        return;
      }
      setDesign(data.design);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [designId]);

  const doc: DesignDoc | null = design ? (design.doc as DesignDoc) : null;
  const productSlug = doc?.meta?.productSlug ?? '';
  const staticProduct = useMemo(() => getProduct(productSlug), [productSlug]);
  const [dynamicProduct, setDynamicProduct] = useState<ProductDef | null>(null);

  useEffect(() => {
    if (!productSlug || staticProduct) {
      setDynamicProduct(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      const res = await fetch(`/api/products/${encodeURIComponent(productSlug)}`);
      if (!res.ok || cancelled) return;
      const data = (await res.json().catch(() => ({}))) as {
        product?: {
          id: string;
          slug: string;
          division: string;
          name: string;
          tagline?: string;
          description?: string;
          highlights?: string[];
          sizing?: Partial<ProductDef['sizing']>;
          params?: ProductDef['params'];
          pricing?: Partial<ProductDef['pricing']>;
          definition?: Partial<ProductDef>;
        };
      };
      if (cancelled || !data.product) return;
      const p = data.product;
      const def = p.definition ?? {};
      setDynamicProduct({
        ...def,
        id: p.id,
        slug: p.slug,
        division: p.division as DivisionId,
        name: p.name,
        tagline: p.tagline ?? '',
        description: p.description ?? '',
        highlights: Array.isArray(p.highlights) ? p.highlights : [],
        designable: def.designable ?? false,
        leadTimeDays: def.leadTimeDays ?? 3,
        sizing: {
          mode: p.sizing?.mode ?? 'fixed',
          defaultW: p.sizing?.defaultW ?? 100,
          defaultH: p.sizing?.defaultH ?? 100,
          ...p.sizing,
        },
        params: Array.isArray(p.params) ? p.params : [],
        pricing: {
          setupCents: p.pricing?.setupCents ?? 0,
          baseUnitCents: p.pricing?.baseUnitCents ?? 100,
          volumeTiers:
            Array.isArray(p.pricing?.volumeTiers) && p.pricing.volumeTiers.length > 0
              ? p.pricing.volumeTiers
              : [{ minQty: 1, discountPct: 0, label: '1+' }],
          shippingClass: p.pricing?.shippingClass ?? 'courier',
          ...p.pricing,
        },
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [productSlug, staticProduct]);

  const product = staticProduct ?? dynamicProduct ?? undefined;
  const mergeFields = product?.mergeFields ?? [];

  const resolved = useMemo(() => {
    if (!doc || !product) return null;
    return resolveProduct(product, {
      ...((doc.meta?.config ?? {}) as Record<string, string | number | boolean>),
      preset: doc.meta?.preset,
      width: doc.widthMm,
      height: doc.heightMm,
    });
  }, [doc, product]);

  const quote = useMemo(() => {
    if (!resolved || !product) return null;
    const qty = Number(resolved.config.quantity ?? 1);
    return quoteProduct(product, resolved.config, resolved.size, qty);
  }, [resolved, product]);

  const totals = useMemo(
    () =>
      quote
        ? quoteOrderTotals([
            { lineCents: quote.lineCents, listLineCents: quote.listLineCents, shippingClass: quote.shippingClass },
          ])
        : null,
    [quote],
  );

  useEffect(() => {
    if (!design || !product) return;
    const firstRow: Record<string, string> = {};
    for (const f of product.mergeFields ?? []) firstRow[f.key] = f.example;
    setMergeRows([firstRow]);
  }, [design, product]);

  // Load Razorpay script
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (document.getElementById('razorpay-script')) return;

    const script = document.createElement('script');
    script.id = 'razorpay-script';
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    document.body.appendChild(script);
  }, []);

  const designDoc = design?.doc as DesignDoc | null;
  const quantity = Number(resolved?.config.quantity ?? 1);
  const validShipping =
    shippingName.trim().length >= 2 &&
    shippingLine1.trim().length >= 2 &&
    shippingCity.trim().length >= 2 &&
    shippingPostcode.trim().length >= 2;

  async function createRazorpayOrder(): Promise<string | null> {
    if (!totals) return null;

    const res = await fetch('/api/payments/razorpay/order', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        amount: totals.totalCents,
        currency: 'INR',
        receipt: `design_${designId.slice(0, 8)}`,
        notes: { design_id: designId },
      }),
    });

    const data = (await res.json().catch(() => ({}))) as { order?: { id: string }; error?: string };
    if (!res.ok || !data.order) {
      setPayError(data.error ?? 'Could not create payment order.');
      return null;
    }
    setRzpOrderId(data.order.id);
    return data.order.id;
  }

  async function handlePaymentSuccess(response: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }) {
    setPlacing(true);
    setPayError(null);

    try {
      const res = await fetch('/api/payments/razorpay/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          razorpay_order_id: response.razorpay_order_id,
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_signature: response.razorpay_signature,
          designId,
          shipping: {
            name: shippingName,
            line1: shippingLine1,
            line2: shippingLine2 || undefined,
            city: shippingCity,
            postcode: shippingPostcode,
            country: shippingCountry,
          },
          customerNote: customerNote || undefined,
          mergeRows,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as { orderId?: string; error?: string };
      if (!res.ok || !data.orderId) {
        setPayError(data.error ?? 'Payment verified but order creation failed.');
        setPlacing(false);
        return;
      }
      router.push(`/account/orders/${data.orderId}`);
    } catch {
      setPayError('Network error — please try again.');
      setPlacing(false);
    }
  }

  async function handlePaymentError(err: { code: number; description: string }) {
    setPayError(err.description ?? 'Payment failed. Please try again.');
    setPlacing(false);
  }

  function openRazorpayCheckout(rzpOrderId: string) {
    if (typeof window === 'undefined' || !window.Razorpay) {
      setPayError('Razorpay SDK not loaded. Please refresh and try again.');
      return;
    }

    const options = {
      key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ?? '',
      amount: totals?.totalCents ?? 0,
      currency: 'INR',
      name: 'Digital Heroes Press',
      description: product?.name ?? 'Custom order',
      order_id: rzpOrderId,
      prefill: {
        name: shippingName || undefined,
        email: undefined, // would come from session in real app
      },
      theme: {
        color: '#ff5c1a', // signal orange
      },
      modal: {
        ondismiss: () => {
          setPlacing(false);
        },
        escape: true,
      },
      handler: (response: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }) => {
        handlePaymentSuccess(response);
      },
    };

    const rzp = new window.Razorpay(options);
    rzp.on('payment.error', handlePaymentError);
    rzp.open();
  }

  async function startPayment() {
    if (!validShipping) {
      setPayError('Add a delivery address to continue.');
      return;
    }
    setPlacing(true);
    setPayError(null);

    const rzpOrderId = await createRazorpayOrder();
    if (!rzpOrderId) {
      setPlacing(false);
      return;
    }
    openRazorpayCheckout(rzpOrderId);
  }

  if (loading) {
    return <div className="mx-auto max-w-5xl px-4 py-24 font-mono text-xs text-paper/50">Loading order…</div>;
  }

  if (error || !design || !doc || !resolved || !quote || !totals) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-24">
        <h1 className="display text-2xl text-paper">Checkout</h1>
        <p className="mt-3 text-sm text-danger" role="alert">
          {error ?? 'This artwork could not be loaded.'}
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <h1 className="display text-3xl text-paper">Checkout</h1>
      <p className="mt-2 mono-label text-paper/45">Transaction · no subscription · pay per job</p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="space-y-8">
          <section className="panel p-5">
            <h2 className="mono-label text-paper/55">Delivery</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Field label="Delivery name">
                <input className="field" value={shippingName} onChange={(e) => setShippingName(e.target.value)} autoComplete="name" />
              </Field>
              <Field label="Street address">
                <input className="field" value={shippingLine1} onChange={(e) => setShippingLine1(e.target.value)} autoComplete="street-address" />
              </Field>
              <Field label="Line 2 (optional)">
                <input className="field" value={shippingLine2} onChange={(e) => setShippingLine2(e.target.value)} autoComplete="address-line2" />
              </Field>
              <Field label="Town / city">
                <input className="field" value={shippingCity} onChange={(e) => setShippingCity(e.target.value)} autoComplete="address-level2" />
              </Field>
              <Field label="Postcode">
                <input className="field" value={shippingPostcode} onChange={(e) => setShippingPostcode(e.target.value)} autoComplete="postal-code" />
              </Field>
              <Field label="Country">
                <select className="field" value={shippingCountry} onChange={(e) => setShippingCountry(e.target.value)}>
                  <option value="IN">India</option>
                  <option value="GB">United Kingdom</option>
                  <option value="IE">Ireland</option>
                  <option value="EU">Europe</option>
                  <option value="US">United States</option>
                  <option value="CA">Canada</option>
                </select>
              </Field>
            </div>
            <Field label="Order note (optional)">
              <textarea className="field mt-3 min-h-20" value={customerNote} onChange={(e) => setCustomerNote(e.target.value)} />
            </Field>
          </section>

          {mergeFields.length ? (
            <section className="panel p-5">
              <h2 className="mono-label text-paper/55">Variable data — CSV merge</h2>
              <p className="mt-2 text-xs text-paper/45">Rows are written into the merge CSV the press loads at production time.</p>
              <MergeRowsEditor fields={mergeFields} rows={mergeRows} onChange={setMergeRows} />
            </section>
          ) : null}
        </div>

        <aside className="lg:sticky lg:top-28 lg:h-fit">
          <div className="panel reg-mark">
            <div className="border-b border-line px-4 py-3">
              <span className="mono-label text-paper/55">Order summary</span>
            </div>
            <div className="space-y-4 p-4">
              <div>
                <div className="display text-lg text-paper">{product?.name}</div>
                <div className="mt-1 font-mono text-xs text-paper/45">
                  {designDoc?.widthMm} × {designDoc?.heightMm} mm · qty {quantity}
                </div>
              </div>

              <div className="space-y-1.5 border-t border-line pt-4 font-mono text-xs text-paper/60">
                {quote.lines.map((line) => (
                  <div key={line.id} className="flex justify-between gap-3">
                    <span>
                      {line.label}
                      {line.detail ? <span className="block text-paper/35">{line.detail}</span> : null}
                    </span>
                    <span className="tabular-nums">{formatCents(line.amountCents)}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5 border-t border-line pt-4 font-mono text-sm text-paper">
                <Row label="Subtotal" value={formatCents(totals.subtotalCents)} />
                {totals.discountCents > 0 ? <Row label="Volume discount" value={`−${formatCents(totals.discountCents)}`} accent /> : null}
                <Row label="Shipping" value={totals.freeShipping ? 'Free' : formatCents(totals.shippingCents)} />
                <Row label={TAX_LABEL} value={formatCents(totals.taxCents)} />
                <div className="flex justify-between border-t border-line pt-2 font-mono">
                  <span className="mono-label text-paper/55">Total</span>
                  <span className="font-mono text-base text-signal tabular-nums">{formatCents(totals.totalCents)}</span>
                </div>
              </div>

              <div className="space-y-2 border-t border-line pt-4">
                <Button className="w-full" disabled={placing || !validShipping} onClick={() => void startPayment()}>
                  {placing ? 'Opening Razorpay…' : `Pay ${formatCents(totals.totalCents)}`}
                </Button>
                {!validShipping ? <p className="text-xs text-warn">Add a delivery address to continue.</p> : null}
                {payError ? <p className="text-xs text-danger" role="alert">{payError}</p> : null}
                <p className="text-xs text-paper/40 text-center">
                  Sandbox mode — use test card 4100 2800 0000 1007 · any future date · any CVC
                </p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Row({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex justify-between font-mono text-sm text-paper/70">
      <span>{label}</span>
      <span className={accent ? 'text-ok' : 'tabular-nums'}>{value}</span>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mono-label block text-paper/55">{label}</span>
      {children}
    </label>
  );
}

function MergeRowsEditor({ fields, rows, onChange }: { fields: { key: string; label: string; example: string }[]; rows: Record<string, string>[]; onChange: (rows: Record<string, string>[]) => void }) {
  const updateRow = (index: number, key: string, value: string) => {
    onChange(rows.map((r, i) => (i === index ? { ...r, [key]: value } : r)));
  };
  const addRow = () => onChange([...rows, Object.fromEntries(fields.map((f) => [f.key, f.example]))]);
  const removeRow = (index: number) => onChange(rows.filter((_, i) => i !== index));

  return (
    <div className="mt-4 space-y-2">
      {rows.map((row, index) => (
        <div key={index} className="flex items-center gap-2">
          <span className="mono-label text-paper/40">Row {index + 1}</span>
          {fields.map((f) => (
            <input
              key={f.key}
              className="field font-mono text-xs"
              value={row[f.key] ?? ''}
              placeholder={f.example}
              onChange={(e) => updateRow(index, f.key, e.target.value)}
            />
          ))}
          <button type="button" onClick={() => removeRow(index)} className="mono-label px-2 text-paper/40 hover:text-danger" aria-label="Remove row">
            ✕
          </button>
        </div>
      ))}
      <Button variant="secondary" className="!px-3 !py-1.5" onClick={addRow}>
        Add row
      </Button>
    </div>
  );
}

export function CheckoutSuspense() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl px-4 py-24 font-mono text-xs text-paper/50">Loading checkout…</div>}>
      <Checkout />
    </Suspense>
  );
}