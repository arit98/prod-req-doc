'use client';

import { useCallback, useEffect, useState } from 'react';
import { StatusDot } from '@/components/ui/StatusChip';
import { Button, EmptyState } from '@/components/ui/primitives';
import { formatCents } from '@/lib/pricing/engine';
import type { PublicUser } from '@/lib/db/types';

interface AdminUserRow extends PublicUser {
  order_count: number;
  spend_cents: number;
  last_order_status: string | null;
}

interface UserFormState {
  fullName: string;
  email: string;
  password: string;
  company: string;
  phone: string;
  role: 'customer' | 'admin';
  isActive: boolean;
}

const EMPTY_FORM: UserFormState = {
  fullName: '',
  email: '',
  password: '',
  company: '',
  phone: '',
  role: 'customer',
  isActive: true,
};

/**
 * Admin user management: directory, create, edit, delete, suspend/restore and role changes.
 */
export function UsersAdmin() {
  const [users, setUsers] = useState<AdminUserRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);

  const [creating, setCreating] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUserRow | null>(null);
  const [form, setForm] = useState<UserFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    void (async () => {
      const res = await fetch('/api/admin/users');
      const data = (await res.json().catch(() => ({}))) as { users?: AdminUserRow[]; error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Could not load the user directory.');
        return;
      }
      setUsers(data.users ?? []);
      setError(null);
    })();
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function openCreate() {
    setEditingUser(null);
    setForm(EMPTY_FORM);
    setCreating(true);
    setError(null);
  }

  function openEdit(user: AdminUserRow) {
    setCreating(false);
    setEditingUser(user);
    setForm({
      fullName: user.full_name,
      email: user.email,
      password: '',
      company: user.company ?? '',
      phone: user.phone ?? '',
      role: user.role,
      isActive: user.is_active,
    });
    setError(null);
  }

  function closeForm() {
    setCreating(false);
    setEditingUser(null);
    setForm(EMPTY_FORM);
  }

  async function submitForm(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const isEdit = Boolean(editingUser);
      const payload = isEdit
        ? {
            userId: editingUser!.id,
            fullName: form.fullName,
            email: form.email,
            company: form.company || null,
            phone: form.phone || null,
            role: form.role,
            isActive: form.isActive,
            ...(form.password ? { password: form.password } : {}),
          }
        : {
            fullName: form.fullName,
            email: form.email,
            password: form.password,
            company: form.company || null,
            phone: form.phone || null,
            role: form.role,
            isActive: form.isActive,
          };

      const res = await fetch('/api/admin/users', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; details?: string[] };
      if (!res.ok) {
        setError(data.details?.[0] ?? data.error ?? 'Could not save user.');
        return;
      }

      closeForm();
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function toggle(user: AdminUserRow) {
    const nextActive = !user.is_active;
    setActingId(user.id);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ userId: user.id, isActive: nextActive }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Could not update that user.');
        return;
      }
      setError(null);
      await load();
    } finally {
      setActingId(null);
    }
  }

  async function remove(user: AdminUserRow) {
    if (!window.confirm(`Delete ${user.full_name} (${user.email})? This cannot be undone.`)) {
      return;
    }
    setActingId(user.id);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ userId: user.id }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Could not delete that user.');
        return;
      }
      if (editingUser?.id === user.id) closeForm();
      setError(null);
      await load();
    } finally {
      setActingId(null);
    }
  }

  if (!users && error) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12">
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      </div>
    );
  }
  if (!users) {
    return <div className="mx-auto max-w-6xl px-4 py-12 font-mono text-xs text-paper/50">Loading users…</div>;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <p className="mono-label text-signal">Internal console</p>
          <h1 className="display text-3xl text-paper">Users</h1>
        </div>
        <div className="flex items-center gap-4">
          <span className="mono-label text-paper/45">{users.length} accounts</span>
          <Button type="button" onClick={openCreate}>
            + New user
          </Button>
        </div>
      </header>

      {error ? (
        <div className="mt-4 border border-danger/40 bg-danger/10 p-3 text-sm text-danger" role="alert">
          {error}
        </div>
      ) : null}

      {creating || editingUser ? (
        <form onSubmit={submitForm} className="panel reg-mark mt-6 p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="display text-xl text-paper">
              {editingUser ? `Edit ${editingUser.full_name}` : 'Create user'}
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
              <span className="mono-label block text-paper/55">Full name</span>
              <input
                className="field mt-1.5"
                value={form.fullName}
                onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
                required
                minLength={2}
              />
            </label>

            <label className="block">
              <span className="mono-label block text-paper/55">Email</span>
              <input
                className="field mt-1.5 font-mono"
                type="email"
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                required
              />
            </label>

            <label className="block">
              <span className="mono-label block text-paper/55">
                {editingUser ? 'New password (leave blank to keep)' : 'Password (min 8 chars)'}
              </span>
              <input
                className="field mt-1.5 font-mono"
                type="password"
                value={form.password}
                onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                required={!editingUser}
                minLength={form.password ? 8 : undefined}
              />
            </label>

            <label className="block">
              <span className="mono-label block text-paper/55">Role</span>
              <select
                className="field mt-1.5 font-mono"
                value={form.role}
                onChange={(e) =>
                  setForm((p) => ({ ...p, role: e.target.value as 'customer' | 'admin' }))
                }
              >
                <option value="customer">customer</option>
                <option value="admin">admin</option>
              </select>
            </label>

            <label className="block">
              <span className="mono-label block text-paper/55">Company</span>
              <input
                className="field mt-1.5"
                value={form.company}
                onChange={(e) => setForm((p) => ({ ...p, company: e.target.value }))}
              />
            </label>

            <label className="block">
              <span className="mono-label block text-paper/55">Phone</span>
              <input
                className="field mt-1.5 font-mono"
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
              />
            </label>
          </div>

          <label className="mt-4 flex items-center gap-2 font-mono text-xs text-paper/75">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
            />
            Active account
          </label>

          <div className="mt-5 flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={closeForm}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : editingUser ? 'Save changes' : 'Create user'}
            </Button>
          </div>
        </form>
      ) : null}

      <section className="panel mt-8">
        {users.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead>
                <tr className="border-b border-line text-paper/35">
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Orders</th>
                  <th className="px-4 py-3">Spend</th>
                  <th className="px-4 py-3">Last order</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-line-soft last:border-0 hover:bg-ink-3/40">
                    <td className="px-4 py-3">
                      <div className="text-paper/90">{u.full_name}</div>
                      <div className="text-paper/45">{u.email}</div>
                      {u.company ? <div className="text-paper/35">{u.company}</div> : null}
                    </td>
                    <td className="px-4 py-3">
                      <span className="mono-label border border-line px-1.5 py-0.5 text-paper/60">{u.role}</span>
                    </td>
                    <td className="px-4 py-3 text-paper/60">{u.order_count}</td>
                    <td className="px-4 py-3 text-paper tabular-nums">{format(u.spend_cents)}</td>
                    <td className="px-4 py-3">{u.last_order_status ? <StatusDot status={u.last_order_status} /> : <span className="text-paper/35">—</span>}</td>
                    <td className="px-4 py-3">
                      {u.is_active ? (
                        <span className="mono-label border border-ok/40 bg-ok/10 px-1.5 py-0.5 text-ok">active</span>
                      ) : (
                        <span className="mono-label border border-danger/40 bg-danger/10 px-1.5 py-0.5 text-danger">suspended</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={actingId === u.id}
                          onClick={() => openEdit(u)}
                          className="mono-label border border-line px-2 py-1 text-paper/70 hover:border-paper/40 hover:text-paper disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={actingId === u.id}
                          onClick={() => void toggle(u)}
                          className="mono-label border border-line px-2 py-1 text-paper/60 hover:border-paper/40 hover:text-paper disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {u.is_active ? 'Suspend' : 'Restore'}
                        </button>
                        <button
                          type="button"
                          disabled={actingId === u.id}
                          onClick={() => void remove(u)}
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
            <EmptyState title="No users" hint="Customer accounts will appear here." />
          </div>
        )}
      </section>
    </div>
  );
}

function format(cents: number): string {
  return formatCents(cents);
}
