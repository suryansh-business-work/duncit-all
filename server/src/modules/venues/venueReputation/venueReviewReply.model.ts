import { Schema, model, type Document, type Types } from 'mongoose';
import { REPLY_LANGUAGES, REPLY_STATUSES, type ReplyLanguage, type ReplyStatus } from './reputation.constants';

/**
 * An owner reply to a Google review, waiting for approval or already sent.
 * Only the venue's own words and the review's Google resource name are kept,
 * not the review.
 */
export interface IVenueReviewReply extends Document<Types.ObjectId> {
  venue_id: Types.ObjectId;
  /** accounts/{a}/locations/{l}/reviews/{r}. */
  review_name: string;
  text: string;
  language: ReplyLanguage;
  /** The draft came from AI (then edited or not). */
  ai_drafted: boolean;
  status: ReplyStatus;
  created_by: string;
  decided_by: string;
  decided_at: Date | null;
  publish_error: string;
  created_at: Date;
  updated_at: Date;
}

const replySchema = new Schema<IVenueReviewReply>(
  {
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    review_name: { type: String, required: true, maxlength: 300 },
    text: { type: String, required: true, maxlength: 4000 },
    language: { type: String, enum: REPLY_LANGUAGES, default: 'en' },
    ai_drafted: { type: Boolean, default: false },
    status: { type: String, enum: REPLY_STATUSES, default: 'PENDING_APPROVAL' },
    created_by: { type: String, default: '' },
    decided_by: { type: String, default: '' },
    decided_at: { type: Date, default: null },
    publish_error: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'venue_review_replies' }
);

// One reply waiting per review: a second draft replaces the first.
replySchema.index(
  { venue_id: 1, review_name: 1 },
  { unique: true, name: 'venue_review_reply_pending', partialFilterExpression: { status: 'PENDING_APPROVAL' } }
);
replySchema.index({ venue_id: 1, status: 1, updated_at: -1 }, { name: 'venue_review_reply_queue' });

export const VenueReviewReplyModel = model<IVenueReviewReply>('VenueReviewReply', replySchema);
