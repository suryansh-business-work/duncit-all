import mongoose from 'mongoose';
import { logs } from '@observability/log';
import { toPaise } from '@utils/money';
import { financeDb } from './financeDb.client';
import { COPY_SOURCES } from './financeDb.sources';
import type { CopySource } from './financeDb.table';

/**
 * The proof that both databases say the same. Each side is asked by itself, in
 * its own language: how many records, what every amount adds up to, whether each
 * balance equals its movements. The answers are kept in `finance.migration_check`.
 */
interface Check {
  name: string;
  expected: number;
  found: number;
}

/** A check that failed is made again sooner: a record may just have been on its way. */
const DUE = `SELECT count(*) = 0 OR bool_or(checked_at < now() - CASE WHEN ok THEN interval '1 day' ELSE interval '10 minutes' END) AS due
  FROM finance.migration_check`;

/** The amounts of a table that has one row for every record, read straight from it. */
function amountsOf({ tables: [table] }: CopySource): [column: string, path: string, kind: string][] {
  if (table.rows) return [];
  return Object.entries(table.columns)
    .filter(([column, [kind, path]]) => (kind === 'paise' || column.endsWith('_paise')) && !path.startsWith('made.'))
    .map(([column, [kind, path]]) => [column, path, kind]);
}

/** One collection against its tables. */
async function checkSource(source: CopySource): Promise<Check[]> {
  const { db } = mongoose.connection;
  if (!db) throw new Error('MongoDB is not connected');
  const amounts = amountsOf(source);
  const [mongo] = await db
    .collection(source.collection)
    .aggregate<Record<string, number>>([
      { $group: { _id: null, records: { $sum: 1 }, ...Object.fromEntries(amounts.map(([column, path]) => [column, { $sum: `$${path}` }])) } },
    ])
    .toArray();
  const { rows: copied } = await financeDb().query<{ records: number }>('SELECT count(*) AS records FROM restricted.source_document WHERE collection = $1', [
    source.collection,
  ]);
  const checks: Check[] = [{ name: `${source.collection}: records`, expected: mongo?.records ?? 0, found: copied[0].records }];
  if (amounts.length === 0) return checks;
  const [table] = source.tables;
  const { rows: sums } = await financeDb().query<Record<string, string>>(
    `SELECT ${amounts.map(([column]) => `coalesce(sum("${column}"), 0)::text AS "${column}"`).join(', ')} FROM ${table.name}
     WHERE ${table.parent} IN (SELECT id FROM restricted.source_document WHERE collection = $1)`,
    [source.collection]
  );
  for (const [column, , kind] of amounts) {
    const total = mongo?.[column] ?? 0;
    checks.push({ name: `${source.collection}: total of ${column}`, expected: kind === 'paise' ? toPaise(total) : total, found: Number(sums[0][column]) });
  }
  return checks;
}

/** What PostgreSQL can prove about its own books. */
async function checkLedger(): Promise<Check[]> {
  const { rows } = await financeDb().query<{ balances: number; releases: number; entries: number; open: number; broken: number }>(
    `SELECT (SELECT count(*) FROM finance.balance_check WHERE NOT ok) AS balances,
            (SELECT count(*) FROM finance.release_check WHERE NOT ok) AS releases,
            (SELECT count(*) FROM finance.trial_balance WHERE total_minor <> 0) AS entries,
            (SELECT count(*) FROM finance.migration_exception WHERE resolved_at IS NULL) AS open,
            (SELECT count(*) FROM finance.broken_rule) AS broken`
  );
  return [
    { name: 'ledger: balances that differ from their movements', expected: 0, found: rows[0].balances },
    { name: 'ledger: releases that differ from what reached the wallet', expected: 0, found: rows[0].releases },
    { name: 'ledger: currencies that do not add up to zero', expected: 0, found: rows[0].entries },
    { name: 'copy: values that did not fit', expected: 0, found: rows[0].open },
    { name: 'rules: records that break a rule of money', expected: 0, found: rows[0].broken },
  ];
}

/** Make every check and keep the answers. Returns those that failed. */
export async function checkFinanceDb(): Promise<Check[]> {
  const checks = await checkLedger();
  for (const source of COPY_SOURCES) checks.push(...(await checkSource(source)));
  await financeDb().query(
    `INSERT INTO finance.migration_check AS saved (name, expected, found, failing_since)
     SELECT name, expected, found, CASE WHEN expected <> found THEN now() END FROM jsonb_to_recordset($1::jsonb) AS fresh (name text, expected bigint, found bigint)
     ON CONFLICT (name) DO UPDATE SET expected = EXCLUDED.expected, found = EXCLUDED.found, checked_at = now(),
       failing_since = CASE WHEN EXCLUDED.failing_since IS NOT NULL THEN coalesce(saved.failing_since, now()) END`,
    [JSON.stringify(checks)]
  );
  const failed = checks.filter(({ expected, found }) => expected !== found);
  const report = { checks: checks.length, failed: failed.map(({ name }) => name).join('; ') };
  if (failed.length > 0) logs.server.warn('financeDb', 'check', { ...report, msg: 'PostgreSQL and MongoDB do not agree' });
  else logs.server.info('financeDb', 'check', report);
  return failed;
}

/** Check once a day, and soon again after a check that failed. */
export async function checkWhatIsDue(keepGoing: () => boolean): Promise<void> {
  const { rows } = await financeDb().query<{ due: boolean }>(DUE);
  if (rows[0].due && keepGoing()) await checkFinanceDb();
}
