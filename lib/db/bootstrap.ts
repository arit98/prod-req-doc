/**
 * Database bootstrap: applies the schema on first run and seeds demo data.
 *
 * Local development therefore works straight out of the box — clone, `pnpm dev`,
 * and there is a populated store with test credentials. Against Supabase you
 * apply `SCHEMA_SQL` once (see DEPLOYMENT.md) and this becomes a no-op.
 */

import { SCHEMA_SQL } from './schema';
import { getDb, type Db } from './client';
import { seedIfEmpty } from './seed';

/** Error codes/messages that simply mean "already there". */
const IGNORABLE = /already exists|duplicate (table|object|column|schema)|42P07|42710|42701|42P06/i;

async function applySchema(db: Db): Promise<void> {
  const { rows } = await db.query<{ exists: string | null }>(
    `select to_regclass('public.users') as exists`,
  );
  if (rows[0]?.exists) {
    // Idempotent column/table additions for existing local databases.
    await db.query(
      `alter table users add column if not exists email_verified boolean not null default false`,
    );
    await db.query(`
      create table if not exists email_verification_tokens (
        id          uuid primary key default gen_random_uuid(),
        user_id     uuid not null references users(id) on delete cascade,
        token_hash  text not null unique,
        expires_at  timestamptz not null,
        created_at  timestamptz not null default now()
      )
    `);
    await db.query(
      `create index if not exists email_verification_user_idx on email_verification_tokens(user_id)`,
    );
    await db.query(`
      create table if not exists password_reset_tokens (
        id          uuid primary key default gen_random_uuid(),
        user_id     uuid not null references users(id) on delete cascade,
        token_hash  text not null unique,
        expires_at  timestamptz not null,
        created_at  timestamptz not null default now()
      )
    `);
    await db.query(
      `create index if not exists password_reset_user_idx on password_reset_tokens(user_id)`,
    );
    await db.query(`
      create table if not exists divisions (
        id             text primary key,
        name           text not null,
        short          text not null,
        tagline        text not null default '',
        description    text not null default '',
        accent         text not null default '#FF5C1A',
        process        text not null default '',
        lead_time_days integer not null default 3,
        is_active      boolean not null default true,
        sort_order     integer not null default 0,
        created_at     timestamptz not null default now(),
        updated_at     timestamptz not null default now()
      )
    `);
    await db.query(`
      create table if not exists products (
        id          text primary key,
        slug        text not null unique,
        division    text not null,
        name        text not null,
        tagline     text not null default '',
        description text not null default '',
        highlights  jsonb not null default '[]'::jsonb,
        sizing      jsonb not null default '{}'::jsonb,
        params      jsonb not null default '[]'::jsonb,
        pricing     jsonb not null default '{}'::jsonb,
        definition  jsonb not null default '{}'::jsonb,
        is_active   boolean not null default true,
        sort_order  integer not null default 0,
        created_at  timestamptz not null default now(),
        updated_at  timestamptz not null default now()
      )
    `);
    await db.query(
      `create index if not exists products_division_idx on products(division, is_active, sort_order)`,
    );
    await db.query(
      `create index if not exists products_slug_idx on products(slug)`,
    );
    return;
  }

  console.log('[db] applying schema …');
  // Statement-by-statement so a partial/aborted previous run can be resumed.
  for (const statement of SCHEMA_SQL.split(';')) {
    const sql = statement.trim();
    if (!sql) continue;
    try {
      await db.query(sql);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (!IGNORABLE.test(message)) throw err;
    }
  }
  console.log('[db] schema ready');
}

let ready: Promise<Db> | undefined;

/**
 * Returns a database handle with schema + seed guarantees.
 * Cached on `globalThis` so Next.js HMR does not re-open PGlite every edit.
 */
export function getReadyDb(): Promise<Db> {
  if (!ready) {
    ready = (async () => {
      const db = await getDb();
      await applySchema(db);
      await seedIfEmpty(db);
      return db;
    })().catch((err) => {
      ready = undefined; // let the next request retry
      throw err;
    });
  }
  return ready;
}
