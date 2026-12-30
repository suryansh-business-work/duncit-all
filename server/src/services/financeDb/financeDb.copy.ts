import { createHash } from 'node:crypto';
import mongoose, { Types, type ClientSession } from 'mongoose';
import type { ClientBase, PoolClient } from 'pg';
import { logs } from '@observability/log';
import { asFinanceDbOwner, financeDb, inFinanceTransaction } from './financeDb.client';
import { SQL_TYPE, readColumn } from './financeDb.columns';
import type { CopySource, CopyTable, MongoRecord } from './financeDb.table';

/** Records read and written together. Few enough that a payment waiting for them hardly notices. */
const BATCH = 50;
/** Copies of one collection take turns, wherever they run. */
const COPY_LOCK = 7_301_002;
/** And so do two writers of one record. */
const RECORD_LOCK = 7_301_003;
/** How long the copy only goes when no payment is writing, and how soon it looks again. */
const STEP_ASIDE_MS = 2_000;
const LOOK_AGAIN_MS = 20;
/** After that it queues, and payments behind it: never for longer than this at a time. */
const QUEUE_MS = 200;
/** PostgreSQL's code for a lock that was not given in time. */
const NOT_IN_TIME = '55P03';
/** The kinds of PostgreSQL error that are about the row itself: bad data, a broken rule, the same row twice. */
const ABOUT_THE_ROW = new Set(['22', '23', '21']);

const { EJSON } = mongoose.mongo.BSON;

interface Problem {
  record_id: string;
  field: string;
  problem: string;
}

/** What one table receives from a batch, and how many rows its records should have there. */
interface TableRows {
  table: CopyTable;
  rows: Record<string, unknown>[];
}

interface Prepared {
  ids: string[];
  originals: { id: string; doc: string; hash: string }[];
  tables: TableRows[];
  problems: Problem[];
}

export interface CopyResult {
  /** Rows that were not there yet or were different. */
  changed: number;
  /** Records of which PostgreSQL has rows MongoDB no longer has. */
  stale: string[];
  /** Records PostgreSQL did not take, with the rule each broke. */
  refused: string[];
}

/** The rows a record makes in a table, with what is worked out about each beside it. */
const rowsOf = ({ rows, made }: CopyTable, record: MongoRecord): MongoRecord[] =>
  (rows?.(record) ?? [record]).map((row) => (made ? { ...row, made: made(row) } : row));

const add = (total: CopyResult, one: CopyResult) => {
  total.changed += one.changed;
  total.stale.push(...one.stale);
  total.refused.push(...one.refused);
};

/** A record as it is kept word for word, and the mark by which two of them are known to be the same. */
function originalOf(record: MongoRecord): Prepared['originals'][number] {
  const doc = EJSON.stringify(record, { relaxed: false });
  return { id: String(record._id), doc, hash: createHash('sha256').update(doc).digest('hex') };
}

function prepare(source: CopySource, records: readonly MongoRecord[]): Prepared {
  const problems = new Map<string, Problem>();
  const note = (record_id: string, field: string, problem: string) => problems.set(`${record_id} ${field}`, { record_id, field, problem });
  const tables = source.tables.map((table) => ({
    table,
    rows: records.flatMap((record) =>
      rowsOf(table, record).map((raw) => {
        const row: Record<string, unknown> = {};
        for (const [name, column] of Object.entries(table.columns)) {
          const read = readColumn(raw, column);
          row[name] = read.value;
          if (read.problem) note(String(record._id), `${table.name}.${name}`, read.problem);
        }
        return row;
      })
    ),
  }));
  const originals = records.map(originalOf);
  return { ids: originals.map(({ id }) => id), originals, tables, problems: [...problems.values()] };
}

/** A statement PostgreSQL reads and plans once per connection, and then knows by name. */
const prepared = (text: string) => ({ name: createHash('sha256').update(text).digest('hex').slice(0, 32), text });

const upserts = new WeakMap<CopyTable, ReturnType<typeof prepared>>();

/** Add what is missing and update what differs, in one statement whatever the number of rows. */
function upsertOf(table: CopyTable): ReturnType<typeof prepared> {
  const known = upserts.get(table) ?? prepared(upsertSql(table));
  upserts.set(table, known);
  return known;
}

function upsertSql({ name, key, columns }: CopyTable): string {
  const names = Object.keys(columns);
  const others = names.filter((column) => !key.includes(column));
  const list = (prefix: string, of = others) => of.map((column) => `${prefix}"${column}"`).join(', ');
  return `INSERT INTO ${name} AS saved (${list('', names)})
    SELECT ${list('', names)} FROM jsonb_to_recordset($1::jsonb) AS fresh (${names.map((column) => `"${column}" ${SQL_TYPE[columns[column][0]]}`).join(', ')})
    ON CONFLICT (${list('', [...key])}) DO UPDATE SET ${others.map((column) => `"${column}" = EXCLUDED."${column}"`).join(', ')}
    WHERE (${list('saved.')}) IS DISTINCT FROM (${list('EXCLUDED.')})`;
}

const KEEP_ORIGINALS = prepared(`INSERT INTO restricted.source_document AS saved (collection, id, doc, hash)
     SELECT $1, id, doc::json, hash FROM jsonb_to_recordset($2::jsonb) AS fresh (id text, doc text, hash text)
     ON CONFLICT (collection, id) DO UPDATE SET doc = EXCLUDED.doc, hash = EXCLUDED.hash, copied_at = now()
     WHERE saved.hash <> EXCLUDED.hash`);

/**
 * Who is writing. The copy also finds rows that are too many and settles problems
 * that are over. A payment does not wait for that: the copy that follows does it.
 */
type Writer = 'copy' | 'payment';

async function writeRows(db: PoolClient, batch: Prepared, collection: string, writer: Writer): Promise<CopyResult> {
  const originals = await db.query({ ...KEEP_ORIGINALS, values: [collection, JSON.stringify(batch.originals)] });
  const result: CopyResult = { changed: Number(originals.rowCount), stale: [], refused: [] };
  for (const { table, rows } of batch.tables) {
    if (rows.length > 0) result.changed += Number((await db.query({ ...upsertOf(table), values: [JSON.stringify(rows)] })).rowCount);
    if (writer === 'payment') continue;
    const { rows: found } = await db.query<{ id: string; count: number }>(
      `SELECT ${table.parent} AS id, count(*) FROM ${table.name} WHERE ${table.parent} = ANY ($1) GROUP BY 1`,
      [batch.ids]
    );
    const made = new Map<unknown, number>();
    for (const row of rows) made.set(row[table.parent], (made.get(row[table.parent]) ?? 0) + 1);
    result.stale.push(...found.filter(({ id, count }) => count > (made.get(id) ?? 0)).map(({ id }) => id));
  }
  return result;
}

async function writeProblems(db: PoolClient, collection: string, ids: readonly string[], problems: readonly Problem[]): Promise<void> {
  await db.query('UPDATE finance.migration_exception SET resolved_at = now() WHERE collection = $1 AND record_id = ANY ($2) AND resolved_at IS NULL', [
    collection,
    ids,
  ]);
  if (problems.length === 0) return;
  await db.query(
    `INSERT INTO finance.migration_exception AS saved (collection, record_id, field, problem)
     SELECT $1, record_id, field, problem FROM jsonb_to_recordset($2::jsonb) AS fresh (record_id text, field text, problem text)
     ON CONFLICT (collection, record_id, field) DO UPDATE SET problem = EXCLUDED.problem, last_seen_at = now(), resolved_at = NULL`,
    [collection, JSON.stringify(problems)]
  );
}

/** Why PostgreSQL refused a row: the rule it broke, never the row. */
function refusal(error: unknown): Pick<Problem, 'field' | 'problem'> | null {
  const { code, table, column, constraint } = error as { code?: string; table?: string; column?: string; constraint?: string };
  // Anything that is not about the row itself (a lost connection, a lock) is tried again, not written down.
  if (!code || !ABOUT_THE_ROW.has(code.slice(0, 2))) return null;
  return { field: [table, column ?? constraint].filter(Boolean).join('.') || 'record', problem: `PostgreSQL refused the record (${code})` };
}

const inSavepoint = async <T>(db: ClientBase, work: () => Promise<T>): Promise<T> => {
  await db.query('SAVEPOINT attempt');
  try {
    const result = await work();
    await db.query('RELEASE SAVEPOINT attempt');
    return result;
  } catch (error) {
    // On a lost connection this fails too: the first error says why, and whatever is asked next fails as well.
    await db.query('ROLLBACK TO SAVEPOINT attempt').catch(() => undefined);
    throw error;
  }
};

/**
 * Write a batch of records. When PostgreSQL refuses it, they are written one by
 * one, so a single bad record is reported by itself and keeps nothing else back.
 */
async function writeRecords(db: PoolClient, source: CopySource, records: readonly MongoRecord[], writer: Writer = 'copy'): Promise<CopyResult> {
  const batch = prepare(source, records);
  try {
    const result = await inSavepoint(db, () => writeRows(db, batch, source.collection, writer));
    if (writer === 'copy' || batch.problems.length > 0) await writeProblems(db, source.collection, batch.ids, batch.problems);
    return result;
  } catch (error) {
    const reason = refusal(error);
    if (!reason) throw error;
    if (records.length === 1) {
      await writeProblems(db, source.collection, batch.ids, [...batch.problems, { record_id: batch.ids[0], ...reason }]);
      return { changed: 0, stale: [], refused: [`${batch.ids[0]}.${reason.field}`] };
    }
  }
  const total: CopyResult = { changed: 0, stale: [], refused: [] };
  for (const record of records) add(total, await writeRecords(db, source, [record], writer));
  return total;
}

function mongoCollection(source: CopySource) {
  const { db } = mongoose.connection;
  if (!db) throw new Error('MongoDB is not connected');
  return db.collection(source.collection);
}

/**
 * Keep the copy of these collections waiting until this transaction has ended. It
 * reads MongoDB only after that, so it can never put an older balance over the one written here.
 */
export async function lockForWriting(db: PoolClient, collections: readonly string[]): Promise<void> {
  await db.query('SELECT pg_advisory_xact_lock_shared($1, hashtext(collection)) FROM unnest($2::text[]) AS collection', [COPY_LOCK, collections]);
}

/**
 * Two who write the same record here take turns. Whoever reads MongoDB after this
 * lock and writes before it is given back can never put an older record over a newer one.
 */
async function lockRecords(db: PoolClient, ids: readonly unknown[]): Promise<void> {
  const inOrder = ids.map(String).sort((a, b) => a.localeCompare(b));
  await db.query('SELECT pg_advisory_xact_lock($1, hashtext(id)) FROM unnest($2::text[]) AS id', [RECORD_LOCK, inOrder]);
}

/**
 * Copy records that were written outside a transaction, at once instead of when the copy comes by.
 * Answers what is wrong with them, if anything.
 */
export async function copyAlone(source: CopySource, ids: readonly unknown[]): Promise<string[]> {
  return inFinanceTransaction(async (db) => {
    await lockForWriting(db, [source.collection]);
    await lockRecords(db, ids);
    const records = await mongoCollection(source).find({ _id: { $in: ids as Types.ObjectId[] } }).toArray();
    const { refused } = await writeRecords(db, source, records, 'payment');
    return [...refused, ...(await brokenRules(db, ids.map(String)))];
  });
}

/**
 * Copy these records as the transaction that is writing them sees them, before it ends. Lock the collection for writing first.
 * Returns those PostgreSQL did not take.
 */
export async function copyFromTransaction(db: PoolClient, source: CopySource, ids: readonly unknown[], session: ClientSession): Promise<string[]> {
  await lockRecords(db, ids);
  const records = await mongoCollection(source).find({ _id: { $in: ids as Types.ObjectId[] } }, { session }).toArray();
  return (await writeRecords(db, source, records, 'payment')).refused;
}

const KEPT = prepared('SELECT id, hash FROM restricted.source_document WHERE collection = $1 AND id = ANY ($2)');

/**
 * Keep these records as the transaction that is writing them leaves them, when
 * PostgreSQL owns them. The change must have been made to the record PostgreSQL
 * has: what MongoDB had before this transaction is compared with it, while nobody
 * else can write either. Lock the collection for writing first.
 * Answers what is wrong, if anything.
 */
export async function keepFromTransaction(db: PoolClient, source: CopySource, ids: readonly unknown[], session: ClientSession): Promise<string[]> {
  await lockRecords(db, ids);
  const these = { _id: { $in: ids as Types.ObjectId[] } };
  const [before, after] = await Promise.all([
    mongoCollection(source).find(these, { readConcern: { level: 'majority' } }).toArray(),
    mongoCollection(source).find(these, { session }).toArray(),
  ]);
  const { rows } = await db.query<{ id: string; hash: string }>({ ...KEPT, values: [source.collection, ids.map(String)] });
  const kept = new Map(rows.map(({ id, hash }) => [id, hash]));
  const had = new Map(before.map(originalOf).map(({ id, hash }) => [id, hash]));
  const other = ids.map(String).find((id) => kept.get(id) !== had.get(id));
  if (other) return [`${other} was changed without PostgreSQL`];
  const there = new Set(after.map(({ _id }) => String(_id)));
  const gone = [...kept.keys()].filter((id) => !there.has(id));
  if (gone.length > 0) {
    const { rows: answer } = await db.query<{ removed: boolean }>('SELECT finance.remove_records($1, $2) AS removed', [source.collection, gone]);
    if (!answer[0].removed) return [`${gone[0]} may not be deleted`];
  }
  return (await writeRecords(db, source, after, 'payment')).refused;
}

const BROKEN_NOW = prepared('SELECT record_id, rule FROM finance.broken_rule WHERE at_once AND record_id = ANY ($1)');

/**
 * Which of these records break a rule of money now. Two refunds of one payment
 * wait for each other here, so that the second one sees the first.
 */
export async function brokenRules(db: PoolClient, ids: readonly string[]): Promise<string[]> {
  await db.query('SELECT FROM finance.payment WHERE id IN (SELECT payment_id FROM finance.gateway_refund WHERE id = ANY ($1)) ORDER BY id FOR UPDATE', [ids]);
  const { rows } = await db.query<{ record_id: string; rule: string }>({ ...BROKEN_NOW, values: [ids] });
  return rows.map(({ record_id, rule }) => `${record_id}: ${rule}`);
}

/**
 * Wait for the turn of the copy. Whoever merely queues for this lock already holds
 * up every payment that comes after, so the copy lets them go first, and queues
 * only when they leave it no gap.
 */
async function takeTurn(db: ClientBase, collection: string): Promise<void> {
  const queueFrom = Date.now() + STEP_ASIDE_MS;
  for (;;) {
    const { rows } = await db.query<{ ours: boolean }>('SELECT pg_try_advisory_xact_lock($1, hashtext($2)) AS ours', [COPY_LOCK, collection]);
    if (rows[0].ours || (Date.now() >= queueFrom && (await queueForTurn(db, collection)))) return;
    await new Promise((resolve) => setTimeout(resolve, LOOK_AGAIN_MS));
  }
}

/** Whether the turn came within `QUEUE_MS`. */
async function queueForTurn(db: ClientBase, collection: string): Promise<boolean> {
  try {
    await inSavepoint(db, async () => {
      await db.query(`SET LOCAL lock_timeout = ${QUEUE_MS}`);
      await db.query('SELECT pg_advisory_xact_lock($1, hashtext($2))', [COPY_LOCK, collection]);
      await db.query('SET LOCAL lock_timeout TO DEFAULT');
    });
    return true;
  } catch (error) {
    if ((error as { code?: string }).code !== NOT_IN_TIME) throw error;
    return false;
  }
}

/** One batch at a time per collection, read only once it is our turn: an older reading can then never overwrite a newer one. */
const inTurn = <T>(source: CopySource, work: (db: PoolClient) => Promise<T>): Promise<T> =>
  inFinanceTransaction(async (db) => {
    await takeTurn(db, source.collection);
    return work(db);
  });

/** Copy these records as they are now, and say which of them PostgreSQL has too much of. */
async function writeAsTheyAre(source: CopySource, ids: readonly unknown[]): Promise<CopyResult> {
  return inTurn(source, async (db) => {
    const records = await mongoCollection(source).find({ _id: { $in: ids as Types.ObjectId[] } }).toArray();
    const written = await writeRecords(db, source, records);
    const { rows: gone } = await db.query<{ id: string }>(
      'SELECT id FROM restricted.source_document WHERE collection = $1 AND id = ANY ($2) AND id <> ALL ($3)',
      [source.collection, ids.map(String), records.map(({ _id }) => String(_id))]
    );
    await db.query(
      `INSERT INTO finance.copy_state (collection, last_change_at) VALUES ($1, now())
       ON CONFLICT (collection) DO UPDATE SET last_change_at = now()`,
      [source.collection]
    );
    return { ...written, stale: [...written.stale, ...gone.map(({ id }) => id)] };
  });
}

/**
 * Take out all that was copied of these records. Only the owner role can: the
 * everyday one may never delete. The last table goes first, for its rows belong
 * to those of the one before it.
 */
async function removeRecords(source: CopySource, ids: readonly string[]): Promise<void> {
  await asFinanceDbOwner(async (db) => {
    await db.query('BEGIN');
    await takeTurn(db, source.collection);
    for (const { name, parent } of [...source.tables].reverse()) await db.query(`DELETE FROM ${name} WHERE ${parent} = ANY ($1)`, [ids]);
    await db.query('DELETE FROM restricted.source_document WHERE collection = $1 AND id = ANY ($2)', [source.collection, ids]);
    await db.query('DELETE FROM finance.migration_exception WHERE collection = $1 AND record_id = ANY ($2)', [source.collection, ids]);
    await db.query('COMMIT');
  });
}

/** Records with rows too many are taken out, then copied again when MongoDB still has them. */
async function putRight(source: CopySource, stale: readonly string[]): Promise<void> {
  const ids = [...new Set(stale)];
  if (ids.length === 0) return;
  await removeRecords(source, ids);
  await writeAsTheyAre(source, ids.map((id) => new Types.ObjectId(id)));
}

/** Make PostgreSQL say what MongoDB says now about these records. Returns the number of rows that were missing, different or too many. */
export async function copyRecords(source: CopySource, ids: readonly unknown[]): Promise<number> {
  let changed = 0;
  for (let start = 0; start < ids.length; start += BATCH) {
    const written = await writeAsTheyAre(source, ids.slice(start, start + BATCH));
    await putRight(source, written.stale);
    changed += written.changed + written.stale.length;
  }
  return changed;
}

/** Take out the records MongoDB no longer has. Returns how many. */
async function removeVanished(source: CopySource): Promise<number> {
  let after = '';
  let removed = 0;
  for (;;) {
    const { rows } = await financeDb().query<{ id: string }>(
      'SELECT id FROM restricted.source_document WHERE collection = $1 AND id > $2 ORDER BY id LIMIT $3',
      [source.collection, after, BATCH]
    );
    if (rows.length === 0) return removed;
    const ids = rows.map(({ id }) => id);
    const there = await mongoCollection(source)
      .find({ _id: { $in: ids.map((id) => new Types.ObjectId(id)) } }, { projection: { _id: 1 } })
      .toArray();
    const known = new Set(there.map(({ _id }) => String(_id)));
    const gone = ids.filter((id) => !known.has(id));
    if (gone.length > 0) await removeRecords(source, gone);
    removed += gone.length;
    after = ids[ids.length - 1];
  }
}

/**
 * Copy a whole collection, and check it: every record is read again and compared,
 * so this is also what finds a difference nobody noticed. Returns the number of
 * rows that were missing, different or too many.
 */
export async function copyCollection(source: CopySource, keepGoing: () => boolean = () => true): Promise<number> {
  let after: unknown = null;
  let records = 0;
  let changed = 0;
  while (keepGoing()) {
    const batch = await inTurn(source, async (db) => {
      const found = await mongoCollection(source)
        .find(after ? { _id: { $gt: after as Types.ObjectId } } : {})
        .sort({ _id: 1 })
        .limit(BATCH)
        .toArray();
      return { found, result: await writeRecords(db, source, found) };
    });
    await putRight(source, batch.result.stale);
    records += batch.found.length;
    changed += batch.result.changed + batch.result.stale.length;
    if (batch.found.length < BATCH) break;
    after = batch.found[batch.found.length - 1]._id;
  }
  if (!keepGoing()) return changed;
  changed += await removeVanished(source);
  await financeDb().query(
    `INSERT INTO finance.copy_state (collection, needs_copy, records, changed_in_last_copy, last_full_copy_at) VALUES ($1, false, $2, $3, now())
     ON CONFLICT (collection) DO UPDATE
     SET needs_copy = false, records = EXCLUDED.records, changed_in_last_copy = EXCLUDED.changed_in_last_copy, last_full_copy_at = now()`,
    [source.collection, records, changed]
  );
  logs.server.info('financeDb', 'copy', { collection: source.collection, records, changed });
  return changed;
}
