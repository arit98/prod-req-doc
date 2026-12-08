'use client';

import { useCallback, useEffect, useState } from 'react';
import { formatCents } from '@/lib/pricing/engine';

interface ProductRecord {
  id: string;
  slug: string;
  division: string;
  name: string;
  tagline: string;
  description: string;
  highlights: string[];
  sizing: Record<string, unknown>;
  params: unknown[];
  pricing: {
    baseUnitCents?: number;
    setupCents?: number;
    shippingClass?: 'letter' | 'courier' | 'freight';
    [key: string]: unknown;
  };
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface DivisionOption {
  id: string;
  name: string;
}

interface FormState {
  name: string;
  slug: string;
  division: string;
  tagline: string;
  description: string;
  highlightsText: string;
  baseUnitPrice: string;
  setupFee: string;
  shippingClass: 'letter' | 'courier' | 'freight';
  is_active: boolean;
  sort_order: string;
}

const EMPTY_FORM: FormState = {
  name: '',
  slug: '',
  division: 'labels',
  tagline: '',
  description: '',
  highlightsText: '',
  baseUnitPrice: '1',
  setupFee: '0',
  shippingClass: 'courier',
  is_active: true,
  sort_order: '0',
};

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function ProductsAdmin() {
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [divisions, setDivisions] = useState<DivisionOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [prodRes, divRes] = await Promise.all([
        fetch('/api/admin/products', { cache: 'no-store' }),
        fetch('/api/admin/divisions', { cache: 'no-store' }),
      ]);
      if (!prodRes.ok) throw new Error('Failed to load products');
      const prodData = (await prodRes.json()) as { products?: ProductRecord[] };
      setProducts(prodData.products ?? []);
      if (divRes.ok) {
        const divData = (await divRes.json()) as { divisions?: DivisionOption[] };
        setDivisions(divData.divisions ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load products');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setShowForm(true);
  }

  function openEdit(p: ProductRecord) {
    setEditingId(p.id);
    setForm({
      name: p.name,
      slug: p.slug,
      division: p.division,
      tagline: p.tagline || '',
      description: p.description || '',
      highlightsText: Array.isArray(p.highlights) ? p.highlights.join('\n') : '',
      baseUnitPrice: String((p.pricing?.baseUnitCents ?? 100) / 100),
      setupFee: String((p.pricing?.setupCents ?? 0) / 100),
      shippingClass: (p.pricing?.shippingClass as 'letter' | 'courier' | 'freight') || 'courier',
      is_active: p.is_active,
      sort_order: String(p.sort_order ?? 0),
    });
    setFormError(null);
    setShowForm(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);

    const payload = {
      name: form.name.trim(),
      slug: (form.slug.trim() || slugify(form.name)),
      division: form.division,
      tagline: form.tagline.trim(),
      description: form.description.trim(),
      highlights: form.highlightsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      pricing: {
        baseUnitCents: Math.max(0, Math.round((Number(form.baseUnitPrice) || 0) * 100)),
        setupCents: Math.max(0, Math.round((Number(form.setupFee) || 0) * 100)),
        shippingClass: form.shippingClass,
        volumeTiers: [{ minQty: 1, discountPct: 0, label: '1+' }],
      },
      is_active: form.is_active,
      sort_order: Number(form.sort_order) || 0,
    };

    try {
      const url = editingId ? `/api/admin/products/${editingId}` : '/api/admin/products';
      const method = editingId ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Could not save product.');
        return;
      }
      setShowForm(false);
      setEditingId(null);
      await load();
    } catch {
      setFormError('Network error while saving product.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(p: ProductRecord) {
    if (!confirm(`Delete "${p.name}"? This cannot be undone.`)) return;
    const res = await fetch(`/api/admin/products/${p.id}`, { method: 'DELETE' });
    if (res.ok) {
      await load();
    }
  }

  async function toggleActive(p: ProductRecord) {
    await fetch(`/api/admin/products/${p.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_active: !p.is_active }),
    });
    await load();
  }

  const filtered =
    categoryFilter === 'all'
      ? products
      : products.filter((p) => p.division === categoryFilter);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mono-label text-signal">Admin / Catalogue</p>
          <h1 className="mt-1 font-display text-2xl font-bold text-paper">Products</h1>
        </div>
        <button type="button" onClick={openCreate} className="mono-label border border-line px-2 py-1 text-paper/50">
          + New product
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="panel mb-8 p-6">
          <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
            <h2 className="mono-label text-paper">
              {editingId ? 'Edit product' : 'Create product'}
            </h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="font-mono text-xs text-paper/60 hover:text-paper"
            >
              Cancel
            </button>
          </div>

          {formError && (
            <div className="mb-4 border border-red-500/40 bg-red-500/10 px-3 py-2 font-mono text-xs text-red-300">
              {formError}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mono-label mb-1 block text-paper/70">Name *</label>
              <input
                required
                value={form.name}
                onChange={(e) => {
                  const name = e.target.value;
                  setForm((f) => ({
                    ...f,
                    name,
                    slug: editingId ? f.slug : slugify(name),
                  }));
                }}
                className="w-full border border-line bg-ink px-3 py-2 font-mono text-xs text-paper"
                placeholder="e.g. Die-cut vinyl stickers"
              />
            </div>

            <div>
              <label className="mono-label mb-1 block text-paper/70">Slug *</label>
              <input
                required
                value={form.slug}
                onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
                className="w-full border border-line bg-ink px-3 py-2 font-mono text-xs text-paper"
                placeholder="die-cut-vinyl-stickers"
              />
            </div>

            <div>
              <label className="mono-label mb-1 block text-paper/70">Category *</label>
              <select
                value={form.division}
                onChange={(e) => setForm((f) => ({ ...f, division: e.target.value }))}
                className="w-full border border-line bg-ink px-3 py-2 font-mono text-xs text-paper"
              >
                {divisions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mono-label mb-1 block text-paper/70">Shipping class</label>
              <select
                value={form.shippingClass}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    shippingClass: e.target.value as 'letter' | 'courier' | 'freight',
                  }))
                }
                className="w-full border border-line bg-ink px-3 py-2 font-mono text-xs text-paper"
              >
                <option value="letter">Letter</option>
                <option value="courier">Courier</option>
                <option value="freight">Freight</option>
              </select>
            </div>

            <div>
              <label className="mono-label mb-1 block text-paper/70">Base unit price (₹)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={form.baseUnitPrice}
                onChange={(e) => setForm((f) => ({ ...f, baseUnitPrice: e.target.value }))}
                className="w-full border border-line bg-ink px-3 py-2 font-mono text-xs text-paper"
              />
            </div>

            <div>
              <label className="mono-label mb-1 block text-paper/70">Setup fee (₹)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={form.setupFee}
                onChange={(e) => setForm((f) => ({ ...f, setupFee: e.target.value }))}
                className="w-full border border-line bg-ink px-3 py-2 font-mono text-xs text-paper"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mono-label mb-1 block text-paper/70">Tagline</label>
              <input
                value={form.tagline}
                onChange={(e) => setForm((f) => ({ ...f, tagline: e.target.value }))}
                className="w-full border border-line bg-ink px-3 py-2 font-mono text-xs text-paper"
                placeholder="Short one-line summary"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mono-label mb-1 block text-paper/70">Description</label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="w-full border border-line bg-ink px-3 py-2 font-mono text-xs text-paper"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mono-label mb-1 block text-paper/70">
                Highlights (one per line)
              </label>
              <textarea
                rows={3}
                value={form.highlightsText}
                onChange={(e) => setForm((f) => ({ ...f, highlightsText: e.target.value }))}
                className="w-full border border-line bg-ink px-3 py-2 font-mono text-xs text-paper"
              />
            </div>

            <div>
              <label className="mono-label mb-1 block text-paper/70">Sort order</label>
              <input
                type="number"
                value={form.sort_order}
                onChange={(e) => setForm((f) => ({ ...f, sort_order: e.target.value }))}
                className="w-full border border-line bg-ink px-3 py-2 font-mono text-xs text-paper"
              />
            </div>

            <div className="flex items-center gap-2 pt-5">
              <input
                id="product-active"
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
              />
              <label htmlFor="product-active" className="font-mono text-xs text-paper">
                Active (visible in catalogue)
              </label>
            </div>
          </div>

          <div className="mt-6 flex justify-end gap-3">
            <button type="submit" disabled={saving} className="btn-signal">
              {saving ? 'Saving…' : editingId ? 'Save changes' : 'Create product'}
            </button>
          </div>
        </form>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setCategoryFilter('all')}
          className={`px-3 py-1 font-mono text-xs border ${
            categoryFilter === 'all'
              ? 'border-signal bg-signal/15 text-signal'
              : 'border-line text-paper/60 hover:text-paper'
          }`}
        >
          All ({products.length})
        </button>
        {divisions.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => setCategoryFilter(d.id)}
            className={`px-3 py-1 font-mono text-xs border ${
              categoryFilter === d.id
                ? 'border-signal bg-signal/15 text-signal'
                : 'border-line text-paper/60 hover:text-paper'
            }`}
          >
            {d.name}
          </button>
        ))}
      </div>

      {error && (
        <div className="panel mb-4 p-4 font-mono text-xs text-red-300">{error}</div>
      )}

      <div className="panel overflow-x-auto">
        {loading ? (
          <div className="p-6 font-mono text-xs text-paper/50">Loading products…</div>
        ) : filtered.length === 0 ? (
          <div className="p-6 font-mono text-xs text-paper/50">No products found.</div>
        ) : (
          <table className="w-full text-left font-mono text-xs">
            <thead className="border-b border-line text-paper/50">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Base Price</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-paper">{p.name}</div>
                    <div className="text-[0.7rem] text-paper/45">{p.slug}</div>
                  </td>
                  <td className="px-4 py-3 text-paper/80">{p.division}</td>
                  <td className="px-4 py-3 text-paper/80">
                    {formatCents(p.pricing?.baseUnitCents ?? 0)}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleActive(p)}
                      className={`px-2 py-0.5 text-[0.7rem] border ${
                        p.is_active
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                          : 'border-line bg-white/5 text-paper/50'
                      }`}
                    >
                      {p.is_active ? 'Active' : 'Inactive'}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-3">
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        className="text-signal hover:text-signal-2"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(p)}
                        className="text-red-400 hover:text-red-300"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
