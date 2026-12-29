import type { Model, Query } from 'mongoose';
import type { ApolloServerPlugin } from '@apollo/server';
import { requestIdentity } from '@observability/requestIdentity';
import { readThrough } from '@utils/copiedInTransaction';
import { financeDbConfigured, looksDb } from './financeDb.client';
import { recordsOf, sayInSql, sourceOf, type Page, type Projection } from './financeDb.list';
import { askPostgres } from './financeDb.reports';
import type { CopySource } from './financeDb.table';
import { writesArrived } from './financeDb.together';
import type { Filter } from './financeDb.where';

/**
 * While a request only looks (a GraphQL query, never a mutation, a webhook or a
 * job), what it reads of the financial records comes from PostgreSQL. Mongoose
 * goes on doing everything else: it reads the filter, makes the documents and
 * looks up what they refer to. A checkout is a mutation, so it never comes here.
 */

type Fields = { [field: string]: Fields | true };
type Records = Record<string, unknown>;

/** What Mongoose hands to MongoDB beside the filter. */
interface Options {
  sort?: Page['sort'];
  skip?: number;
  limit?: number;
  projection?: Projection;
}
const KNOWN: ReadonlySet<string> = new Set(['sort', 'skip', 'limit', 'projection']);

const isObject = (value: unknown): value is Records => typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype;

/** `{ 'a.b': 1 }` as `{ a: { b: true } }`. */
function treeOf(paths: readonly string[]): Fields {
  const tree: Fields = {};
  for (const path of paths) {
    const steps = path.split('.');
    const last = steps.pop() as string;
    const inside = steps.reduce<Fields>((level, step) => {
      const next = level[step] === true || level[step] === undefined ? {} : level[step];
      level[step] = next;
      return next;
    }, tree);
    inside[last] = true;
  }
  return tree;
}

/** A value with only these fields, or without them, looking into lists as MongoDB does. */
function cut(value: unknown, fields: Fields, only: boolean): unknown {
  if (Array.isArray(value)) return value.filter((one) => !only || isObject(one) || Array.isArray(one)).map((one) => cut(one, fields, only));
  if (!isObject(value)) return value;
  const kept = Object.entries(value).flatMap(([name, inner]): [string, unknown][] => {
    const about = Object.hasOwn(fields, name) ? fields[name] : undefined;
    if (about === undefined || about === true) return (about === true) === only ? [[name, inner]] : [];
    return only && !isObject(inner) && !Array.isArray(inner) ? [] : [[name, cut(inner, about, only)]];
  });
  return Object.fromEntries(kept);
}

/** The record with what was asked for of it. */
function project(record: Records, projection: Projection): Records {
  const { _id: id, ...others } = projection;
  const only = Object.values(others).some(Boolean) || (id === 1 && Object.keys(others).length === 0);
  const named = Object.keys(others);
  if (only && id !== 0) named.push('_id');
  if (!only && id === 0) named.push('_id');
  return cut(record, treeOf(named), only) as Records;
}

/** Whether these are options, and fields, whose meaning is known here. */
const isPlain = (options: Options): boolean =>
  Object.entries(options).every(([name, value]) => KNOWN.has(name) || value === undefined) && Object.values(options.projection ?? {}).every((wanted) => wanted === 0 || wanted === 1);

/** Stands where a query has its MongoDB collection, and asks PostgreSQL first. */
class LookedAt {
  constructor(
    private readonly mongo: Model<unknown>['collection'],
    private readonly source: CopySource,
    private readonly schema: Model<unknown>['schema']
  ) {}

  find(filter: Filter, options: Options) {
    // It asks MongoDB for nothing until it is read: at once here, or bit by bit by who wants a stream.
    const cursor = this.mongo.find(filter, options as never);
    const fromMongo = cursor.toArray.bind(cursor);
    cursor.toArray = async () => ((await this.records(filter, options)) as Awaited<ReturnType<typeof fromMongo>> | null) ?? fromMongo();
    return cursor;
  }

  async findOne(filter: Filter, options: Options) {
    const records = await this.records(filter, { ...options, limit: 1 });
    return records ? (records[0] ?? null) : this.mongo.findOne(filter, options as never);
  }

  async countDocuments(filter: Filter, options: Options) {
    // A count of no more than so many, or after so many, is left to MongoDB.
    const rows = options.limit || options.skip ? null : await this.ask<{ total: number }>('count', filter, options);
    return rows ? rows[0].total : this.mongo.countDocuments(filter, options as never);
  }

  private async records(filter: Filter, options: Options): Promise<Records[] | null> {
    const rows = await this.ask<{ doc: string }>('page', filter, options);
    const { projection = {} } = options;
    return rows && recordsOf(rows).map((record) => (Object.keys(projection).length > 0 ? project(record, projection) : record));
  }

  private async ask<Row extends object>(what: 'page' | 'count', filter: Filter, options: Options): Promise<Row[] | null> {
    // With all connections taken, MongoDB is faster than waiting for one.
    if (!isPlain(options) || looksDb().waitingCount > 0 || !(await writesArrived())) return null;
    const { sort, skip = 0, limit } = options;
    const said = sayInSql(this.source, this.schema, filter, { sort: { ...sort, _id: sort?._id ?? 1 }, skip, limit: limit || null });
    if (!said) return null;
    return askPostgres([this.source.collection], ['reports', 'records'], async () => (await looksDb().query<Row>(said[what].sql, said[what].values)).rows, looksDb());
  }
}

/** Sends a query to PostgreSQL when the request it belongs to only looks. */
export function lookInPostgres(query: Query<unknown, unknown>): void {
  if (!requestIdentity.current()?.only_looks || !financeDbConfigured()) return;
  const asked = query as unknown as { model: Model<unknown>; mongooseCollection: unknown; getOptions(): { session?: unknown } };
  const source = sourceOf(asked.model);
  if (!source || asked.getOptions().session) return;
  asked.mongooseCollection = new LookedAt(asked.model.collection, source, asked.model.schema);
}

readThrough(lookInPostgres);

/** Tells of every GraphQL request whether it only looks. */
export const onlyLooksPlugin: ApolloServerPlugin = {
  async requestDidStart() {
    return {
      async didResolveOperation({ operation }) {
        const identity = requestIdentity.current();
        if (identity) identity.only_looks = operation?.operation === 'query';
      },
    };
  },
};
