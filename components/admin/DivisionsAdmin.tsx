'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button, EmptyState } from '@/components/ui/primitives';
import type { DivisionRow } from '@/lib/db/divisions';

interface DivisionFormState {
  id: string;
  name: string;
  short: string;
  tagline: string;
  description: string;
  accent: string;
  process: string;
  lead_time_days: string;
  sort_order: string;
  is_active: boolean;
}

const EMPTY_FORM: DivisionFormState = {
  id: '',
  name: '',
  short: '',
  tagline: '',
  description: '',
  accent: '#FF5C1A',
  process: '',
  lead_time_days: '3',
  sort_order: '0',
  is_active: true,
};

/**
 * Admin division management: list, create, edit, toggle active, and delete divisions.
 */
export function DivisionsAdmin() {
  const [divisions, setDivisions] = useState<DivisionRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<DivisionRow | null>(null);
  const [form, setForm] = useState<DivisionFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    void (async () => {
      const res = await fetch('/api/admin/divisions');
      const data = (await res.json().catch(() => ({}))) as {
        divisions?: DivisionRow[];
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? 'Could not load divisions.');
        return;
      }
      setDivisions(data.divisions ?? []);
      setError(null);
    })();
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setCreating(true);
    setError(null);
  }

  function openEdit(d: DivisionRow) {
    setCreating(false);
    setEditing(d);
    setForm({
      id: d.id,
      name: d.name,
      short: d.short,
      tagline: d.tagline,
      description: d.description,
      accent: d.accent,
      process: d.process,
      lead_time_days: String(d.lead_time_days),
      sort_order: String(d.sort_order),
      is_active: d.is_active,
    });
    setError(null);
  }

  function closeForm() {
    setCreating(false);
    setEditing(null);
    setForm(EMPTY_FORM);
  }

  async function submitForm(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const isEdit = Boolean(editing);
      const payload = {
        id: isEdit ? editing!.id : form.id.trim().toLowerCase(),
        name: form.name,
        short: form.short,
        tagline: form.tagline,
        description: form.description,
        accent: form.accent,
        process: form.process,
        lead_time_days: Number(form.lead_time_days) || 3,
        sort_order: Number(form.sort_order) || 0,
        is_active: form.is_active,
      };

      const res = await fetch('/api/admin/divisions', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        details?: string[];
      };
      if (!res.ok) {
        setError(data.details?.[0] ?? data.error ?? 'Could not save division.');
        return;
      }

      closeForm();
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(d: DivisionRow) {
    setActingId(d.id);
    try {
      const res = await fetch('/api/admin/divisions', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: d.id, is_active: !d.is_active }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Could not update division.');
        return;
      }
      setError(null);
      await load();
    } finally {
      setActingId(null);
    }
  }

  async function remove(d: DivisionRow) {
    if (!window.confirm(`Delete division "${d.name}" (${d.id})?`)) return;
    setActingId(d.id);
    try {
      const res = await fetch('/api/admin/divisions', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: d.id }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Could not delete division.');
        return;
      }
      if (editing?.id === d.id) closeForm();
      setError(null);
      await load();
    } finally {
      setActingId(null);
    }
  }

  if (!divisions && error) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12">
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      </div>
    );
  }
  if (!divisions) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 font-mono text-xs text-paper/50">
        Loading divisions…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <p className="mono-label text-signal">Internal console</p>
          <h1 className="display text-3xl text-paper">Divisions</h1>
        </div>
        <div className="flex items-center gap-4">
          <span className="mono-label text-paper/45">{divisions.length} divisions</span>
          <Button type="button" onClick={openCreate}>
            + New division
          </Button>
        </div>
      </header>

      {error ? (
        <div className="mt-4 border border-danger/40 bg-danger/10 p-3 text-sm text-danger" role="alert">
          {error}
        </div>
      ) : null}

      {creating || editing ? (
        <form onSubmit={submitForm} className="panel reg-mark mt-6 p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="display text-xl text-paper">
              {editing ? `Edit ${editing.name}` : 'Create division'}
            </h2>
            <button
              type="button"
              onClick={closeForm}
              className="mono-label text-paper/50 hover:text-paper"
            >
              Cancel
            </button>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mono-label block text-paper/55">ID (slug)</span>
              <input
                className="field mt-1.5 font-mono"
                value={form.id}
                onChange={(e) => setForm((p) => ({ ...p, id: e.target.value }))}
                disabled={Boolean(editing)}
                required
                pattern="[a-z0-9-]+"
                placeholder="e.g. banners"
              />
            </label>

            <label className="block">
              <span className="mono-label block text-paper/55">Name</span>
              <input
                className="field mt-1.5"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                required
                placeholder="Banners"
              />
            </label>

            <label className="block">
              <span className="mono-label block text-paper/55">Short label</span>
              <input
                className="field mt-1.5"
                value={form.short}
                onChange={(e) => setForm((p) => ({ ...p, short: e.target.value }))}
                required
                placeholder="Banners"
              />
            </label>

            <label className="block">
              <span className="mono-label block text-paper/55">Accent color (hex)</span>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  type="color"
                  value={form.accent}
                  onChange={(e) => setForm((p) => ({ ...p, accent: e.target.value.toUpperCase() }))}
                  className="h-10 w-12 cursor-pointer border border-line bg-ink p-1"
                />
                <input
                  className="field font-mono"
                  value={form.accent}
                  onChange={(e) => setForm((p) => ({ ...p, accent: e.target.value }))}
                  pattern="^#[0-9a-fA-F]{6}$"
                  required
                />
              </div>
            </label>

            <label className="block sm:col-span-2">
              <span className="mono-label block text-paper/55">Tagline</span>
              <input
                className="field mt-1.5"
                value={form.tagline}
                onChange={(e) => setForm((p) => ({ ...p, tagline: e.target.value }))}
                placeholder="Heavy-duty vinyl for trackside and finish lines."
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="mono-label block text-paper/55">Description</span>
              <textarea
                className="field mt-1.5 min-h-[84px]"
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="mono-label block text-paper/55">Process</span>
              <input
                className="field mt-1.5 font-mono"
                value={form.process}
                onChange={(e) => setForm((p) => ({ ...p, process: e.target.value }))}
                placeholder="UV print → hem → grommet"
              />
            </label>

            <label className="block">
              <span className="mono-label block text-paper/55">Lead time (days)</span>
              <input
                className="field mt-1.5 font-mono"
                type="number"
                min={1}
                max={90}
                value={form.lead_time_days}
                onChange={(e) => setForm((p) => ({ ...p, lead_time_days: e.target.value }))}
                required
              />
            </label>

            <label className="block">
              <span className="mono-label block text-paper/55">Sort order</span>
              <input
                className="field mt-1.5 font-mono"
                type="number"
                value={form.sort_order}
                onChange={(e) => setForm((p) => ({ ...p, sort_order: e.target.value }))}
              />
            </label>
          </div>

          <label className="mt-4 flex items-center gap-2 font-mono text-xs text-paper/75">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
            />
            Active division
          </label>

          <div className="mt-5 flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={closeForm}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create division'}
            </Button>
          </div>
        </form>
      ) : null}

      <section className="panel mt-8">
        {divisions.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead>
                <tr className="border-b border-line text-paper/35">
                  <th className="px-4 py-3">Division</th>
                  <th className="px-4 py-3">Accent</th>
                  <th className="px-4 py-3">Lead time</th>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {divisions.map((d) => (
                  <tr key={d.id} className="border-b border-line-soft last:border-0 hover:bg-ink-3/40">
                    <td className="px-4 py-3">
                      <div className="text-paper/90">{d.name}</div>
                      <div className="text-paper/45">{d.id}</div>
                      {d.tagline ? <div className="text-paper/35">{d.tagline}</div> : null}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-2 text-paper/70">
                        <span
                          className="inline-block h-3 w-3 border border-line"
                          style={{ backgroundColor: d.accent }}
                        />
                        {d.accent}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-paper/70">{d.lead_time_days}d</td>
                    <td className="px-4 py-3 text-paper/60">{d.sort_order}</td>
                    <td className="px-4 py-3">
                      {d.is_active ? (
                        <span className="mono-label border border-ok/40 bg-ok/10 px-1.5 py-0.5 text-ok">
                          active
                        </span>
                      ) : (
                        <span className="mono-label border border-danger/40 bg-danger/10 px-1.5 py-0.5 text-danger">
                          hidden
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={actingId === d.id}
                          onClick={() => openEdit(d)}
                          className="mono-label border border-line px-2 py-1 text-paper/70 hover:border-paper/40 hover:text-paper disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={actingId === d.id}
                          onClick={() => void toggleActive(d)}
                          className="mono-label border border-line px-2 py-1 text-paper/60 hover:border-paper/40 hover:text-paper disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {d.is_active ? 'Hide' : 'Show'}
                        </button>
                        <button
                          type="button"
                          disabled={actingId === d.id}
                          onClick={() => void remove(d)}
                          className="mono-label border border-line px-2 py-1 text-danger/80 hover:border-danger/40 hover:text-danger disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-6">
            <EmptyState title="No divisions" hint="Create a division to get started." />
          </div>
        )}
      </section>
    </div>
  );
}
