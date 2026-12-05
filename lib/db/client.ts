/**
 * Database driver abstraction.
 *
 * One SQL dialect, two interchangeable backends chosen by environment:
 *
 *   DATABASE_URL set        → hosted PostgreSQL (Supabase / Neon / RDS …) via `pg`
 *   DATABASE_URL unset      → embedded PGlite (real Postgres compiled to WASM)
 *                              with a file-backed data dir, for zero-config dev
 *
 * Both backends expose the same `Db` surface, so application code never has to
 * know which one it is talking to. Swapping local → Supabase is a env-var change,
 * not a code change.
 */

import path from 'node:path';
import { mkdirSync } from 'node:fs';

export interface QueryResultLike<T> {
  rows: T[];
}

export interface Db {
  query<T = Record<string, unknown>>(
    text: string,
    params?: readonly unknown[],
  ): Promise<QueryResultLike<T>>;
  /** Runs `fn` inside a transaction, committing on resolve and rolling back on throw. */
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
}

/* -------------------------------------------------------------------------- */
/* Hosted Postgres                                                            */
/* -------------------------------------------------------------------------- */

async function createNetworkDb(connectionString: string): Promise<Db> {
  const { Pool } = await import('pg');
  const pool = new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

  // Surface connection errors instead of leaving requests hanging.
  pool.on('error', (err) => {
    console.error('[db] idle client error:', err.message);
  });

  const query = async <T>(text: string, params?: readonly unknown[]) => {
    const res = await pool.query(text, params as unknown[]);
    return { rows: res.rows as T[] };
  };

  return {
    query,
    transaction: async <T>(fn: (tx: Db) => Promise<T>) => {
      const client = await pool.connect();
      const tx: Db = {
        query: async <R>(text: string, params?: readonly unknown[]) => {
          const res = await client.query(text, params as unknown[]);
          return { rows: res.rows as R[] };
        },
        transaction: async (inner) => inner(tx),
      };
      try {
        await client.query('BEGIN');
        const out = await fn(tx);
        await client.query('COMMIT');
        return out;
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch {
          /* connection already broken; the original error matters more */
        }
        throw err;
      } finally {
        client.release();
      }
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Embedded PGlite (local development)                                        */
/* -------------------------------------------------------------------------- */

async function createLocalDb(): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  const dataDir =
    process.env.PGLITE_DATA_DIR ?? path.join(process.cwd(), '.data', 'pglite');
  // PGlite expects its data dir to exist before opening — create it (and any
  // missing parents) on first boot; the dir is git-ignored, so local state stays
  // out of source control.
  mkdirSync(dataDir, { recursive: true });
  const pg = new PGlite({ dataDir });
  await pg.waitReady;

  const query = async <T>(text: string, params?: readonly unknown[]) => {
    const res = await pg.query(text, (params ?? []) as unknown[]);
    return { rows: res.rows as T[] };
  };

  // PGlite multiplexes a single connection, so overlapping transactions must be
  // serialised. This tiny mutex keeps BEGIN/COMMIT pairs strictly nested.
  let queue: Promise<unknown> = Promise.resolve();
  const withLock = async <T>(fn: () => Promise<T>): Promise<T> => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => undefined);
    return run;
  };

  return {
    query,
    transaction: (fn) =>
      withLock(() =>
        pg.transaction((tx) =>
          fn({
            query: async <R>(text: string, params?: readonly unknown[]) => {
              const res = await tx.query(text, (params ?? []) as unknown[]);
              return { rows: res.rows as R[] };
            },
            transaction: async (inner) => inner(tx as unknown as Db),
          }),
        ),
      ),
  };
}

/* -------------------------------------------------------------------------- */
/* Factory + singleton                                                        */
/* -------------------------------------------------------------------------- */

const store = globalThis as typeof globalThis & { __digitalHeroesDb?: Promise<Db> };

async function createDb(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) return createNetworkDb(url);

  // A production build with no DATABASE_URL is a misconfiguration, not a
  // fallback: fail loudly with an actionable message rather than booting an
  // ephemeral in-memory database that would silently lose every order.
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'DATABASE_URL is not set. Point it at your Supabase Postgres connection string ' +
        '(Supabase → Settings → Database → Connection string, "Transaction" pooler). ' +
        'See DEPLOYMENT.md §3.',
    );
  }
  return createLocalDb();
}

/** Returns the process-wide database handle, creating it on first use. */
export function getDb(): Promise<Db> {
  if (!store.__digitalHeroesDb) {
    store.__digitalHeroesDb = createDb().catch((err) => {
      // Allow a later request to retry instead of caching the failure forever.
      store.__digitalHeroesDb = undefined;
      throw err;
    });
  }
  return store.__digitalHeroesDb;
}

/** Which backend is active — surfaced in the admin console for diagnostics. */
export function describeBackend(): 'supabase' | 'postgres' | 'local-pglite' {
  if (!process.env.DATABASE_URL) return 'local-pglite';
  return process.env.DATABASE_URL.includes('supabase') ? 'supabase' : 'postgres';
}
