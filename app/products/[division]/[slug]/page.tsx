import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { toClientProduct } from '@/lib/catalog/products';
import { getDivisionDef } from '@/lib/db/divisions';
import { getProductByIdOrSlug, listProductDefs, rowToProductDef } from '@/lib/db/products';
import { Configurator } from '@/components/configurator/Configurator';
import { Eyebrow } from '@/components/ui/primitives';

export const instant = false;

type Props = { params: Promise<{ division: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const row = await getProductByIdOrSlug(slug);
  if (!row) return { title: 'Product not found' };
  return { title: row.name, description: row.description };
}

export default async function ProductPage({ params }: Props) {
  const { division, slug } = await params;
  const row = await getProductByIdOrSlug(slug);
  if (!row || row.division !== division) notFound();
  const product = rowToProductDef(row);

  const [divisionMeta, divisionProducts] = await Promise.all([
    getDivisionDef(product.division),
    listProductDefs({ division: product.division }),
  ]);
  const siblings = divisionProducts.filter((p) => p.slug !== product.slug);

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 sm:py-10">
      <nav className="mono-label flex flex-wrap items-center gap-2 text-paper/40">
        <Link href="/products" className="hover:text-signal">
          Catalogue
        </Link>
        <span aria-hidden>/</span>
        <Link href={`/products/${product.division}`} className="hover:text-signal">
          {divisionMeta?.name ?? product.division}
        </Link>
        <span aria-hidden>/</span>
        <span className="text-paper/70">{product.name}</span>
      </nav>

      <header className="mt-6 border-b border-line pb-8">
        <Eyebrow>
          {product.designable ? 'Configurable · designable' : 'Configurable'} · lead time{' '}
          {product.leadTimeDays} working days
        </Eyebrow>
        <h1 className="display mt-3 text-[clamp(2rem,5vw,3.5rem)] text-paper">{product.name}</h1>
        <p className="mt-3 max-w-[64ch] text-base leading-relaxed text-paper/60">{product.tagline}</p>
      </header>

      <div className="mt-8">
        <Configurator product={toClientProduct(product)} />
      </div>

      {/* Cross-links to the rest of the division. */}
      <nav className="mt-16 border-t border-line pt-6">
        <div className="mono-label mb-3 text-paper/40">More in {divisionMeta?.name}</div>
        <div className="flex flex-wrap gap-2">
          {siblings.map(
            (sibling) => (
              <Link
                key={sibling.slug}
                href={`/products/${sibling.division}/${sibling.slug}`}
                className="mono-label border border-line px-3 py-2 text-paper/70 transition-colors hover:border-paper/40 hover:text-paper"
              >
                {sibling.name}
              </Link>
            ),
          )}
        </div>
      </nav>
    </div>
  );
}
