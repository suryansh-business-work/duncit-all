import mongoose, { type AnyBulkWriteOperation, type Aggregate, type ClientSession, type Document, type Model, type PipelineStage, type Query, type Schema } from 'mongoose';
import { followsAlone, followsTouched, isOwned, leftToTheCopy, touch, touchAlone, writeOwned } from './mongoTransaction';
import { savedAgain } from './saveAgain';

type MaybeSession = ClientSession | null | undefined;

/** These records were written: PostgreSQL gets them with their transaction, or at once when they have none. */
function written(session: MaybeSession, collection: string, ids: readonly unknown[]): void {
  if (session) ids.forEach((id) => touch(session, collection, id));
  else touchAlone(collection, ids);
}

const copied = new WeakSet<Schema>();

/** Whether PostgreSQL gets what is written with this schema as it is written. */
export const isCopied = (schema: Schema): boolean => copied.has(schema);

/** Gets every query of these records before it runs, and may have somebody else answer it. */
type Reader = (query: Query<unknown, unknown>) => void;
let reader: Reader | undefined;

export const readThrough = (by: Reader): void => {
  reader = by;
};

/** Gets every pipeline over these records, and answers it or says null. */
type Adder = (model: Model<unknown>, totals: Aggregate<unknown[]>) => Promise<unknown[] | null>;
let adder: Adder | undefined;

export const addThrough = (by: Adder): void => {
  adder = by;
};

/** The records an update or a delete is about, asked for before it runs, since it does not say afterwards which they were. */
const ABOUT = new WeakMap<object, unknown[]>();

/** The ids of the records this query is about. Most name their record; the others are asked. */
async function idsOf(query: Query<unknown, unknown>): Promise<unknown[]> {
  const { _id } = query.getFilter();
  if (_id instanceof mongoose.Types.ObjectId) return [_id];
  const about = await query.model.find(query.getFilter(), { _id: 1 }, { session: query.getOptions().session }).lean<{ _id: unknown }[]>();
  return about.map((record) => record._id);
}

type Args = unknown[];
/** Mongoose's own way to do something with a model, whatever a schema put in its place. */
const ofMongoose = <T>(model: Model<unknown>, name: string, args: Args): T => (mongoose.Model as unknown as Record<string, (...args: Args) => T>)[name].apply(model, args);

/** Writes that are a query: they run when somebody waits for them. */
const QUERIES = ['findOneAndUpdate', 'updateOne', 'updateMany', 'findOneAndDelete', 'deleteOne', 'deleteMany'];

/**
 * Give every write that is in no transaction one of its own while PostgreSQL owns
 * these records. At any other time they run as Mongoose runs them.
 */
function ownTransactions(schema: Schema): void {
  for (const name of QUERIES) {
    schema.static(name, function (this: Model<unknown>, ...args: Args) {
      const query = ofMongoose<Query<unknown, unknown>>(this, name, args);
      const asItIs = query.exec.bind(query);
      const write = (session?: ClientSession) => (session ? query.clone().session(session).exec() : asItIs());
      query.exec = () => (query.getOptions().session ? asItIs() : writeOwned(this.collection.name, write));
      return query;
    });
  }
  schema.static('insertMany', async function (this: Model<unknown>, docs: unknown, options?: { session?: ClientSession }) {
    const write = (session?: ClientSession) => ofMongoose<Promise<unknown>>(this, 'insertMany', [docs, session ? { ...options, session } : options]);
    return options?.session ? write() : writeOwned(this.collection.name, write);
  });
  schema.static('bulkWrite', async function (this: Model<unknown>, changes: AnyBulkWriteOperation[], options?: { session?: ClientSession }) {
    const owned = await isOwned(this.collection.name);
    const ids = changes.map((change) => ('updateOne' in change ? change.updateOne.filter._id : undefined));
    if (owned && !ids.every((id) => id instanceof mongoose.Types.ObjectId)) throw new Error(`A bulkWrite of ${this.collection.name} has to name every record it updates`);
    const write = async (session: MaybeSession = options?.session) => {
      const done = await ofMongoose<Promise<unknown>>(this, 'bulkWrite', [changes, session ? { ...options, session } : options]);
      if (owned) written(session, this.collection.name, ids);
      else leftToTheCopy();
      return done;
    };
    return options?.session ? write() : writeOwned(this.collection.name, write);
  });
  const { save } = mongoose.Model.prototype;
  // `Model.create` calls it by its other name.
  for (const name of ['save', '$save']) {
    schema.method(
      name,
      async function (this: Document, options?: { session?: ClientSession | null }) {
        if (options?.session ?? this.$session()) return save.call(this, options);
        const { attempt, undone } = savedAgain(this, (session) => save.call(this, { ...options, session }));
        try {
          await writeOwned(this.collection.name, async (session) => {
            await (session ? attempt(session) : save.call(this, options));
          });
        } catch (error) {
          undone();
          throw error;
        }
        return this;
      },
      { suppressWarning: true }
    );
  }
}

/**
 * For the schema of a financial record: whatever is written of it is remembered,
 * so that PostgreSQL gets the same records before the transaction ends, or right
 * after a write that is in none. A delete is left to the copy that follows
 * MongoDB, unless PostgreSQL owns the records.
 */
export function copiedInTransaction(schema: Schema): void {
  copied.add(schema);
  ownTransactions(schema);
  schema.pre(['find', 'findOne', 'countDocuments', 'distinct'], function () {
    reader?.(this);
  });
  schema.static('aggregate', function (this: Model<unknown>, stages?: PipelineStage[], options?: object) {
    const totals = (mongoose.Model.aggregate as (stages?: PipelineStage[], options?: object) => Aggregate<unknown[]>).call(this, stages, options);
    const inMongo = totals.exec.bind(totals);
    totals.exec = async () => (await adder?.(this, totals)) ?? inMongo();
    return totals;
  });
  schema.post('save', function () {
    written(this.$session(), this.collection.name, [this._id]);
  });
  schema.post('insertMany', function (docs: Document[]) {
    if (docs.length > 0) written(docs[0].$session(), docs[0].collection.name, docs.map(({ _id }) => _id));
  });
  schema.post('findOneAndUpdate', function (doc: { _id?: unknown } | null) {
    if (doc?._id) written(this.getOptions().session, this.model.collection.name, [doc._id]);
  });
  schema.pre(['updateOne', 'updateMany'], { document: false, query: true }, async function () {
    const { session } = this.getOptions();
    if (!(session ? followsTouched(session) : followsAlone())) return;
    ABOUT.set(this, await idsOf(this));
  });
  schema.post(['updateOne', 'updateMany'], { document: false, query: true }, function ({ upsertedId }: { upsertedId?: unknown }) {
    written(this.getOptions().session, this.model.collection.name, upsertedId ? [upsertedId] : (ABOUT.get(this) ?? []));
  });
  schema.pre(['deleteOne', 'deleteMany', 'findOneAndDelete'], { document: false, query: true }, async function () {
    const { session } = this.getOptions();
    if (session && (await isOwned(this.model.collection.name))) ABOUT.set(this, await idsOf(this));
  });
  schema.post(['deleteOne', 'deleteMany', 'findOneAndDelete'], { document: false, query: true }, function () {
    const ids = ABOUT.get(this);
    if (ids) written(this.getOptions().session, this.model.collection.name, ids);
    else leftToTheCopy();
  });
  schema.post('deleteOne', { document: true, query: false }, leftToTheCopy);
}
