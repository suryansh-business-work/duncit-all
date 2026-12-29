import mongoose, { type Aggregate, type Model, type PipelineStage, type Query } from 'mongoose';
import type { ApolloServerPlugin } from '@apollo/server';
import { requestIdentity } from '@observability/requestIdentity';
import { addThrough, readThrough } from '@utils/copiedInTransaction';
import { financeDbConfigured, looksDb } from './financeDb.client';
import { recordsOf, sayInSql, sourceOf, type Page, type Projection, type Said } from './financeDb.list';
import { knownToOwn, ownsNow } from './financeDb.owner';
import { askPostgres, type Needs } from './financeDb.reports';
import type { CopySource } from './financeDb.table';
import { writesArrived } from './financeDb.together';
import { facetsOf, hasIdAsText, sayTotals } from './financeDb.totals';
import type { Filter } from './financeDb.where';

/**
 * While a request only looks (a GraphQL query, never a mutation, a webhook or a
 * job), what it reads of the financial records comes from PostgreSQL. Mongoose
 * goes on doing everything else: it reads the filter, makes the documents and
 * looks up what they refer to. A checkout is a mutation, so it never comes here,
 * until PostgreSQL owns the records: then every request, webhook and job reads
 * them there. What is inside a transaction reads MongoDB, where it sees its own
 * writes; PostgreSQL compares what they were made to with what it has.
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

/** One dashboard asks more at once than there are connections. A line longer than this is slower than MongoDB. */
const LONGEST_LINE = 20;

const onlyLooks = (): boolean => requestIdentity.current()?.only_looks === true;

/** The switches that have to be on for this request to read PostgreSQL, or null when it may not. */
async function needs(): Promise<Needs | null> {
  if (await ownsNow()) return ['records'];
  return onlyLooks() ? ['reports', 'records'] : null;
}

/** The rows PostgreSQL gives, or null when MongoDB is to be asked. */
async function askFor<Row extends object, Asked extends Said>({ collection }: CopySource, say: () => Asked | null): Promise<{ rows: Row[]; said: Asked } | null> {
  if (looksDb().waitingCount >= LONGEST_LINE || !(await writesArrived())) return null;
  const said = say();
  const switches = said && (await needs());
  if (!switches) return null;
  return askPostgres([collection], switches, async () => ({ rows: (await looksDb().query<Row>(said.sql, said.values)).rows, said }), looksDb());
}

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

  async distinct(field: string, filter: Filter, options: Options) {
    const all = isPlain(options) ? await totalsOf(this.source, this.schema, [{ $match: filter }, { $group: { _id: null, all: { $addToSet: `$${field}` } } }]) : null;
    return all ? (all[0]?.all ?? []) : this.mongo.distinct(field, filter, options as never);
  }

  private async records(filter: Filter, options: Options): Promise<Records[] | null> {
    const rows = await this.ask<{ doc: string }>('page', filter, options);
    const { projection = {} } = options;
    return rows && recordsOf(rows).map((record) => (Object.keys(projection).length > 0 ? project(record, projection) : record));
  }

  private async ask<Row extends object>(what: 'page' | 'count', filter: Filter, options: Options): Promise<Row[] | null> {
    if (!isPlain(options)) return null;
    const { sort, skip = 0, limit } = options;
    const page = { sort: { ...sort, _id: sort?._id ?? 1 }, skip, limit: limit || null };
    const answer = await askFor<Row, Said>(this.source, () => sayInSql(this.source, this.schema, filter, page)?.[what] ?? null);
    return answer && answer.rows;
  }
}

/** Totals of records from PostgreSQL, or null when MongoDB is to be asked. */
async function totalsOf(source: CopySource, schema: Model<unknown>['schema'], stages: readonly PipelineStage[]): Promise<Records[] | null> {
  const facets = facetsOf(stages);
  if (facets) {
    const answers = await Promise.all(facets.map(async ([name, own]) => [name, await totalsOf(source, schema, own)] as const));
    return answers.every(([, rows]) => rows) ? [Object.fromEntries(answers)] : null;
  }
  const answer = await askFor<Records, NonNullable<ReturnType<typeof sayTotals>>>(source, () => sayTotals(source, schema, stages));
  return answer && answer.rows.map((row) => answer.said.read(row));
}

/** More than this is not carried from one database to the other: MongoDB then reads its own. */
const MOST_CARRIED = 5_000;
const MOST_CARRIED_BYTES = 8 * 1024 * 1024;

/** The same pipeline with its records, and those it unites them with, out of PostgreSQL. Null when one of them cannot be. */
async function carried(model: Model<unknown>, stages: readonly PipelineStage[]): Promise<PipelineStage[] | null> {
  const source = sourceOf(model);
  if (!source) return null;
  const [first] = stages;
  const filter = first && '$match' in first ? (first.$match as Filter) : null;
  if (filter && hasIdAsText(filter)) return null;
  const found = await askFor<{ doc: string }, Said>(source, () => sayInSql(source, model.schema, filter ?? {}, { sort: { _id: 1 }, skip: 0, limit: MOST_CARRIED + 1 })?.page ?? null);
  if (!found || found.rows.length > MOST_CARRIED || found.rows.reduce((sum, { doc }) => sum + doc.length, 0) > MOST_CARRIED_BYTES) return null;
  const rest: PipelineStage[] = [];
  for (const stage of filter ? stages.slice(1) : stages) {
    const united = '$unionWith' in stage ? await unitedWith(stage.$unionWith) : stage;
    if (!united) return null;
    rest.push(united);
  }
  // Said to be what it is: a text such as "$5 off" is no field.
  return [{ $documents: { $literal: recordsOf(found.rows) } } as unknown as PipelineStage, ...rest];
}

async function unitedWith(other: PipelineStage.UnionWith['$unionWith']): Promise<PipelineStage | null> {
  const { coll, pipeline = [] } = typeof other === 'string' ? { coll: other } : other;
  const model = Object.values(mongoose.models).find(({ collection }) => collection.name === coll);
  const own = model && (await carried(model, pipeline as PipelineStage[]));
  return own ? ({ $unionWith: { pipeline: own } } as unknown as PipelineStage) : null;
}

/**
 * What a pipeline answers that is not said in SQL, such as one that looks up
 * people: MongoDB works it out, from the records PostgreSQL has.
 */
async function workedOut(model: Model<unknown>, stages: readonly PipelineStage[]): Promise<Records[] | null> {
  const pipeline = await carried(model, stages);
  return pipeline && mongoose.connection.db!.aggregate<Records>(pipeline, { allowDiskUse: true }).toArray();
}

const looks = (): boolean => financeDbConfigured() && (onlyLooks() || knownToOwn());

/** Sends a query to PostgreSQL when the request it belongs to only looks, or PostgreSQL owns the records. */
export function lookInPostgres(query: Query<unknown, unknown>): void {
  if (!looks()) return;
  const asked = query as unknown as { model: Model<unknown>; mongooseCollection: unknown; getOptions(): { session?: unknown } };
  const source = sourceOf(asked.model);
  if (!source || asked.getOptions().session) return;
  asked.mongooseCollection = new LookedAt(asked.model.collection, source, asked.model.schema);
}

readThrough(lookInPostgres);
addThrough(async (model: Model<unknown>, totals: Aggregate<unknown[]>) => {
  const source = looks() ? sourceOf(model) : undefined;
  // Any other option, such as a session or the order of a language, is MongoDB's to follow.
  const plain = Object.entries(totals.options).every(([name, value]) => name === 'allowDiskUse' || value === undefined);
  if (!source || !plain) return null;
  return (await totalsOf(source, model.schema, totals.pipeline())) ?? workedOut(model, totals.pipeline());
});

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
