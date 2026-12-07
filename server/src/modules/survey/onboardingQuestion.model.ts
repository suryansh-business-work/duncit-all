import { Schema, model, type Document } from 'mongoose';

/**
 * Who an onboarding question is for. The five partner kinds match `SurveyKind`
 * (the same people the onboarding meetings are booked for); GENERAL holds the
 * questions every applicant asks, whatever they are signing up as.
 */
export const ONBOARDING_QUESTION_KINDS = ['GENERAL', 'VENUE', 'HOST', 'CLUB_ADMIN', 'ECOMM', 'FREELANCER'] as const;
export type OnboardingQuestionKind = (typeof ONBOARDING_QUESTION_KINDS)[number];

export const ONBOARDING_QUESTION_LIMITS = {
  question: 500,
  answer: 5000,
  tag: 40,
  tags: 10,
} as const;

/**
 * One question an onboarding team member hears (or should ask) while talking
 * to a would-be venue, host, club admin, brand or freelancer, with the answer
 * the team gives. Internal: authored and read in the Onboarding portal only,
 * never served to a public page — that is the Support FAQ's job — and it is
 * what the Onboarding AI answers from. Who wrote and last edited it is stamped
 * by the global audit-fields plugin, and every edit lands in the change log.
 */
export interface IOnboardingQuestion extends Document {
  kind: OnboardingQuestionKind;
  question: string;
  answer: string;
  tags: string[];
  is_active: boolean;
  sort_order: number;
  created_at: Date;
  updated_at: Date;
}

const onboardingQuestionSchema = new Schema<IOnboardingQuestion>(
  {
    kind: { type: String, enum: ONBOARDING_QUESTION_KINDS, required: true, default: 'GENERAL' },
    question: { type: String, required: true, trim: true, maxlength: ONBOARDING_QUESTION_LIMITS.question },
    answer: { type: String, required: true, trim: true, maxlength: ONBOARDING_QUESTION_LIMITS.answer },
    tags: { type: [String], default: [] },
    is_active: { type: Boolean, default: true },
    sort_order: { type: Number, default: 0 },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// The table's default order and the AI's "active questions for this kind" read.
onboardingQuestionSchema.index({ kind: 1, is_active: 1, sort_order: 1 });

export const OnboardingQuestionModel = model<IOnboardingQuestion>('OnboardingQuestion', onboardingQuestionSchema);

/**
 * Who may read and write the onboarding questions, and ask the Onboarding AI
 * that answers from them: the same pair that authors the onboarding surveys
 * and intros. Reads are gated too — this is internal guidance, not public copy.
 */
export const ONBOARDING_QUESTION_ROLES: readonly string[] = ['SUPER_ADMIN', 'ONBOARDING_MANAGER'];
