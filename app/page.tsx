import Link from 'next/link';
import { DIVISION_LIST } from '@/lib/catalog/divisions';
import { PRODUCTS, getProduct, toClientProduct } from '@/lib/catalog/products';
import { resolveProduct } from '@/lib/catalog/resolve';
import { quoteProduct, formatCents } from '@/lib/pricing/engine';
import { ButtonLink, Eyebrow } from '@/components/ui/primitives';
import { ProductCard } from '@/components/ui/ProductCard';
import { divisionClasses, fromPriceFor, leadTimeLabel } from '@/lib/ui/catalog';

/**
 * The hero "spec sheet" is a real quote from the real engine — computed at
 * render time so it can never drift from what the configurator charges.
 */
const SAMPLE_SLUG = 'coroplast-race-numbers';
const SAMPLE_CONFIG = {
  material: 'coro5',
  sides: 'single',
  grommets: 'four',
  colour: 'full',
  quantity: 150,
};
const SAMPLE_SIZE = { w: 297, h: 420 };

function sampleQuote() {
  const product = getProduct(SAMPLE_SLUG)!;
  const resolved = resolveProduct(product, { ...SAMPLE_CONFIG, width: SAMPLE_SIZE.w, height: SAMPLE_SIZE.h });
  const quote = quoteProduct(product, resolved.config, resolved.size, 150);
  return { product, quote, size: resolved.size };
}

const STEPS = [
  {
    n: '01',
    title: 'Configure, don’t SKU-hunt',
    body: 'Pick a product, then describe it: dimensions to the millimetre, stock, finish, quantity. The price recomputes on every keystroke from the same engine the order is written with.',
  },
  {
    n: '02',
    title: 'Design inside the printable zone',
    body: 'The studio knows your trim size, your margins and your drill holes. Drag artwork anywhere — it stops at the edge of what can actually be printed.',
  },
  {
    n: '03',
    title: 'Approve a proof, then we print',
    body: 'Every order freezes a proof version. Nothing reaches the press until you sign it off, and editing afterwards cuts a new version rather than quietly changing history.',
  },
  {
    n: '04',
    title: 'Production files come out the back',
    body: 'Approval generates the vector print PDF, the CSV merge file and a JSON job manifest — the exact set the press room loads.',
  },
];

const FACTS = [
  { k: 'No subscriptions', v: 'Pay per job. No seats, no tiers, no monthly minimum.' },
  { k: 'Any size, instant price', v: 'Area-scaled unit pricing — no SKU per dimension.' },
  { k: 'Six divisions', v: 'Labels · race numbers · MTB boards · stamps · trophies · laser.' },
  { k: 'Proof gate', v: 'Production is blocked until an approved proof exists.' },
];

export default function HomePage() {
  const featured = PRODUCTS.filter((p) => p.featured);
  const sample = sampleQuote();

  return (
    <div>
      {/* ---------------------------------------------------------------- */}
      {/* Hero                                                              */}
      {/* ---------------------------------------------------------------- */}
      <section className="relative overflow-hidden border-b border-line">
        <div aria-hidden className="grid-ink absolute inset-0 opacity-70" />
        <div
          aria-hidden
          className="absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full bg-signal/10 blur-3xl"
        />

        <div className="relative mx-auto max-w-[1440px] px-4 pb-16 pt-14 sm:px-6 sm:pb-24 sm:pt-20">
          <div className="grid gap-12 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
            <div>
              <Eyebrow>Web-to-print · transactional · six divisions</Eyebrow>

              <h1 className="display mt-5 text-[clamp(2.75rem,8vw,6rem)] text-paper">
                Any size.
                <br />
                Instant price.
                <br />
                <span className="text-signal">Proof before press.</span>
              </h1>

              <p className="mt-6 max-w-[54ch] text-base leading-relaxed text-paper/60 sm:text-lg">
                Digital Heroes is a press room with a browser attached. Describe the job in
                parameters, lay out the artwork inside a printable zone that already knows your
                margins and drill holes, approve the proof, and pull production-ready files.
              </p>

              <div className="mt-8 flex flex-wrap gap-3">
                <ButtonLink href="/products">Browse the catalogue</ButtonLink>
                <ButtonLink href="/how-it-works" variant="secondary">
                  How it works
                </ButtonLink>
              </div>

              <dl className="mt-12 grid gap-px border border-line bg-line sm:grid-cols-2">
                {FACTS.map((fact) => (
                  <div key={fact.k} className="bg-ink p-4">
                    <dt className="mono-label text-signal">{fact.k}</dt>
                    <dd className="mt-1.5 text-sm leading-relaxed text-paper/55">{fact.v}</dd>
                  </div>
                ))}
              </dl>
            </div>

            {/* Live "spec sheet" panel — real figures pulled from the engine. */}
            <aside className="panel reg-mark h-fit lg:sticky lg:top-28">
              <div className="border-b border-line px-5 py-4">
                <div className="mono-label text-paper/45">Sample quote · live engine</div>
                <div className="display mt-1 text-xl">{sample.product.name}</div>
              </div>
              <div className="divide-y divide-line-soft">
                <SampleRow k="Size" v={`${sample.size.w} × ${sample.size.h} mm`} />
                <SampleRow k="Quantity" v={String(sample.quote.quantity)} />
                <SampleRow k="List unit" v={formatCents(sample.quote.listUnitCents)} />
                <SampleRow k="Volume tier" v={sample.quote.discountLabel ?? '—'} />
                <SampleRow k="Discount" v={`−${sample.quote.discountPct}%`} />
                <SampleRow k="Set-up" v={formatCents(sample.quote.setupCents)} />
              </div>
              <div className="flex items-center justify-between gap-4 bg-signal px-5 py-4 text-ink">
                <span className="mono-label">Unit after discount</span>
                <span className="display text-2xl">{formatCents(sample.quote.unitCents)}</span>
              </div>
              <div className="px-5 py-4">
                <p className="text-xs leading-relaxed text-paper/50">
                  Computed at render from the same resolver and pricing engine the order path uses —
                  the configurator shows the identical figure.
                </p>
                <Link
                  href={`/products/${sample.product.division}/${sample.product.slug}`}
                  className="mono-label mt-3 inline-block text-signal hover:text-signal-2"
                >
                  Configure this →
                </Link>
              </div>
            </aside>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- */}
      {/* Divisions                                                         */}
      {/* ---------------------------------------------------------------- */}
      <section className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 sm:py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Eyebrow>Six divisions</Eyebrow>
            <h2 className="display mt-3 text-3xl sm:text-4xl">One press room</h2>
          </div>
          <Link href="/products" className="mono-label text-signal hover:text-signal-2">
            Full catalogue →
          </Link>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {DIVISION_LIST.map((division) => {
            const classes = divisionClasses(division.id);
            const count = PRODUCTS.filter((p) => p.division === division.id).length;
            return (
              <Link
                key={division.id}
                href={`/products/${division.id}`}
                className="group panel reg-mark flex flex-col p-5 transition-colors hover:border-paper/35"
              >
                <div className="flex items-center gap-2">
                  <span aria-hidden className="h-2 w-2" style={{ background: division.accent }} />
                  <span className={`mono-label ${classes.text}`}>{division.short}</span>
                </div>
                <h3 className="display mt-3 text-xl text-paper">{division.name}</h3>
                <p className="mt-2 text-sm leading-relaxed text-paper/55">{division.tagline}</p>
                <div className="mt-auto flex items-center justify-between border-t border-line-soft pt-4">
                  <span className="mono-label text-paper/45">{count} products</span>
                  <span className="mono-label text-paper/40 transition-colors group-hover:text-signal">
                    {leadTimeLabel(division.leadTimeDays)} →
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* ---------------------------------------------------------------- */}
      {/* Process                                                           */}
      {/* ---------------------------------------------------------------- */}
      <section className="border-y border-line bg-ink-2">
        <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 sm:py-20">
          <Eyebrow>The job flow</Eyebrow>
          <h2 className="display mt-3 text-3xl sm:text-4xl">From parameter to press</h2>

          <ol className="mt-10 grid gap-px border border-line bg-line md:grid-cols-2 xl:grid-cols-4">
            {STEPS.map((step) => (
              <li key={step.n} className="flex flex-col bg-ink p-6">
                <span className="display text-4xl text-signal/30">{step.n}</span>
                <h3 className="display mt-4 text-lg text-paper">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-paper/55">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------------------------------------------------------------- */}
      {/* Featured                                                          */}
      {/* ---------------------------------------------------------------- */}
      <section className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 sm:py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Eyebrow>Most configured</Eyebrow>
            <h2 className="display mt-3 text-3xl sm:text-4xl">Start here</h2>
          </div>
          <span className="mono-label text-paper/40">
            from {formatCents(Math.min(...featured.map((p) => fromPriceFor(p).cents)))} each
          </span>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {featured.map((product) => (
            <ProductCard key={product.slug} product={toClientProduct(product)} />
          ))}
        </div>
      </section>

      {/* ---------------------------------------------------------------- */}
      {/* CTA                                                               */}
      {/* ---------------------------------------------------------------- */}
      <section className="border-t border-line bg-signal text-ink">
        <div className="mx-auto flex max-w-[1440px] flex-col items-start gap-6 px-4 py-14 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="mono-label text-ink/60">Ready when you are</div>
            <h2 className="display mt-2 text-3xl sm:text-4xl">
              Open an account, or sign in to reorder.
            </h2>
            <p className="mt-2 max-w-[52ch] text-sm leading-relaxed text-ink/70">
              Demo customer: demo@digitalheroes.test / demo1234 · Admin: admin@digitalheroes.test /
              admin1234
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Link
              href="/signup"
              className="mono-label bg-ink px-5 py-3 text-paper transition-colors hover:bg-ink-3"
            >
              Create account
            </Link>
            <Link
              href="/login"
              className="mono-label border border-ink/40 px-5 py-3 text-ink transition-colors hover:border-ink"
            >
              Sign in
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

function SampleRow({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-5 py-3">
      <span className="text-sm text-paper/55">{k}</span>
      <span className="font-mono text-sm tabular-nums text-paper">{v}</span>
    </div>
  );
}
