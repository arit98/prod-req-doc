/**
 * Standalone database bootstrap & seeder CLI script.
 *
 * Usage:
 *   npx tsx --env-file=.env lib/db/run.ts
 *   # or: pnpm seed
 */
import { getReadyDb } from './bootstrap';

async function main() {
  await getReadyDb();
  console.log('[db] bootstrap & seed complete');
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[db] seed failed:', err);
    process.exit(1);
  });
