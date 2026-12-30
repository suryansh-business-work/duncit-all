import mongoose, { type Model, type Schema } from 'mongoose';
import { isCopied } from '@utils/copiedInTransaction';
import { financeDb, financeDbConfigured } from './financeDb.client';
import { askPostgres } from './financeDb.reports';
import type { CopySource } from './financeDb.table';
import { COPY_SOURCES, sharesItsTable } from './financeDb.sources';
import { writesArrived } from './financeDb.together';
import { Where, type Filter } from './financeDb.where';

const { EJSON } = mongoose.mongo.BSON;

export type Projection = Record<string, 0 | 1>;

export interface Page {
  sort: Record<string, 1 | -1>;
  skip: number;
  /** Null for all of them. */
  limit: number | null;
  /** Fields to leave out, or the only ones wanted. */
  projection?: Projection;
}

/** The copy of a model's records. */
export function sourceOf({ collection, schema }: Model<unknown>): CopySource | undefined {
  if (!schema || !isCopied(schema)) return undefined;
  return COPY_SOURCES.find((one) => one.collection === collection.name);
}

export interface Said {
  sql: string;
  values: unknown[];
}

/** One page of records as they were in MongoDB, and how many there are in all, in SQL. Null when it cannot be said. */
export function sayInSql(source: CopySource, schema: Schema, filter: Filter, { sort, skip, limit }: Page): { page: Said; count: Said } | null {
  const [main] = source.tables;
  // Where only some of the records make a row, the originals alone are searched.
  const everyOne = !main.rows;
  const where = new Where(everyOne ? main.columns : {}, schema);
  const rule = where.say(filter);
  const forCount = [...where.values];
  const order = where.order(sort);
  if (rule === null || order === null) return null;
  const originals = `restricted.source_document s ON s.collection = '${source.collection}' AND s.id`;
  const shared = sharesItsTable(source);
  const from = (parts: string) => {
    if (!everyOne) return `restricted.source_document s WHERE s.collection = '${source.collection}' AND ${rule}`;
    return `${main.name} t${shared || parts.includes('s.doc') ? ` JOIN ${originals} = t.id` : ''} WHERE ${rule}`;
  };
  const ids = `SELECT ${everyOne ? 't' : 's'}.id, row_number() OVER (ORDER BY ${order}) AS place FROM ${from(rule + order)} ORDER BY place LIMIT ${limit ?? 'ALL'} OFFSET ${skip}`;
  return {
    page: { sql: `SELECT s.doc::text AS doc FROM (${ids}) page JOIN ${originals} = page.id ORDER BY page.place`, values: where.values },
    count: { sql: `SELECT count(*) AS total FROM ${from(rule)}`, values: forCount },
  };
}

/** The records of a page, as MongoDB's driver would hand them over. */
export const recordsOf = (rows: readonly { doc: string }[]): Record<string, unknown>[] => rows.map(({ doc }) => EJSON.parse(doc) as Record<string, unknown>);

/** What a schema never hands out unless asked, such as the key to an order. */
const hiddenIn = (schema: Schema): Record<string, 0> =>
  Object.fromEntries(Object.entries(schema.paths).flatMap(([path, { options }]) => (options.select === false ? [[path, 0 as const]] : [])));

/**
 * One page of financial records and how many there are in all, from PostgreSQL, as
 * the same documents MongoDB would give. Null when MongoDB is to be asked: the
 * switch is off, the question cannot be said in SQL, PostgreSQL does not answer,
 * or something was just written that may not have arrived there.
 */
export async function pageFromPostgres<Doc>(model: unknown, filter: Filter, page: Page): Promise<{ docs: Doc[]; total: number } | null> {
  if (!financeDbConfigured()) return null;
  const Records = model as Model<unknown>;
  const source = sourceOf(Records);
  if (!source || !(await writesArrived())) return null;
  // MongoDB's own reading of the filter: an id given as text becomes an id.
  const said = sayInSql(source, Records.schema, Records.find().cast(Records, { ...filter }) as Filter, page);
  if (!said) return null;
  return askPostgres([source.collection], ['reports', 'records'], async () => {
    const [found, count] = await Promise.all([
      financeDb().query<{ doc: string }>(said.page.sql, said.page.values),
      financeDb().query<{ total: number }>(said.count.sql, said.count.values),
    ]);
    const { projection } = page;
    const shown = Object.values(projection ?? {}).includes(1) ? { _id: 1 as const, ...projection } : { ...hiddenIn(Records.schema), ...projection };
    return { docs: recordsOf(found.rows).map((record) => Records.hydrate(record, shown) as Doc), total: count.rows[0].total };
  });
}
