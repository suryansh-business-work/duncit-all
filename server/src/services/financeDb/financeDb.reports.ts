import type { Pool, QueryResultRow } from 'pg';
import { logs } from '@observability/log';
import { financeDb, financeDbConfigured } from './financeDb.client';

/** How long PostgreSQL is not asked again about these collections after it failed or said it is not its turn. */
const QUIET_MS = 10_000;
const quietUntil = new Map<string, number>();
/** How long it is taken for granted that it is ready, once it said so. */
const READY_MS = 1_000;
const readyUntil = new Map<string, number>();

/** Ask PostgreSQL again at once. For tests. */
export function askForReportsAgain(): void {
  quietUntil.clear();
  readyUntil.clear();
}

/** What has to be on: `reports` for all of them, and `records` for what must have the latest writes. */
export type Needs = readonly ('reports' | 'records')[];

/** The switches are on, and each of these collections has been copied whole and checked within two days, with no record left out. */
const READY = `
  SELECT (SELECT count(*) FROM finance.write_switch WHERE flow = ANY ($2) AND together AND (decides OR flow <> 'reports')) AS switched_on,
         (SELECT count(*) FROM finance.copy_state c
          WHERE collection = ANY ($1) AND NOT needs_copy AND last_full_copy_at > now() - interval '2 days'
            AND NOT EXISTS (SELECT FROM finance.migration_exception e WHERE e.collection = c.collection AND resolved_at IS NULL AND problem LIKE 'PostgreSQL refused%')) AS copied`;

/** What `work` reads from PostgreSQL about these collections, or null when MongoDB is to be asked. */
export async function askPostgres<Answer>(collections: readonly string[], needs: Needs, work: () => Promise<Answer>, db: Pool = financeDb()): Promise<Answer | null> {
  const about = [...collections, ...needs].join(' ');
  if (!financeDbConfigured() || Date.now() < (quietUntil.get(about) ?? 0)) return null;
  try {
    if (Date.now() < (readyUntil.get(about) ?? 0)) return await work();
    const { rows } = await db.query<{ switched_on: number; copied: number }>(READY, [collections, needs]);
    if (rows[0].switched_on === needs.length && rows[0].copied === collections.length) {
      readyUntil.set(about, Date.now() + READY_MS);
      return await work();
    }
  } catch (error) {
    logs.server.warn('financeDb', 'report', { error, collections: about, msg: 'PostgreSQL did not answer a report; MongoDB does' });
  }
  readyUntil.delete(about);
  quietUntil.set(about, Date.now() + QUIET_MS);
  return null;
}

/**
 * The rows PostgreSQL answers a report with, or null when MongoDB is to be asked:
 * the switch is off, the copy of one of these collections is not whole, or
 * PostgreSQL does not answer. For totals and reports only, never inside a
 * payment: a record written a moment ago may not be in it yet.
 */
export async function reportFromPostgres<Row extends QueryResultRow>(collections: readonly string[], sql: string, values: readonly unknown[]): Promise<Row[] | null> {
  return askPostgres(collections, ['reports'], async () => (await financeDb().query<Row>(sql, [...values])).rows);
}

/** The rows of a report from PostgreSQL, or from MongoDB when PostgreSQL is not to answer. */
export async function reportRows<Row extends QueryResultRow>(
  collections: readonly string[],
  sql: string,
  values: readonly unknown[],
  inMongo: () => Promise<Row[]>
): Promise<Row[]> {
  return (await reportFromPostgres<Row>(collections, sql, values)) ?? inMongo();
}
