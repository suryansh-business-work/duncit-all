import { Schema, model, type Document } from 'mongoose';

/**
 * What outlives the raw events (spec §12, §15): one row per day and platform of
 * the headline numbers (Daily Analytics Summary, two years), the booking
 * funnel of each day with the server's own counts of pods joined and payments
 * made (Conversion Aggregations, two years), and the Behaviour Intelligence
 * findings the nightly job computed (kept with the daily summary).
 */

export interface IDailySummary extends Document {
  date: string;
  platform: string;
  events: number;
  users: number;
  sessions: number;
  screen_views: number;
  clicks: number;
  frustration: number;
  error_events: number;
  avg_session_ms: number;
}

const summarySchema = new Schema<IDailySummary>(
  {
    date: { type: String, required: true },
    platform: { type: String, required: true },
    events: { type: Number, default: 0 },
    users: { type: Number, default: 0 },
    sessions: { type: Number, default: 0 },
    screen_views: { type: Number, default: 0 },
    clicks: { type: Number, default: 0 },
    frustration: { type: Number, default: 0 },
    error_events: { type: Number, default: 0 },
    avg_session_ms: { type: Number, default: 0 },
  },
  { collection: 'clickstream_daily_summaries', versionKey: false }
);

summarySchema.index({ date: 1, platform: 1 }, { unique: true });

export const DailySummaryModel = model<IDailySummary>('ClickstreamDailySummary', summarySchema);

export interface IConversionDaily extends Document {
  date: string;
  platform: string;
  /** Device-side steps. */
  pod_views: number;
  booking_starts: number;
  payment_starts: number;
  /** Server records — the outcome itself. */
  pods_joined: number;
  payments_succeeded: number;
}

const conversionSchema = new Schema<IConversionDaily>(
  {
    date: { type: String, required: true },
    platform: { type: String, required: true },
    pod_views: { type: Number, default: 0 },
    booking_starts: { type: Number, default: 0 },
    payment_starts: { type: Number, default: 0 },
    pods_joined: { type: Number, default: 0 },
    payments_succeeded: { type: Number, default: 0 },
  },
  { collection: 'clickstream_conversion_daily', versionKey: false }
);

conversionSchema.index({ date: 1, platform: 1 }, { unique: true });

export const ConversionDailyModel = model<IConversionDaily>('ClickstreamConversionDaily', conversionSchema);

export interface IInsightSnapshot extends Document {
  date: string;
  kind: 'INSIGHTS' | 'RETENTION';
  payload: Record<string, unknown>;
  created_at: Date;
}

const snapshotSchema = new Schema<IInsightSnapshot>(
  {
    date: { type: String, required: true },
    kind: { type: String, enum: ['INSIGHTS', 'RETENTION'], required: true },
    payload: { type: Schema.Types.Mixed, default: {} },
  },
  { collection: 'clickstream_insight_snapshots', timestamps: { createdAt: 'created_at', updatedAt: false }, minimize: false }
);

snapshotSchema.index({ kind: 1, date: -1 }, { unique: true });

export const InsightSnapshotModel = model<IInsightSnapshot>('ClickstreamInsightSnapshot', snapshotSchema);
