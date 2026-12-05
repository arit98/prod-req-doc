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
  if (rows[0]?.exists) return;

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
