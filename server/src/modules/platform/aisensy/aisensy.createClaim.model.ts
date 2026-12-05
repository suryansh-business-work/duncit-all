import { Schema, model, models, type InferSchemaType, type Model, type Types } from 'mongoose';

/**
 * One create of an AiSensy template or campaign, claimed before it is made.
 *
 * AiSensy keeps no lock of its own and will happily hold two templates or two
 * campaigns under one name. The unique index on `kind` + `key` is what lets
 * exactly one of two concurrent creates through: the second insert fails with
 * E11000 and is refused (`aisensy.createGuard.ts`).
 *
 *  - PENDING  a request is creating it right now; `expires_at` is its lease, so
 *             a request that crashed mid-way frees the name by itself
 *  - DONE     it was created; kept for a short replay window so the same create
 *             sent again (a double-click, a retry) gets the first result back
 *
 * MongoDB deletes a row once `expires_at` passes (TTL index). The guard also
 * treats an expired row as free, because the TTL monitor only runs once a minute.
 */

export const AISENSY_CREATE_KINDS = ['template', 'campaign'] as const;
export type AisensyCreateKind = (typeof AISENSY_CREATE_KINDS)[number];

export const AISENSY_CLAIM_STATES = ['PENDING', 'DONE'] as const;
export type AisensyClaimState = (typeof AISENSY_CLAIM_STATES)[number];

const createClaimSchema = new Schema(
  {
    kind: { type: String, enum: AISENSY_CREATE_KINDS, required: true },
    /** The normalized name (a template's also carries its language). */
    key: { type: String, required: true },
    /** sha256 of the normalized request: the same create sent twice has the same one. */
    fingerprint: { type: String, required: true },
    /** Which request holds the claim, so a request only ever releases its own. */
    token: { type: String, required: true },
    state: { type: String, enum: AISENSY_CLAIM_STATES, required: true },
    /** What AiSensy answered, for a DONE claim; replayed to the same create sent again. */
    result: { type: Schema.Types.Mixed, default: null },
    expires_at: { type: Date, required: true },
  },
  { collection: 'aisensy_create_claims', versionKey: false, timestamps: { createdAt: 'created_at', updatedAt: false } }
);
createClaimSchema.index({ kind: 1, key: 1 }, { unique: true });
createClaimSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });

export type AisensyCreateClaimDoc = InferSchemaType<typeof createClaimSchema> & { _id: Types.ObjectId };
export const AisensyCreateClaimModel: Model<AisensyCreateClaimDoc> =
  (models.AisensyCreateClaim as Model<AisensyCreateClaimDoc> | undefined) ??
  model<AisensyCreateClaimDoc>('AisensyCreateClaim', createClaimSchema);
