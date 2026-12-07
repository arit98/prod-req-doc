import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DIVISION_LIST, getDivision } from '@/lib/catalog/divisions';
import { toClientProduct } from '@/lib/catalog/products';
import { listProductDefs } from '@/lib/db/products';
import { ProductCard } from '@/components/ui/ProductCard';
import { Eyebrow } from '@/components/ui/primitives';
import { leadTimeLabel } from '@/lib/ui/catalog';

export const instant = false;

type Props = { params: Promise<{ division: string }> };

export function generateStaticParams() {
  return DIVISION_LIST.map((division) => ({ division: division.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { division: slug } = await params;
  const division = getDivision(slug);
  if (!division) return { title: 'Division not found' };
  return { title: division.name, description: division.description };
}

export default async function DivisionPage({ params }: Props) {
  const { division: slug } = await params;
  const division = getDivision(slug);
  if (!division) notFound();

  const products = await listProductDefs({ division: division.id });
  const siblings = DIVISION_LIST.filter((d) => d.id !== division.id);

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 sm:py-20">
      <nav className="mono-label flex flex-wrap items-center gap-2 text-paper/40">
        <Link href="/products" className="hover:text-signal">
          Catalogue
        </Link>
        <span aria-hidden>/</span>
        <span style={{ color: division.accent }}>{division.name}</span>
      </nav>

      <div className="mt-6 grid gap-10 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <div className="flex items-center gap-2">
            <span aria-hidden className="h-2.5 w-2.5" style={{ background: division.accent }} />
            <Eyebrow>Division</Eyebrow>
          </div>
          <h1 className="display mt-3 text-[clamp(2.5rem,6vw,4.5rem)] text-paper">
            {division.name}
          </h1>
          <p className="mt-4 max-w-[58ch] text-lg leading-relaxed text-paper/70">{division.tagline}</p>
          <p className="mt-3 max-w-[64ch] text-sm leading-relaxed text-paper/55">
            {division.description}
          </p>
        </div>

        <aside className="panel reg-mark h-fit">
          <div className="border-b border-line px-5 py-4">
            <div className="mono-label text-paper/45">Production</div>
          </div>
          <dl className="divide-y divide-line-soft">
            <SpecRow k="Process" v={division.process} />
            <SpecRow k="Lead time" v={leadTimeLabel(division.leadTimeDays)} />
            <SpecRow k="Products" v={`${products.length} in this division`} />
            <SpecRow k="Accent" v={division.accent} mono />
          </dl>
        </aside>
      </div>

      <section className="mt-14">
        <h2 className="display text-2xl">Products in {division.name}</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
            <ProductCard key={product.slug} product={toClientProduct(product)} />
          ))}
        </div>
        {!products.length ? (
          <p className="panel mt-6 p-8 text-center text-sm text-paper/50">
            No products have been added to this division yet.
          </p>
        ) : null}
      </section>

      <nav className="mt-16 border-t border-line pt-6">
        <div className="mono-label mb-3 text-paper/40">Other divisions</div>
        <div className="flex flex-wrap gap-2">
          {siblings.map((sibling) => (
            <Link
              key={sibling.id}
              href={`/products/${sibling.id}`}
              className="mono-label border border-line px-3 py-2 text-paper/70 transition-colors hover:border-paper/40 hover:text-paper"
            >
              <span
                aria-hidden
                className="mr-2 inline-block h-1.5 w-1.5 align-middle"
                style={{ background: sibling.accent }}
              />
              {sibling.short}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}

function SpecRow({ k, v, mono = false }: { k: string; v: string; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-5 py-3">
      <dt className="mono-label shrink-0 text-paper/45">{k}</dt>
      <dd className={`text-right text-sm text-paper/80 ${mono ? 'font-mono' : ''}`}>{v}</dd>
    </div>
  );
}
