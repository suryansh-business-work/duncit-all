import type { QueryResultRow } from 'pg';
import { logs } from '@observability/log';
import { financeDb, financeDbConfigured } from './financeDb.client';

/** How long PostgreSQL is not asked again after it failed or said it is not its turn. */
const QUIET_MS = 10_000;
let quietUntil = 0;

/** Ask PostgreSQL again at once. For tests. */
export function askForReportsAgain(): void {
  quietUntil = 0;
}

/** The switch is on, and each of these collections has been copied whole and checked within two days. */
const READY = `
  SELECT decides, (SELECT count(*) FROM finance.copy_state
                   WHERE collection = ANY ($1) AND NOT needs_copy AND last_full_copy_at > now() - interval '2 days') AS copied
  FROM finance.write_switch WHERE flow = 'reports'`;

/**
 * The rows PostgreSQL answers a report with, or null when MongoDB is to be asked:
 * the switch is off, the copy of one of these collections is not whole, or
 * PostgreSQL does not answer. For totals and reports only, never inside a
 * payment: a record written a moment ago may not be in it yet.
 */
export async function reportFromPostgres<Row extends QueryResultRow>(collections: readonly string[], sql: string, values: readonly unknown[]): Promise<Row[] | null> {
  if (!financeDbConfigured() || Date.now() < quietUntil) return null;
  try {
    const { rows: ready } = await financeDb().query<{ decides: boolean; copied: number }>(READY, [collections]);
    if (ready[0]?.decides && ready[0].copied === collections.length) return (await financeDb().query<Row>(sql, [...values])).rows;
  } catch (error) {
    logs.server.warn('financeDb', 'report', { error, msg: 'PostgreSQL did not answer a report; MongoDB does' });
  }
  quietUntil = Date.now() + QUIET_MS;
  return null;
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
