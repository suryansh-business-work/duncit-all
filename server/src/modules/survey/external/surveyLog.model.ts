import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

/**
 * One row per thing that happened to a survey, internal or external: who
 * answered which survey, through which door, and what came of it. The Survey
 * Logs page reads it, so every event is on one table with one filter set.
 *
 *  - INTERNAL: the onboarding surveys — the app gate (APP), a CRM lead filled
 *    by staff (CRM_MANUAL), a CRM share link (CRM_LINK), a link generated.
 *  - EXTERNAL: the duncit.com surveys — authored, published, answered, verified.
 */
export const SURVEY_LOG_CHANNELS = ['INTERNAL', 'EXTERNAL'] as const;
export type SurveyLogChannel = (typeof SURVEY_LOG_CHANNELS)[number];

export const SURVEY_LOG_EVENTS = [
  'SURVEY_CREATED',
  'SURVEY_UPDATED',
  'SURVEY_PUBLISHED',
  'SURVEY_CLOSED',
  'SURVEY_DELETED',
  'RESPONSE_SUBMITTED',
  'EMAIL_VERIFIED',
  'RESULTS_EMAILED',
  'RESPONSE_DELETED',
  'LINK_GENERATED',
] as const;
export type SurveyLogEvent = (typeof SURVEY_LOG_EVENTS)[number];

export const SURVEY_LOG_SOURCES = ['WEBSITE', 'APP', 'CRM_MANUAL', 'CRM_LINK', 'EARN_WEBSITE', 'PORTAL', 'MCP'] as const;
export type SurveyLogSource = (typeof SURVEY_LOG_SOURCES)[number];

const surveyLogSchema = new Schema(
  {
    channel: { type: String, enum: SURVEY_LOG_CHANNELS, required: true, index: true },
    event: { type: String, enum: SURVEY_LOG_EVENTS, required: true, index: true },
    source: { type: String, enum: SURVEY_LOG_SOURCES, required: true },
    survey_id: { type: String, default: null, index: true },
    survey_title: { type: String, default: '' },
    /** External audience or internal kind (VENUE, HOST, ...). */
    audience: { type: String, default: null },
    response_id: { type: String, default: null },
    respondent_name: { type: String, default: null },
    respondent_email: { type: String, default: null },
    user_id: { type: String, default: null },
    lead_entity: { type: String, default: null },
    lead_id: { type: String, default: null },
    actor_id: { type: String, default: null },
    detail: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } }
);

surveyLogSchema.index({ channel: 1, created_at: -1 });

export type ISurveyLog = InferSchemaType<typeof surveyLogSchema> & { _id: Types.ObjectId; created_at: Date };
export const SurveyLogModel = model('SurveyLog', surveyLogSchema);
