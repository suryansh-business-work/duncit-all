import { createHash } from 'node:crypto';
import { logs } from '@observability/log';
import { asFinanceDbOwner } from './financeDb.client';
import { FINANCE_DB_MIGRATIONS, type FinanceDbMigration } from './migrations';

/** Two servers starting together take turns, so a migration runs once. */
const MIGRATION_LOCK = 7_301_001;

const checksumOf = (migration: FinanceDbMigration): string => createHash('sha256').update(migration.sql).digest('hex');

/**
 * Bring the tables up to date: every migration not applied yet, in order, each
 * all-or-nothing. One that was applied may never be edited afterwards — the
 * database would no longer be what the code says it is — so that is refused.
 * Returns the names it applied.
 */
export async function migrateFinanceDb(migrations: readonly FinanceDbMigration[] = FINANCE_DB_MIGRATIONS): Promise<string[]> {
  return asFinanceDbOwner(async (db) => {
    await db.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK]);
    await db.query(`CREATE TABLE IF NOT EXISTS finance.schema_migration (
      name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())`);
    const { rows } = await db.query<{ name: string; checksum: string }>('SELECT name, checksum FROM finance.schema_migration');
    const applied = new Map(rows.map((row) => [row.name, row.checksum]));
    const done: string[] = [];
    for (const migration of migrations) {
      const checksum = checksumOf(migration);
      const before = applied.get(migration.name);
      if (before === checksum) continue;
      if (before) throw new Error(`Migration ${migration.name} was changed after it was applied. Add a new one instead.`);
      await db.query('BEGIN');
      try {
        await db.query(migration.sql);
        await db.query('INSERT INTO finance.schema_migration (name, checksum) VALUES ($1, $2)', [migration.name, checksum]);
        await db.query('COMMIT');
      } catch (error) {
        await db.query('ROLLBACK');
        throw error;
      }
      done.push(migration.name);
    }
    if (done.length > 0) logs.server.info('financeDb', 'migrate', { applied: done.join(', ') });
    return done;
  });
}
