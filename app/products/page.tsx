import type { Metadata } from 'next';
import { toClientProduct } from '@/lib/catalog/products';
import { listDivisionDefs } from '@/lib/db/divisions';
import { listProductDefs } from '@/lib/db/products';
import { DivisionCard } from '@/components/ui/DivisionCard';
import { ProductCard } from '@/components/ui/ProductCard';
import { Eyebrow } from '@/components/ui/primitives';

export const metadata: Metadata = {
  title: 'Catalogue',
  description:
    'Twelve parameter-driven products across six divisions — labels, race numbers, MTB boards, stamps, trophies and laser cutting. Any size, priced instantly.',
};

export const instant = false;

export default async function ProductsPage() {
  const [products, divisions] = await Promise.all([listProductDefs(), listDivisionDefs()]);
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 sm:py-20">
      <Eyebrow>Catalogue · 6 divisions · 12 products</Eyebrow>
      <h1 className="display mt-4 text-[clamp(2.5rem,6vw,4.5rem)] text-paper">
        Describe the job.
        <br />
        <span className="text-signal">Not the SKU.</span>
      </h1>
      <p className="mt-5 max-w-[64ch] text-base leading-relaxed text-paper/60">
        Nothing in this catalogue is sold by stock-keeping unit. Every product is a definition —
        parameters, sizing rules and a pricing rule — so a 50 × 25 mm label and a 400 × 400 mm label
        are the same product, priced correctly, with no extra row anywhere in the system.
      </p>

      <section className="mt-14">
        <div className="flex items-end justify-between gap-4">
          <h2 className="display text-2xl">Divisions</h2>
          <span className="mono-label text-paper/40">each with its own colour identity</span>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {divisions.map((division) => (
            <DivisionCard
              key={division.id}
              division={division}
              productCount={products.filter((p) => p.division === division.id).length}
            />
          ))}
        </div>
      </section>

      <section className="mt-16">
        <div className="flex items-end justify-between gap-4">
          <h2 className="display text-2xl">Every product</h2>
          <span className="mono-label text-paper/40">prices from the live engine</span>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {products.map((product) => (
            <ProductCard key={product.slug} product={toClientProduct(product)} />
          ))}
        </div>
      </section>
    </div>
  );
}
