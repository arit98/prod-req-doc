'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { getProduct } from '@/lib/catalog/products';
import { PreviewCanvas } from '@/components/configurator/PreviewCanvas';
import { Button, EmptyState } from '@/components/ui/primitives';
import type { DesignRow } from '@/lib/db/types';
import type { DesignDoc } from '@/lib/design/types';

/**
 * Saved design library — reopen artwork in the studio or delete it.
 */
export function DesignsList() {
  const [designs, setDesigns] = useState<DesignRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(() => {
    void (async () => {
      const res = await fetch('/api/designs');
      const data = (await res.json().catch(() => ({}))) as { designs?: DesignRow[]; error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Could not load your designs.');
        return;
      }
      setDesigns(data.designs ?? []);
      setError(null);
    })();
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function remove(id: string) {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/designs/${id}`, { method: 'DELETE' });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Could not delete that design.');
        return;
      }
      setError(null);
      await load();
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <p className="mono-label text-signal">Customer panel</p>
          <h1 className="display text-3xl text-paper">Design library</h1>
        </div>
        <Link href="/products" className="mono-label bg-signal px-4 py-2.5 text-ink transition-colors hover:bg-signal-2">
          Design a new piece
        </Link>
      </header>

      {error ? <p className="mt-4 text-sm text-danger" role="alert">{error}</p> : null}

      <section className="mt-8">
        {designs && designs.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {designs.map((d) => {
              const doc = d.doc as DesignDoc;
              const product = getProduct(String(doc?.meta?.productSlug ?? ''));
              return (
                <div key={d.id} className="panel reg-mark flex flex-col">
                  <div className="grid-paper flex h-44 items-center justify-center overflow-hidden border-b border-line bg-ink p-4">
                    {d.thumb ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={d.thumb} alt={d.name} className="max-h-full max-w-full object-contain" />
                    ) : (
                      doc ? <PreviewCanvas doc={doc} showGuides={false} maxWidth={144} /> : <span className="font-mono text-xs text-paper/30">—</span>
                    )}
                  </div>
                  <div className="p-4">
                    <div className="mono-label text-paper/90">{d.name}</div>
                    <div className="mt-1 font-mono text-[0.65rem] text-paper/40">
                      {product?.name ?? d.product_slug} · updated {new Date(d.updated_at).toLocaleDateString('en-GB')}
                    </div>
                    <div className="mt-4 flex gap-2">
                      <Link href={`/studio/${d.id}`} className="mono-label flex-1 border border-line px-2 py-1.5 text-center text-paper/70 transition-colors hover:border-paper/40 hover:text-paper">
                        Open →
                      </Link>
                      <Button variant="danger" className="!px-3 !py-1.5" disabled={deletingId === d.id} onClick={() => void remove(d.id)}>
                        Delete
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            title="No saved designs"
            hint="Design a product in the studio and it will be stored against your account for future reorders."
            action={
              <Link href="/products" className="mono-label bg-signal px-4 py-2.5 text-ink transition-colors hover:bg-signal-2">
                Start designing
              </Link>
            }
          />
        )}
      </section>
    </div>
  );
}
