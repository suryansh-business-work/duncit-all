import type { Document, Schema } from 'mongoose';
import { followsTouched, touch } from './mongoTransaction';

/**
 * For the schema of a financial record: whatever a transaction writes of it is
 * remembered, so that PostgreSQL can get the same records before the transaction
 * ends. A write outside a transaction is left to the copy that follows MongoDB,
 * and so is a delete or a `bulkWrite`.
 */
export function copiedInTransaction(schema: Schema): void {
  schema.post('save', function () {
    touch(this.$session(), this.collection.name, this._id);
  });
  schema.post('insertMany', function (docs: Document[]) {
    for (const doc of docs) touch(doc.$session(), doc.collection.name, doc._id);
  });
  schema.post('findOneAndUpdate', function (doc: { _id?: unknown } | null) {
    touch(this.getOptions().session, this.model.collection.name, doc?._id);
  });
  // These do not say which records they changed, so that is asked first.
  schema.pre(['updateOne', 'updateMany'], { document: false, query: true }, async function () {
    const { session } = this.getOptions();
    if (!followsTouched(session)) return;
    const found = await this.model.find(this.getFilter(), { _id: 1 }, { session }).lean();
    for (const { _id } of found) touch(session, this.model.collection.name, _id);
  });
}
