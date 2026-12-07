import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import {
  EXTERNAL_QUESTION_TYPES,
  EXTERNAL_SURVEY_AUDIENCES,
  EXTERNAL_SURVEY_MODES,
  EXTERNAL_SURVEY_STATUSES,
  RESPONSE_STATUSES,
} from './externalSurvey.constants';

const optionSchema = new Schema(
  {
    oid: { type: String, required: true },
    label: { type: String, required: true, trim: true },
    image_url: { type: String, default: null },
  },
  { _id: false }
);

const questionSchema = new Schema(
  {
    qid: { type: String, required: true },
    type: { type: String, enum: EXTERNAL_QUESTION_TYPES, required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: null },
    required: { type: Boolean, default: false },
    image_url: { type: String, default: null },
    placeholder: { type: String, default: null },
    options: { type: [optionSchema], default: [] },
    // NUMBER bounds; RATING uses scale_max (3..10 stars).
    min_value: { type: Number, default: null },
    max_value: { type: Number, default: null },
    scale_max: { type: Number, default: null },
  },
  { _id: false }
);

/**
 * One survey the onboarding team builds and shares on duncit.com. `code` is the
 * public id at the end of the link; `views` counts page opens for the funnel
 * (views → starts → completions → verified).
 */
const externalSurveySchema = new Schema(
  {
    code: { type: String, required: true, unique: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    audience: { type: String, enum: EXTERNAL_SURVEY_AUDIENCES, required: true, index: true },
    mode: { type: String, enum: EXTERNAL_SURVEY_MODES, required: true },
    status: { type: String, enum: EXTERNAL_SURVEY_STATUSES, default: 'DRAFT', index: true },
    cover_image_url: { type: String, default: null },
    questions: { type: [questionSchema], default: [] },
    thank_you_title: { type: String, default: '' },
    thank_you_message: { type: String, default: '' },
    cta_label: { type: String, default: null },
    cta_url: { type: String, default: null },
    show_progress: { type: Boolean, default: true },
    close_at: { type: Date, default: null },
    response_limit: { type: Number, default: null },
    views: { type: Number, default: 0 },
    published_at: { type: Date, default: null },
    created_by: { type: String, default: null },
    updated_by: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

const answerSchema = new Schema(
  {
    qid: { type: String, required: true },
    value: { type: String, default: null },
    values: { type: [String], default: [] },
  },
  { _id: false }
);

const matchedLeadSchema = new Schema(
  {
    entity_type: { type: String, required: true },
    lead_id: { type: String, required: true },
    name: { type: String, default: '' },
  },
  { _id: false }
);

const trackingSchema = new Schema(
  {
    utm_source: { type: String, default: null },
    utm_medium: { type: String, default: null },
    utm_campaign: { type: String, default: null },
    utm_content: { type: String, default: null },
    referrer: { type: String, default: null },
    device: { type: String, default: null },
    locale: { type: String, default: null },
  },
  { _id: false }
);

/**
 * One visitor's go at a survey. Created at the first answer (IN_PROGRESS) and
 * autosaved as they move, so a drop-off still shows where it happened. The
 * visitor holds `token`; only its sha256 is stored.
 */
const externalSurveyResponseSchema = new Schema(
  {
    survey_id: { type: Schema.Types.ObjectId, ref: 'ExternalSurvey', required: true },
    audience: { type: String, enum: EXTERNAL_SURVEY_AUDIENCES, required: true },
    mode: { type: String, enum: EXTERNAL_SURVEY_MODES, required: true },
    status: { type: String, enum: RESPONSE_STATUSES, default: 'IN_PROGRESS' },
    token_hash: { type: String, required: true, select: false },
    answers: { type: [answerSchema], default: [] },
    answered_count: { type: Number, default: 0 },
    progress: { type: Number, default: 0 },
    last_qid: { type: String, default: null },
    started_at: { type: Date, default: Date.now },
    completed_at: { type: Date, default: null },
    duration_seconds: { type: Number, default: null },
    name: { type: String, default: null },
    email: { type: String, default: null, lowercase: true, trim: true },
    email_verified: { type: Boolean, default: false },
    verified_at: { type: Date, default: null },
    matched_user_id: { type: String, default: null },
    matched_leads: { type: [matchedLeadSchema], default: [] },
    tracking: { type: trackingSchema, default: () => ({}) },
    results_emailed_at: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

externalSurveyResponseSchema.index({ survey_id: 1, created_at: -1 });
externalSurveyResponseSchema.index({ survey_id: 1, status: 1 });
// CRM lead and user pages find a person's verified answers by email.
externalSurveyResponseSchema.index({ email: 1, email_verified: 1 });
externalSurveyResponseSchema.index({ created_at: -1 });

export type IExternalSurvey = InferSchemaType<typeof externalSurveySchema> & {
  _id: Types.ObjectId;
  created_at: Date;
  updated_at: Date;
};
export type IExternalSurveyResponse = InferSchemaType<typeof externalSurveyResponseSchema> & {
  _id: Types.ObjectId;
  created_at: Date;
  updated_at: Date;
};
export type ExternalQuestion = IExternalSurvey['questions'][number];
export type StoredAnswer = { qid: string; value?: string | null; values?: string[] | null };

export const ExternalSurveyModel = model('ExternalSurvey', externalSurveySchema);
export const ExternalSurveyResponseModel = model('ExternalSurveyResponse', externalSurveyResponseSchema);
