import { Schema, model, type InferSchemaType } from 'mongoose';

/**
 * Social Intelligence storage.
 *
 *  - SocialIntelSnapshot: the last read of one public profile (profile and
 *    recent media), reused until `fresh_until` so the same profile is not
 *    read twice in a cache window. Public business content only, and purged
 *    `purge_at` (30 days after the read) — kept no longer than evidence needs.
 *  - SocialIntelUsage: one counter row per provider per hour: requests, how
 *    they ended, cache hits. The Social Intelligence page reads success rates
 *    and the error breakdown from it, and the hourly budget is checked
 *    against it. Rows expire after 90 days.
 */

const RETENTION_DAYS = 30;
const USAGE_RETENTION_SECONDS = 90 * 86_400;
export const SNAPSHOT_RETENTION_MS = RETENTION_DAYS * 86_400_000;

const snapshotSchema = new Schema(
  {
    username: { type: String, required: true },
    status: { type: String, enum: ['OK', 'NOT_READABLE'], required: true },
    profile: { type: Schema.Types.Mixed, default: null },
    media: { type: [Schema.Types.Mixed], default: [] },
    fields_unavailable: { type: [String], default: [] },
    sample_size: { type: Number, default: 0 },
    via_account: { type: Schema.Types.Mixed, default: null },
    fetched_at: { type: Date, required: true },
    fresh_until: { type: Date, required: true },
    purge_at: { type: Date, required: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, minimize: false }
);
snapshotSchema.index({ username: 1 }, { unique: true });
snapshotSchema.index({ purge_at: 1 }, { expireAfterSeconds: 0 });

const usageSchema = new Schema(
  {
    provider: { type: String, required: true },
    hour: { type: Date, required: true },
    requests: { type: Number, default: 0 },
    ok: { type: Number, default: 0 },
    not_readable: { type: Number, default: 0 },
    cache_hits: { type: Number, default: 0 },
    /** Failed requests by diagnostic code. No default: an upsert's `$inc errors.CODE` would collide with one. */
    errors: { type: Schema.Types.Mixed },
  },
  { minimize: false }
);
usageSchema.index({ provider: 1, hour: 1 }, { unique: true });
usageSchema.index({ hour: 1 }, { expireAfterSeconds: USAGE_RETENTION_SECONDS });

export type SocialIntelSnapshotDoc = InferSchemaType<typeof snapshotSchema> & { _id: unknown };
export type SocialIntelUsageDoc = InferSchemaType<typeof usageSchema> & { _id: unknown };

export const SocialIntelSnapshotModel = model('SocialIntelSnapshot', snapshotSchema, 'social_intel_snapshots');
export const SocialIntelUsageModel = model('SocialIntelUsage', usageSchema, 'social_intel_usage');
