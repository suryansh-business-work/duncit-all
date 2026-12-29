import mongoose, { type Model, type Schema } from 'mongoose';
import { isCopied } from '@utils/copiedInTransaction';
import { financeDb, financeDbConfigured } from './financeDb.client';
import { askPostgres } from './financeDb.reports';
import type { CopySource } from './financeDb.table';
import { COPY_SOURCES } from './financeDb.sources';
import { writesArrived } from './financeDb.together';
import { Where, type Filter } from './financeDb.where';

const { EJSON } = mongoose.mongo.BSON;

export interface Page {
  sort: Record<string, 1 | -1>;
  skip: number;
  limit: number;
  /** Fields to leave out, or the only ones wanted. */
  projection?: Record<string, 0 | 1>;
}

/** The copy of a model's records. */
function sourceOf({ collection, schema }: Model<unknown>): CopySource | undefined {
  if (!schema || !isCopied(schema)) return undefined;
  return COPY_SOURCES.find((one) => one.collection === collection.name);
}

/** What a schema never hands out unless asked, such as the key to an order. */
const hiddenIn = (schema: Schema): Record<string, 0> =>
  Object.fromEntries(Object.entries(schema.paths).flatMap(([path, { options }]) => (options.select === false ? [[path, 0 as const]] : [])));

/**
 * One page of financial records and how many there are in all, from PostgreSQL, as
 * the same documents MongoDB would give. Null when MongoDB is to be asked: the
 * switch is off, the question cannot be said in SQL, PostgreSQL does not answer,
 * or something was just written that may not have arrived there.
 */
export async function pageFromPostgres<Doc>(model: unknown, filter: Filter, { sort, skip, limit, projection }: Page): Promise<{ docs: Doc[]; total: number } | null> {
  if (!financeDbConfigured()) return null;
  const Records = model as Model<unknown>;
  const source = sourceOf(Records);
  if (!source || !(await writesArrived())) return null;
  const [main] = source.tables;
  // Where only some of the records make a row, the originals alone are searched.
  const everyOne = !main.rows;
  const where = new Where(everyOne ? main.columns : {}, Records.schema);
  // MongoDB's own reading of the filter: an id given as text becomes an id.
  const rule = where.say(Records.find().cast(Records, { ...filter }) as Filter);
  const forCount = [...where.values];
  const order = where.order(sort);
  if (rule === null || order === null) return null;
  const originals = `restricted.source_document s ON s.collection = '${source.collection}' AND s.id`;
  const from = (parts: string) => {
    if (!everyOne) return `restricted.source_document s WHERE s.collection = '${source.collection}' AND ${rule}`;
    return `${main.name} t${parts.includes('s.doc') ? ` JOIN ${originals} = t.id` : ''} WHERE ${rule}`;
  };
  const ids = `SELECT ${everyOne ? 't' : 's'}.id, row_number() OVER (ORDER BY ${order}) AS place FROM ${from(rule + order)} ORDER BY place LIMIT ${limit} OFFSET ${skip}`;
  return askPostgres([source.collection], ['reports', 'records'], async () => {
    const [page, count] = await Promise.all([
      financeDb().query<{ doc: string }>(
        `SELECT s.doc::text AS doc FROM (${ids}) page JOIN ${originals} = page.id ORDER BY page.place`,
        where.values
      ),
      financeDb().query<{ total: number }>(`SELECT count(*) AS total FROM ${from(rule)}`, forCount),
    ]);
    const shown = Object.values(projection ?? {}).includes(1) ? { _id: 1 as const, ...projection } : { ...hiddenIn(Records.schema), ...projection };
    return { docs: page.rows.map(({ doc }) => Records.hydrate(EJSON.parse(doc), shown) as Doc), total: count.rows[0].total };
  });
}
