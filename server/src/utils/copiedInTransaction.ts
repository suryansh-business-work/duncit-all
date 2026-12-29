import mongoose, { type Aggregate, type ClientSession, type Document, type Model, type PipelineStage, type Query, type Schema } from 'mongoose';
import { followsAlone, followsTouched, leftToTheCopy, touch, touchAlone } from './mongoTransaction';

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

/** The records an update is about, asked for before it runs, since it does not say afterwards which they were. */
const ABOUT = new WeakMap<object, unknown[]>();

/**
 * For the schema of a financial record: whatever is written of it is remembered,
 * so that PostgreSQL gets the same records before the transaction ends, or right
 * after a write that is in none. A delete and a `bulkWrite` are left to the copy
 * that follows MongoDB.
 */
export function copiedInTransaction(schema: Schema): void {
  copied.add(schema);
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
    const { _id } = this.getFilter();
    // Most updates name their record; the others are asked which ones they are about.
    const about = _id instanceof mongoose.Types.ObjectId ? [{ _id }] : await this.model.find(this.getFilter(), { _id: 1 }, { session }).lean();
    ABOUT.set(this, about.map((record) => record._id));
  });
  schema.post(['updateOne', 'updateMany'], { document: false, query: true }, function () {
    written(this.getOptions().session, this.model.collection.name, ABOUT.get(this) ?? []);
  });
  schema.post(['deleteOne', 'deleteMany', 'findOneAndDelete'], leftToTheCopy);
  schema.post('deleteOne', { document: true, query: false }, leftToTheCopy);
  schema.post('bulkWrite', leftToTheCopy);
}
