'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { ClientProduct, Config, ParamDef, ResolvedProduct } from '@/lib/catalog/types';
import { resolveProduct } from '@/lib/catalog/resolve';
import { quoteOrderTotals, quoteProduct, type PriceQuote } from '@/lib/pricing/engine';
import { createDefaultDoc } from '@/lib/design/defaults';
import type { DesignDoc } from '@/lib/design/types';
import { ParamField } from '@/components/ui/ParamField';
import { QuoteSummary } from '@/components/ui/QuoteSummary';
import { Button, ButtonLink } from '@/components/ui/primitives';
import { PreviewCanvas } from './PreviewCanvas';
import { divisionClasses, leadTimeLabel } from '@/lib/ui/catalog';

/**
 * Product configurator.
 *
 * Every keystroke re-resolves the configuration and re-quotes locally (the
 * engine is pure), then a debounced call to `/api/quote` confirms the server
 * agrees. That parity badge is the visible guarantee that the number on
 * screen is the number the order will be written with.
 */
export function Configurator({ product }: { product: ClientProduct }) {
  const router = useRouter();
  const division = divisionClasses(product.division);

  const [raw, setRaw] = useState<Config>(() => initialConfig(product));
  const [serverQuote, setServerQuote] = useState<PriceQuote | null>(null);
  const [checking, setChecking] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showGuides, setShowGuides] = useState(true);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const resolved: ResolvedProduct = useMemo(
    () => resolveProduct(product, raw),
    [product, raw],
  );

  const quantity = Number(resolved.config.quantity ?? 1);

  const quote = useMemo(
    () => quoteProduct(product, resolved.config, resolved.size, quantity),
    [product, resolved, quantity],
  );

  const totals = useMemo(
    () =>
      quoteOrderTotals([
        {
          lineCents: quote.lineCents,
          listLineCents: quote.listLineCents,
          shippingClass: product.pricing.shippingClass,
        },
      ]),
    [quote, product],
  );

  /** Starter artwork, rebuilt whenever the size or a zone-affecting option moves. */
  const doc: DesignDoc = useMemo(
    () => createDefaultDoc(product, resolved.size, resolved.config),
    [product, resolved.size, resolved.config],
  );

  /* --------------------------- server parity check ---------------------- */
  const payload = useMemo(
    () => JSON.stringify({ productSlug: product.slug, config: raw, quantity }),
    [product.slug, raw, quantity],
  );

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setChecking(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch('/api/quote', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: payload,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { quote: PriceQuote };
        setServerQuote(data.quote);
      } catch {
        /* offline or slow — the local quote stays on screen regardless */
      } finally {
        setChecking(false);
      }
    }, 260);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [payload]);

  const setParam = useCallback((id: string, value: string | number | boolean) => {
    setRaw((prev) => ({ ...prev, [id]: value }));
  }, []);

  /* ----------------------------- sizing controls ------------------------ */
  const sizing = product.sizing;
  const activePreset = typeof raw.preset === 'string' ? raw.preset : sizing.defaultPreset;
  const isCustom = sizing.mode === 'custom' || activePreset === 'custom';

  const choosePreset = (id: string) => {
    const preset = sizing.presets?.find((p) => p.id === id);
    if (!preset) return;
    setRaw((prev) => ({ ...prev, preset: id, width: preset.w, height: preset.h }));
  };

  const chooseCustom = () => {
    setRaw((prev) => ({
      ...prev,
      preset: 'custom',
      width: prev.width ?? sizing.defaultW ?? sizing.presets?.[0]?.w ?? 100,
      height: prev.height ?? sizing.defaultH ?? sizing.presets?.[0]?.h ?? 100,
    }));
  };

  /* ------------------------------ hand-off ------------------------------ */
  async function openStudio() {
    setError(null);
    setStarting(true);
    try {
      const name = `${product.name} · ${resolved.size.w}×${resolved.size.h}mm`;
      const res = await fetch('/api/designs', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, productSlug: product.slug, doc }),
      });

      if (res.status === 401) {
        router.push(`/login?next=${encodeURIComponent(`/products/${product.division}/${product.slug}`)}`);
        return;
      }
      const data = (await res.json()) as { design?: { id: string }; error?: string };
      if (!res.ok || !data.design) {
        setError(data.error ?? 'Could not open the studio.');
        return;
      }
      router.push(`/studio/${data.design.id}`);
    } catch {
      setError('Network error — check your connection and try again.');
    } finally {
      setStarting(false);
    }
  }

  const parity =
    serverQuote && serverQuote.unitCents === quote.unitCents && serverQuote.lineCents === quote.lineCents
      ? 'match'
      : serverQuote
        ? 'drift'
        : null;

  const shownParams = product.params.filter((def) => visible(def, raw));

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_23rem] xl:gap-10">
      {/* --------------------------- left column -------------------------- */}
      <div className="min-w-0 space-y-8">
        {/* Preview ------------------------------------------------------- */}
        <section className="panel">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
            <span className="mono-label text-paper/55">Live preview · {resolved.size.w} × {resolved.size.h} mm</span>
            <div className="flex items-center gap-3">
              <span className="mono-label text-paper/35">
                {parity === 'match' ? 'server quote ✓' : checking ? 'checking…' : 'local quote'}
              </span>
              <button
                type="button"
                onClick={() => setShowGuides((v) => !v)}
                className="mono-label border border-line px-2 py-1 text-paper/60 transition-colors hover:border-paper/40 hover:text-paper"
              >
                {showGuides ? 'Hide zones' : 'Show zones'}
              </button>
            </div>
          </div>
          <div className="grid-paper bg-paper p-6">
            <PreviewCanvas doc={doc} showGuides={showGuides} maxWidth={620} />
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line px-4 py-3 text-xs text-paper/50">
            <ZoneKey colour="rgba(0,190,255,0.9)" label="Printable area" dashed />
            <ZoneKey colour="rgba(255,60,60,0.9)" label="No-print zone" />
            <ZoneKey colour="rgba(20,20,20,0.7)" label="Trim edge" />
            <span className="ml-auto font-mono">{doc.elements.length} elements</span>
          </div>
        </section>

        {/* Sizing -------------------------------------------------------- */}
        <section className="panel">
          <div className="border-b border-line px-4 py-3">
            <span className="mono-label text-paper/55">Size</span>
          </div>
          <div className="space-y-4 p-4">
            {sizing.mode !== 'fixed' && sizing.presets?.length ? (
              <div className="flex flex-wrap gap-2">
                {sizing.presets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => choosePreset(preset.id)}
                    className={`mono-label border px-3 py-2 transition-colors ${
                      !isCustom && activePreset === preset.id
                        ? 'border-signal bg-signal/10 text-signal'
                        : 'border-line text-paper/65 hover:border-paper/40 hover:text-paper'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
                {sizing.allowCustom ? (
                  <button
                    type="button"
                    onClick={chooseCustom}
                    className={`mono-label border px-3 py-2 transition-colors ${
                      isCustom
                        ? 'border-signal bg-signal/10 text-signal'
                        : 'border-line text-paper/65 hover:border-paper/40 hover:text-paper'
                    }`}
                  >
                    Custom
                  </button>
                ) : null}
              </div>
            ) : null}

            {isCustom || sizing.mode === 'custom' ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <NumberInput
                  label="Width"
                  unit="mm"
                  value={Number(raw.width ?? sizing.defaultW ?? 100)}
                  min={sizing.minW}
                  max={sizing.maxW}
                  step={sizing.step ?? 1}
                  onChange={(v) => setParam('width', v)}
                />
                <NumberInput
                  label="Height"
                  unit="mm"
                  value={Number(raw.height ?? sizing.defaultH ?? 100)}
                  min={sizing.minH}
                  max={sizing.maxH}
                  step={sizing.step ?? 1}
                  onChange={(v) => setParam('height', v)}
                />
                {sizing.orientation && sizing.orientation !== 'free' ? (
                  <p className="text-xs text-paper/45 sm:col-span-2">
                    Orientation is locked to {sizing.orientation} for this product.
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="flex flex-wrap gap-x-6 gap-y-1 border-t border-line-soft pt-3 font-mono text-xs text-paper/50">
              <span>area {quote.areaCm2} cm²</span>
              <span>margin {sizing.marginMm ?? 0} mm</span>
              <span>lead time {leadTimeLabel(product.leadTimeDays)}</span>
              {sizing.minW ? (
                <span>
                  limits {sizing.minW}–{sizing.maxW} × {sizing.minH}–{sizing.maxH} mm
                </span>
              ) : null}
            </div>
          </div>
        </section>

        {/* Parameters ---------------------------------------------------- */}
        <section className="panel">
          <div className="border-b border-line px-4 py-3">
            <span className="mono-label text-paper/55">Specification</span>
          </div>
          <div className="grid gap-5 p-4 sm:grid-cols-2">
            {shownParams.map((def) => (
              <div key={def.id} className={def.id === 'quantity' ? 'sm:col-span-2' : ''}>
                <ParamField
                  def={def}
                  value={raw[def.id] ?? def.default}
                  onChange={(v) => setParam(def.id, v)}
                  error={resolved.errors.find((e) => e.startsWith(def.label))}
                />
                {def.id === 'quantity' ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {quote.tiers.map((tier) => (
                      <button
                        key={tier.minQty}
                        type="button"
                        onClick={() => setParam('quantity', tier.minQty)}
                        className={`mono-label border px-2 py-1 transition-colors ${
                          tier.active
                            ? 'border-signal text-signal'
                            : 'border-line-soft text-paper/45 hover:border-paper/30 hover:text-paper/80'
                        }`}
                      >
                        {tier.label}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </section>

        {/* Description --------------------------------------------------- */}
        <section className="panel p-5">
          <h2 className="display text-xl">About {product.name}</h2>
          <p className="mt-3 max-w-[70ch] text-sm leading-relaxed text-paper/60">{product.description}</p>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {product.highlights.map((line) => (
              <li key={line} className="flex gap-2 text-sm text-paper/60">
                <span aria-hidden className="mt-1.5 h-1 w-1 shrink-0 bg-signal" />
                {line}
              </li>
            ))}
          </ul>
          {product.mergeFields?.length ? (
            <div className="mt-5 border-t border-line pt-4">
              <div className="mono-label text-paper/45">Variable data (CSV merge)</div>
              <div className="mt-2 flex flex-wrap gap-2">
                {product.mergeFields.map((field) => (
                  <span
                    key={field.key}
                    className="border border-line bg-ink px-2 py-1 font-mono text-xs text-paper/70"
                    title={`Example: ${field.example}`}
                  >
                    {`{{${field.key}}}`}
                  </span>
                ))}
              </div>
              <p className="mt-2 text-xs text-paper/45">
                Bind these to text in the studio, then supply rows at checkout — the press loads the
                generated CSV.
              </p>
            </div>
          ) : null}
        </section>
      </div>

      {/* ---------------------------- right rail -------------------------- */}
      <aside className="lg:sticky lg:top-28 lg:h-fit">
        <div className="panel reg-mark">
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <span className={`mono-label ${division.text}`}>{division.name}</span>
            <span className="mono-label text-paper/35">{product.slug}</span>
          </div>

          <div className="p-4">
            <h1 className="display text-2xl text-paper">{product.name}</h1>
            <p className="mt-1.5 text-sm text-paper/55">{product.tagline}</p>
          </div>

          <div className="border-t border-line p-4">
            <QuoteSummary quote={quote} totals={totals} />
          </div>

          {resolved.errors.length || quote.errors.length ? (
            <div className="border-t border-line p-4">
              <ul className="space-y-1.5">
                {[...resolved.errors, ...quote.errors].map((message) => (
                  <li key={message} className="text-xs leading-relaxed text-warn">
                    ▲ {message}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="space-y-2 border-t border-line p-4">
            <Button
              className="w-full"
              onClick={openStudio}
              disabled={starting || resolved.errors.length > 0}
            >
              {starting ? 'Opening studio…' : 'Design this product →'}
            </Button>
            <ButtonLink href={`/products/${product.division}`} variant="ghost" className="w-full">
              Back to {division.name}
            </ButtonLink>
            {error ? (
              <p className="text-xs leading-relaxed text-danger" role="alert">
                {error}
              </p>
            ) : null}
            <p className="text-xs leading-relaxed text-paper/40">
              No account yet? You will be asked to sign in before the studio opens — your artwork is
              saved against your account.
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

function initialConfig(product: ClientProduct): Config {
  const config: Config = {};
  for (const def of product.params) {
    if (def.default !== undefined) config[def.id] = def.default;
  }
  const preset =
    product.sizing.mode === 'presets'
      ? product.sizing.presets?.find((p) => p.id === product.sizing.defaultPreset) ??
        product.sizing.presets?.[0]
      : undefined;
  if (preset) {
    config.preset = preset.id;
    config.width = preset.w;
    config.height = preset.h;
  } else if (product.sizing.fixed) {
    config.width = product.sizing.fixed.w;
    config.height = product.sizing.fixed.h;
  } else {
    config.width = product.sizing.defaultW ?? 100;
    config.height = product.sizing.defaultH ?? 100;
    if (product.sizing.mode === 'custom') config.preset = 'custom';
  }
  return config;
}

/** Honours `showWhen` so conditional parameters appear only when relevant. */
function visible(def: ParamDef, raw: Config): boolean {
  if (!def.showWhen) return true;
  const current = raw[def.showWhen.param];
  return String(current) === String(def.showWhen.equals);
}

function NumberInput({
  label,
  unit,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  unit: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="mono-label block text-paper/55">
        {label} <span className="normal-case tracking-normal text-paper/35">({unit})</span>
      </span>
      <input
        type="number"
        className="field mt-1.5 font-mono tabular-nums"
        value={Number.isFinite(value) ? value : ''}
        min={min}
        max={max}
        step={step ?? 1}
        onChange={(e) => {
          const next = Number(e.target.value);
          if (Number.isFinite(next)) onChange(next);
        }}
      />
      {min !== undefined && max !== undefined ? (
        <span className="mt-1 block font-mono text-xs text-paper/35">
          {min}–{max} {unit}
        </span>
      ) : null}
    </label>
  );
}

function ZoneKey({ colour, label, dashed = false }: { colour: string; label: string; dashed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span
        aria-hidden
        className="h-3 w-5 border"
        style={{
          borderColor: colour,
          background: dashed ? 'transparent' : `${colour}22`,
          borderStyle: dashed ? 'dashed' : 'solid',
        }}
      />
      {label}
    </span>
  );
}
