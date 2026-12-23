import { Schema, model, type Document, type Types } from 'mongoose';
import { COMPLAINT_STATUSES, type ComplaintStatus } from './reputation.constants';
import { FEEDBACK_EXPERIENCES, type FeedbackExperience } from './reputation.feedback';

export interface IComplaintNote {
  text: string;
  by: string;
  at: Date;
}

/** A low rating turned into a task for the venue. Never shown to the customer or anyone outside the venue. */
export interface IVenueComplaint {
  status: ComplaintStatus;
  assignee: string;
  notes: IComplaintNote[];
  resolved_at: Date | null;
}

/**
 * First-party Duncit feedback on a venue. Kept apart from anything Google
 * says: the Duncit rating is built from these and the food-order ratings only.
 */
export interface IVenueFeedback extends Document<Types.ObjectId> {
  venue_id: Types.ObjectId;
  user_id: Types.ObjectId;
  experience: FeedbackExperience;
  experience_id: Types.ObjectId;
  /** user:experience:id — one feedback per person per experience; a resubmit edits it. */
  dedupe_key: string;
  overall: number;
  categories: Record<string, number>;
  comment: string;
  tags: string[];
  /** The customer agreed the venue may contact them about this feedback. */
  follow_up_consent: boolean;
  /** Hidden feedback still counts nowhere and shows nowhere (moderation). */
  hidden: boolean;
  complaint: IVenueComplaint | null;
  created_at: Date;
  updated_at: Date;
}

const feedbackSchema = new Schema<IVenueFeedback>(
  {
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    experience: { type: String, enum: FEEDBACK_EXPERIENCES, required: true },
    experience_id: { type: Schema.Types.ObjectId, required: true },
    dedupe_key: { type: String, required: true },
    overall: { type: Number, required: true, min: 1, max: 5 },
    categories: { type: Schema.Types.Mixed, default: {} },
    comment: { type: String, default: '', maxlength: 1000 },
    tags: { type: [String], default: [] },
    follow_up_consent: { type: Boolean, default: false },
    hidden: { type: Boolean, default: false },
    complaint: {
      type: new Schema<IVenueComplaint>(
        {
          status: { type: String, enum: COMPLAINT_STATUSES, default: 'OPEN' },
          assignee: { type: String, default: '', maxlength: 80 },
          notes: { type: [{ text: String, by: String, at: Date }], default: [] },
          resolved_at: { type: Date, default: null },
        },
        { _id: false }
      ),
      default: null,
    },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'venue_feedback' }
);

feedbackSchema.index({ dedupe_key: 1 }, { unique: true, name: 'venue_feedback_dedupe' });
feedbackSchema.index({ venue_id: 1, created_at: -1 }, { name: 'venue_feedback_venue_recent' });
feedbackSchema.index({ venue_id: 1, 'complaint.status': 1 }, { name: 'venue_feedback_complaints', partialFilterExpression: { complaint: { $type: 'object' } } });
feedbackSchema.index({ user_id: 1, created_at: -1 }, { name: 'venue_feedback_user' });

export const VenueFeedbackModel = model<IVenueFeedback>('VenueFeedback', feedbackSchema);
