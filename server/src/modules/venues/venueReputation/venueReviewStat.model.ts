import { Schema, model, type Document, type Types } from 'mongoose';
import { REVIEW_EVENT_KINDS, REVIEW_QR_SOURCES, type ReviewEventKind, type ReviewQrSource } from './reputation.constants';

/**
 * One counter per venue, day, source and kind: how often a review link was
 * scanned and which button was then pressed. Counters, not rows per scan, so
 * a busy QR costs one small document a day and nothing about the scanner is kept.
 */
export interface IVenueReviewStat extends Document<Types.ObjectId> {
  venue_id: Types.ObjectId;
  /** YYYY-MM-DD in UTC. */
  day: string;
  source: ReviewQrSource;
  kind: ReviewEventKind;
  count: number;
}

const statSchema = new Schema<IVenueReviewStat>(
  {
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    day: { type: String, required: true },
    source: { type: String, enum: REVIEW_QR_SOURCES, required: true },
    kind: { type: String, enum: REVIEW_EVENT_KINDS, required: true },
    count: { type: Number, default: 0 },
  },
  { collection: 'venue_review_stats', versionKey: false }
);

statSchema.index({ venue_id: 1, day: 1, source: 1, kind: 1 }, { unique: true, name: 'venue_review_stats_key' });

export const VenueReviewStatModel = model<IVenueReviewStat>('VenueReviewStat', statSchema);
