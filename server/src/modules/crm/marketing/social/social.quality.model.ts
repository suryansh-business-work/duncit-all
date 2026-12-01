import { Schema, model } from 'mongoose';

/** PLANNED: a post written in Duncit. PUBLISHED: one read back from a network. The calendar's own two kinds. */
export const SOCIAL_CALENDAR_KINDS = ['PLANNED', 'PUBLISHED'] as const;
export type SocialCalendarKind = (typeof SOCIAL_CALENDAR_KINDS)[number];

/** One post on the calendar, by what it is and its id. */
export interface CalendarRef {
  kind: SocialCalendarKind;
  id: string;
}

/** How a post did on one quality parameter, 0 to 10. */
export interface ParameterScore {
  name: string;
  score: number;
  reason: string;
  /** One concrete change; '' when there is nothing to change. */
  fix: string;
}

/** What the AI made of a post; `score` is worked out here from the parameters, 0 to 100. */
export interface QualityVerdict {
  score: number;
  summary: string;
  parameters: ParameterScore[];
  /** The post's text rewritten; '' when it needs no change. */
  improved_text: string;
}

export interface StoredQuality extends QualityVerdict, Omit<CalendarRef, 'id'> {
  post_id: string;
  /** The content and the parameters it was judged by, as one hash: another one means the score is out of date. */
  judged_hash: string;
  checked_at: Date;
}

const parameterSchema = new Schema(
  {
    name: { type: String, required: true },
    score: { type: Number, required: true },
    reason: { type: String, default: '' },
    fix: { type: String, default: '' },
  },
  { _id: false }
);

/**
 * The last quality check of a post. Kept apart from the post, so a sync or an
 * edit never touches it, and so posts of both kinds keep theirs in one place.
 */
const qualitySchema = new Schema(
  {
    kind: { type: String, enum: SOCIAL_CALENDAR_KINDS, required: true },
    post_id: { type: String, required: true },
    score: { type: Number, required: true },
    summary: { type: String, default: '' },
    parameters: { type: [parameterSchema], default: [] },
    improved_text: { type: String, default: '' },
    judged_hash: { type: String, required: true },
    checked_at: { type: Date, required: true },
    checked_by: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
qualitySchema.index({ kind: 1, post_id: 1 }, { unique: true });

export const SocialPostQualityModel = model('SocialPostQuality', qualitySchema);
