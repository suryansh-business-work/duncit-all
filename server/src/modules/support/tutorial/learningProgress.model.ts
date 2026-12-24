import { Schema, model, Types, type Document } from 'mongoose';
import type { ProgressState } from './learningBeat';

/**
 * Watch tracking. Two collections, both written only by the heartbeat service:
 *
 * - LearningProgress: one row per person and video, the running state — merged
 *   watched ranges, position, completion and the counters the integrity flags
 *   are judged by. Writes are compare-and-swap on `rev`, so two beats racing on
 *   one row can never lose each other's seconds, and the session list makes a
 *   replayed beat change nothing.
 * - LearningDay: one row per person, video and day (in the admin's time zone),
 *   only ever `$inc`-ed. Every per-day number a report shows — minutes, study
 *   days, streaks, what happened yesterday — sums these.
 *
 * Indexes (also in the schemas below):
 *   LearningProgress { user_id, tutorial_id } unique  — one row, and "this person's videos"
 *   LearningProgress { tutorial_id, completed }       — how many completed a video
 *   LearningProgress { user_id, last_watched_at -1 }  — continue watching
 *   LearningDay { user_id, tutorial_id, day } unique  — the upsert key
 *   LearningDay { user_id, day }                      — a person's days in a window
 *   LearningDay { day, portal }                       — the team overview by portal
 */

export interface ILearningProgress extends Document, ProgressState {
  user_id: Types.ObjectId;
  tutorial_id: Types.ObjectId;
  /** Bumped by every write: the compare-and-swap token. */
  rev: number;
  created_at: Date;
  updated_at: Date;
}

const rangeSchema = new Schema({ start: { type: Number, required: true }, end: { type: Number, required: true } }, { _id: false });

const sessionSchema = new Schema(
  {
    id: { type: String, required: true },
    last_seq: { type: Number, required: true },
    started_at: { type: Date, required: true },
    wall_sum: { type: Number, default: 0 },
  },
  { _id: false }
);

const count = { type: Number, default: 0, min: 0 };

const progressSchema = new Schema<ILearningProgress>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    tutorial_id: { type: Schema.Types.ObjectId, ref: 'Tutorial', required: true },
    rev: { type: Number, default: 0 },
    ranges: { type: [rangeSchema], default: [] },
    watched_sec: count,
    position_sec: count,
    completed: { type: Boolean, default: false },
    completed_at: { type: Date, default: null },
    completed_manual: { type: Boolean, default: false },
    watch_seconds: count,
    wall_seconds: count,
    fast_seconds: count,
    hidden_seconds: count,
    muted_seconds: count,
    skip_count: count,
    skipped_sec: count,
    speed_sum: count,
    max_speed: count,
    session_count: count,
    sessions: { type: [sessionSchema], default: [] },
    first_watched_at: { type: Date, default: null },
    last_watched_at: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
progressSchema.index({ user_id: 1, tutorial_id: 1 }, { unique: true });
progressSchema.index({ tutorial_id: 1, completed: 1 });
progressSchema.index({ user_id: 1, last_watched_at: -1 });

export const LearningProgressModel = model<ILearningProgress>('LearningProgress', progressSchema);

/** What one person did with one video on one day. Every figure only ever grows. */
export interface ILearningDay extends Document {
  user_id: Types.ObjectId;
  tutorial_id: Types.ObjectId;
  /** yyyy-MM-dd in the admin-configured time zone. */
  day: string;
  /** The video's portal when it was watched, so a portal's team view needs no join. */
  portal: string | null;
  played_sec: number;
  wall_sec: number;
  fast_sec: number;
  hidden_sec: number;
  muted_sec: number;
  skip_count: number;
  skipped_sec: number;
  speed_sum: number;
  max_speed: number;
  sessions: number;
  completions: number;
  first_at: Date;
  last_at: Date;
}

const daySchema = new Schema<ILearningDay>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    tutorial_id: { type: Schema.Types.ObjectId, ref: 'Tutorial', required: true },
    day: { type: String, required: true },
    portal: { type: String, default: null },
    played_sec: count,
    wall_sec: count,
    fast_sec: count,
    hidden_sec: count,
    muted_sec: count,
    skip_count: count,
    skipped_sec: count,
    speed_sum: count,
    max_speed: count,
    sessions: count,
    completions: count,
    first_at: { type: Date, required: true },
    last_at: { type: Date, required: true },
  },
  { timestamps: false }
);
daySchema.index({ user_id: 1, tutorial_id: 1, day: 1 }, { unique: true });
daySchema.index({ user_id: 1, day: 1 });
daySchema.index({ day: 1, portal: 1 });

export const LearningDayModel = model<ILearningDay>('LearningDay', daySchema);
