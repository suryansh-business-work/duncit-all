import { Schema, model, type Types } from 'mongoose';
import { REVIEW_STATUSES, type ReviewStatus } from '@modules/venues/productReview/productReview.model';

/**
 * Where a review of the store came from. STORE is one a signed-in shopper wrote
 * on the storefront; SAMPLE is made-up text for trying the design, which the
 * production store never shows; the rest are real words an operator copied in.
 */
export const STORE_FEEDBACK_SOURCES = ['STORE', 'INSTAGRAM', 'WHATSAPP', 'GOOGLE', 'EMAIL', 'IN_PERSON', 'SAMPLE'] as const;
export type StoreFeedbackSource = (typeof STORE_FEEDBACK_SOURCES)[number];

/** What someone said about the pet store as a whole; a product's own reviews are ProductReview. */
export interface IStoreFeedback {
  _id: Types.ObjectId;
  /** The account that wrote it; null for one an operator added. */
  user_id: Types.ObjectId | null;
  /** The name an operator typed; a shopper's own is read from the account. */
  name: string;
  rating: number;
  comment: string;
  source: StoreFeedbackSource;
  status: ReviewStatus;
  created_at: Date;
  updated_at: Date;
}

const storeFeedbackSchema = new Schema<IStoreFeedback>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    name: { type: String, default: '', trim: true, maxlength: 60 },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true, trim: true, maxlength: 1000 },
    source: { type: String, enum: STORE_FEEDBACK_SOURCES, required: true },
    status: { type: String, enum: REVIEW_STATUSES, default: 'PENDING' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'store_feedback' }
);

// One review of the store per account; writing again replaces it.
storeFeedbackSchema.index({ user_id: 1 }, { unique: true, partialFilterExpression: { user_id: { $type: 'objectId' } } });
storeFeedbackSchema.index({ status: 1, created_at: -1 });

export const StoreFeedbackModel = model<IStoreFeedback>('StoreFeedback', storeFeedbackSchema);
