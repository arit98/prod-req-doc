'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Money } from '@/components/ui/Money';
import { EmptyState } from '@/components/ui/primitives';

const KINDS = ['print_pdf', 'merge_csv', 'manifest_json'] as const;

/**
 * Production file registry: what has been generated, for which order, and what
 * the customer paid. Bodies stream through the artifact download endpoint.
 */
export function AdminFiles() {
  const [files, setFiles] = useState<{ id: string; order_id: string; order_number: string; kind: string; filename: string; mime_type: string; byte_size: number; checksum: string | null; created_at: string; customer_name: string | null }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<string>('all');

  const load = useCallback(() => {
    void (async () => {
      const res = await fetch('/api/admin/files');
      const data = (await res.json().catch(() => ({}))) as { files?: typeof files; error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Could not load the file registry.');
        return;
      }
      setFiles(data.files ?? []);
      setError(null);
    })();
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (files ?? []).filter(
      (f) =>
        (kind === 'all' || f.kind === kind) &&
        (!q || f.filename.toLowerCase().includes(q) || f.order_number.toLowerCase().includes(q) || (f.customer_name ?? '').toLowerCase().includes(q)),
    );
  }, [files, query, kind]);

  if (error) {
    return <div className="mx-auto max-w-6xl px-4 py-12"><p className="text-sm text-danger" role="alert">{error}</p></div>;
  }
  if (!files) {
    return <div className="mx-auto max-w-6xl px-4 py-12 font-mono text-xs text-paper/50">Loading files…</div>;
  }

  const totalBytes = visible.reduce((sum, f) => sum + f.byte_size, 0);

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <p className="mono-label text-signal">Internal console</p>
          <h1 className="display text-3xl text-paper">Production files</h1>
        </div>
        <span className="mono-label text-paper/45">{visible.length} files · {(totalBytes / 1024).toFixed(0)} KB stored</span>
      </header>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search file, order, customer…" className="field w-full max-w-sm font-mono text-xs" aria-label="Search files" />
        <div className="flex gap-2">
          <button type="button" onClick={() => setKind('all')} className={`mono-label border px-2.5 py-1.5 ${kind === 'all' ? 'border-signal bg-signal/10 text-signal' : 'border-line text-paper/60 hover:border-paper/40'}`}>
            All
          </button>
          {KINDS.map((k) => (
            <button key={k} type="button" onClick={() => setKind(k)} className={`mono-label border px-2.5 py-1.5 ${kind === k ? 'border-signal bg-signal/10 text-signal' : 'border-line text-paper/60 hover:border-paper/40'}`}>
              {k === 'print_pdf' ? 'Print PDF' : k === 'merge_csv' ? 'Merge CSV' : 'Manifest'}
            </button>
          ))}
        </div>
      </div>

      <section className="panel mt-6">
        {visible.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead>
                <tr className="border-b border-line text-paper/35">
                  <th className="px-4 py-3">File</th>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Kind</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {visible.map((f) => (
                  <tr key={f.id} className="border-b border-line-soft last:border-0 hover:bg-ink-3/40">
                    <td className="px-4 py-3">
                      <a href={`/api/orders/${f.order_id}/artifacts/${f.id}`} download className="font-mono text-xs text-signal hover:text-signal-2">
                        {f.filename}
                      </a>
                    </td>
                    <td className="px-4 py-3 text-paper/80">{f.order_number}</td>
                    <td className="px-4 py-3 text-paper/60">{f.customer_name ?? '—'}</td>
                    <td className="px-4 py-3 text-paper/60">{f.kind}</td>
                    <td className="px-4 py-3 text-paper/60">{(f.byte_size / 1024).toFixed(1)} KB</td>
                    <td className="px-4 py-3">
                      <span className="mono-label text-paper/40">stored</span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <a href={`/api/orders/${f.order_id}/artifacts/${f.id}`} download className="mono-label text-signal hover:text-signal-2">
                        Download →
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-6">
            <EmptyState title="No files found" hint="Production files appear here once an order reaches the press." />
          </div>
        )}
      </section>
    </div>
  );
}
