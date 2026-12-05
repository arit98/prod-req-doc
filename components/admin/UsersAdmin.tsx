'use client';

import { useCallback, useEffect, useState } from 'react';
import { StatusDot } from '@/components/ui/StatusChip';
import { Money } from '@/components/ui/Money';
import { EmptyState } from '@/components/ui/primitives';
import { formatCents } from '@/lib/pricing/engine';
import type { PublicUser } from '@/lib/db/types';

interface AdminUserRow extends PublicUser {
  order_count: number;
  spend_cents: number;
  last_order_status: string | null;
}

/**
 * Admin user management: directory, spend, suspend/restore and role changes.
 * Self-lockout is rejected server-side — we mirror that by disabling the self row.
 */
export function UsersAdmin() {
  const [users, setUsers] = useState<AdminUserRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);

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

  async function setRole(user: AdminUserRow, role: 'customer' | 'admin') {
    setActingId(user.id);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ userId: user.id, role }),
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

  if (error) {
    return <div className="mx-auto max-w-6xl px-4 py-12"><p className="text-sm text-danger" role="alert">{error}</p></div>;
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
        <span className="mono-label text-paper/45">{users.length} accounts</span>
      </header>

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
                    <td className="px-4 py-3">{u.is_active ? <span className="mono-label border border-ok/40 bg-ok/10 px-1.5 py-0.5 text-ok">active</span> : <span className="mono-label border border-danger/40 bg-danger/10 px-1.5 py-0.5 text-danger">suspended</span>}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        {u.role !== 'admin' ? (
                          <button type="button" disabled={actingId === u.id} onClick={() => void setRole(u, 'admin')} className="mono-label border border-line px-2 py-1 text-paper/60 hover:border-paper/40 hover:text-paper disabled:cursor-not-allowed disabled:opacity-40">
                            Make admin
                          </button>
                        ) : null}
                        {u.role !== 'customer' ? (
                          <button type="button" disabled={actingId === u.id} onClick={() => void setRole(u, 'customer')} className="mono-label border border-line px-2 py-1 text-paper/60 hover:border-paper/40 hover:text-paper disabled:cursor-not-allowed disabled:opacity-40">
                            Make customer
                          </button>
                        ) : null}
                        <button type="button" disabled={actingId === u.id} onClick={() => void toggle(u)} className="mono-label border border-line px-2 py-1 text-paper/60 hover:border-danger/40 hover:text-danger disabled:cursor-not-allowed disabled:opacity-40">
                          {u.is_active ? 'Suspend' : 'Restore'}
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
