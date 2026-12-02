import { Schema, model, type Document } from 'mongoose';

/**
 * What the clickstream is doing right now, as opposed to what it is configured
 * to do: whether low-priority collection is paused because a resource crossed
 * its threshold (spec §13), and the per-day ingestion counters every health,
 * storage and quota reading is built from.
 */

export const THROTTLE_LEVELS = ['NONE', 'WARNING', 'CRITICAL'] as const;
export type ThrottleLevel = (typeof THROTTLE_LEVELS)[number];

export interface IClickstreamRuntime extends Document {
  environment: string;
  /** WARNING pauses verbose events; CRITICAL keeps only essential ones. */
  throttle_level: ThrottleLevel;
  throttle_reason: string;
  throttle_since: Date | null;
  last_check_at: Date | null;
  updated_at: Date;
}

const runtimeSchema = new Schema<IClickstreamRuntime>(
  {
    environment: { type: String, required: true, unique: true },
    throttle_level: { type: String, enum: THROTTLE_LEVELS, default: 'NONE' },
    throttle_reason: { type: String, default: '', maxlength: 500 },
    throttle_since: { type: Date, default: null },
    last_check_at: { type: Date, default: null },
  },
  { collection: 'clickstream_runtime', timestamps: { createdAt: false, updatedAt: 'updated_at' } }
);

export const ClickstreamRuntimeModel = model<IClickstreamRuntime>('ClickstreamRuntime', runtimeSchema);

export const DROP_REASONS = ['DISABLED', 'EXCLUDED_SCREEN', 'EXCLUDED_COMPONENT', 'SAMPLED_OUT', 'SESSION_CAP', 'PAYLOAD', 'QUOTA', 'THROTTLED', 'DUPLICATE', 'STALE'] as const;
export type DropReason = (typeof DROP_REASONS)[number];

export interface IClickstreamIngestStat extends Document {
  /** YYYY-MM-DD, UTC. */
  date: string;
  platform: string;
  batches: number;
  received: number;
  stored: number;
  bytes: number;
  dropped: Record<string, number>;
  updated_at: Date;
}

const statSchema = new Schema<IClickstreamIngestStat>(
  {
    date: { type: String, required: true },
    platform: { type: String, default: '' },
    batches: { type: Number, default: 0 },
    received: { type: Number, default: 0 },
    stored: { type: Number, default: 0 },
    bytes: { type: Number, default: 0 },
    dropped: { type: Schema.Types.Mixed, default: {} },
  },
  { collection: 'clickstream_ingest_stats', timestamps: { createdAt: false, updatedAt: 'updated_at' }, minimize: false }
);

statSchema.index({ date: 1, platform: 1 }, { unique: true });

export const ClickstreamIngestStatModel = model<IClickstreamIngestStat>('ClickstreamIngestStat', statSchema);
