import { Schema, model, type Document, type Types } from 'mongoose';

/**
 * Append-only: every wording the pet store's policies have ever had. An order
 * keeps only the hash of what the buyer accepted; this is where the words
 * behind that hash are found again after somebody edits the page.
 *
 * Rows are only ever inserted (`recordStorePolicyWording`), once per wording,
 * and never updated or deleted.
 */
export type StorePolicyKind = 'POLICY' | 'PAGE';
export const STORE_POLICY_KINDS: StorePolicyKind[] = ['POLICY', 'PAGE'];

export interface IStorePolicyVersion extends Document {
  /** POLICY: a built-in one kept in the store settings. PAGE: one of the store's own pages. */
  kind: StorePolicyKind;
  /** terms, shipping, returns, about — or the page's own slug. */
  slug: string;
  title: string;
  content: string;
  /** sha256 of `content`. */
  content_hash: string;
  first_seen_at: Date;
  /** The operator who saved it; null when it was first seen at a checkout. */
  first_seen_by: Types.ObjectId | null;
}

const storePolicyVersionSchema = new Schema<IStorePolicyVersion>(
  {
    kind: { type: String, enum: STORE_POLICY_KINDS, required: true, immutable: true },
    slug: { type: String, required: true, immutable: true },
    title: { type: String, default: '', immutable: true },
    content: { type: String, required: true, immutable: true },
    content_hash: { type: String, required: true, immutable: true },
    first_seen_at: { type: Date, required: true, immutable: true },
    first_seen_by: { type: Schema.Types.ObjectId, ref: 'User', default: null, immutable: true },
  },
  { collection: 'store_policy_versions' }
);

storePolicyVersionSchema.index({ kind: 1, slug: 1, content_hash: 1 }, { unique: true });

export const StorePolicyVersionModel = model<IStorePolicyVersion>('StorePolicyVersion', storePolicyVersionSchema);
