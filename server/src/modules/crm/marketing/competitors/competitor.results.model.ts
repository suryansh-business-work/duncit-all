import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import {
  CANDIDATE_STATUSES,
  DIMENSIONS,
  JOB_STATUSES,
  LEVELS,
  ORIGINS,
  SOURCE_OWNERS,
  SUGGESTION_AREAS,
  SUGGESTION_STATUSES,
} from './competitor.types';

const timestamps = { createdAt: 'created_at', updatedAt: 'updated_at' } as const;

const dimensionSchema = new Schema(
  {
    key: { type: String, enum: DIMENSIONS, required: true },
    /** Null: nothing published measures it. */
    score: { type: Number, default: null },
    weight: { type: Number, default: 0 },
  },
  { _id: false }
);

/** One subject's score for one business on one day; the last day's row is the current score. */
const scoreSchema = new Schema(
  {
    business_id: { type: String, required: true },
    owner: { type: String, enum: SOURCE_OWNERS, required: true },
    owner_id: { type: String, required: true },
    name: { type: String, default: '' },
    /** 'yyyy-MM-dd' in the admin's time zone. */
    day: { type: String, required: true },
    overall: { type: Number, default: null },
    /** How much of the weight rests on something measured, 0-100. */
    coverage_pct: { type: Number, default: 0 },
    rank: { type: Number, default: null },
    dimensions: { type: [dimensionSchema], default: [] },
    metrics: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps, minimize: false }
);
scoreSchema.index({ business_id: 1, owner: 1, owner_id: 1, day: 1 }, { unique: true });
scoreSchema.index({ business_id: 1, day: -1 });

const evidenceSchema = new Schema({ label: { type: String, default: '' }, url: { type: String, default: '' } }, { _id: false });

const pointSchema = new Schema(
  {
    area: { type: String, enum: SUGGESTION_AREAS, default: 'OTHER' },
    title: { type: String, default: '' },
    competitors_do: { type: String, default: '' },
    we_do: { type: String, default: '' },
    gap: { type: String, default: '' },
    recommendation: { type: String, default: '' },
    impact: { type: String, enum: LEVELS, default: 'MEDIUM' },
    competitor_ids: { type: [String], default: [] },
    evidence: { type: [evidenceSchema], default: [] },
  },
  { _id: false }
);

/** One AI comparison of a business with its competitors. Kept as history; the newest is the current one. */
const analysisSchema = new Schema(
  {
    business_id: { type: String, required: true },
    headline: { type: String, default: '' },
    summary: { type: String, default: '' },
    points: { type: [pointSchema], default: [] },
    strengths: { type: [String], default: [] },
    weaknesses: { type: [String], default: [] },
    opportunities: { type: [String], default: [] },
    threats: { type: [String], default: [] },
    /** The scores it was made on: our own and each competitor's. */
    own_score: { type: Number, default: null },
    scores: { type: [new Schema({ owner_id: String, name: String, overall: Number }, { _id: false })], default: [] },
    suggestion_count: { type: Number, default: 0 },
    run_id: { type: String, default: '' },
    created_by: { type: String, default: '' },
  },
  { timestamps, minimize: false }
);
analysisSchema.index({ business_id: 1, created_at: -1 });

const suggestionSchema = new Schema(
  {
    business_id: { type: String, required: true, index: true },
    title: { type: String, required: true },
    detail: { type: String, default: '' },
    /** What the competitors do that it rests on. */
    why: { type: String, default: '' },
    area: { type: String, enum: SUGGESTION_AREAS, default: 'OTHER', index: true },
    impact: { type: String, enum: LEVELS, default: 'MEDIUM' },
    effort: { type: String, enum: LEVELS, default: 'MEDIUM' },
    /** 3 high … 1 low, so the table can order what the words cannot. */
    impact_rank: { type: Number, default: 2 },
    status: { type: String, enum: SUGGESTION_STATUSES, default: 'NEW', index: true },
    origin: { type: String, enum: ORIGINS, default: 'FOUND' },
    competitor_ids: { type: [String], default: [], index: true },
    evidence: { type: [evidenceSchema], default: [] },
    assignee_id: { type: String, default: '' },
    due_at: { type: Date, default: null },
    note: { type: String, default: '' },
    /** The same idea again is counted, not added a second time. */
    key: { type: String, required: true },
    times_suggested: { type: Number, default: 1 },
    last_suggested_at: { type: Date, default: null },
    done_at: { type: Date, default: null },
    created_by: { type: String, default: '' },
    updated_by: { type: String, default: '' },
  },
  { timestamps, minimize: false }
);
suggestionSchema.index({ business_id: 1, key: 1 }, { unique: true });

/** A possible competitor a search of the internet found, waiting on a person. */
const candidateSchema = new Schema(
  {
    business_id: { type: String, required: true, index: true },
    name: { type: String, required: true },
    website: { type: String, default: '' },
    links: { type: [String], default: [] },
    city: { type: String, default: '' },
    why: { type: String, default: '' },
    fit_score: { type: Number, default: null },
    snippet: { type: String, default: '' },
    status: { type: String, enum: CANDIDATE_STATUSES, default: 'NEW', index: true },
    competitor_id: { type: String, default: '' },
    key: { type: String, required: true },
    search_id: { type: String, default: '' },
    decided_by: { type: String, default: '' },
    decided_at: { type: Date, default: null },
  },
  { timestamps, minimize: false }
);
candidateSchema.index({ business_id: 1, key: 1 }, { unique: true });

const searchSchema = new Schema(
  {
    business_id: { type: String, required: true, index: true },
    brief: { type: String, default: '' },
    queries: { type: [String], default: [] },
    status: { type: String, enum: JOB_STATUSES, default: 'RUNNING' },
    found: { type: Number, default: 0 },
    added: { type: Number, default: 0 },
    error: { type: String, default: '' },
    finished_at: { type: Date, default: null },
    created_by: { type: String, default: '' },
  },
  { timestamps, minimize: false }
);
// One search at a time: each spends search credits.
searchSchema.index({ status: 1 }, { unique: true, partialFilterExpression: { status: 'RUNNING' } });

type WithId<T> = T & { _id: Types.ObjectId; created_at?: Date; updated_at?: Date };

export type CompetitorScoreDoc = WithId<InferSchemaType<typeof scoreSchema>>;
export type CompetitorAnalysisDoc = WithId<InferSchemaType<typeof analysisSchema>>;
export type CompetitorSuggestionDoc = WithId<InferSchemaType<typeof suggestionSchema>>;
export type CompetitorCandidateDoc = WithId<InferSchemaType<typeof candidateSchema>>;
export type CompetitorSearchDoc = WithId<InferSchemaType<typeof searchSchema>>;

export const CompetitorScoreModel = model('CompetitorScore', scoreSchema, 'competitor_scores');
export const CompetitorAnalysisModel = model('CompetitorAnalysis', analysisSchema, 'competitor_analyses');
export const CompetitorSuggestionModel = model('CompetitorSuggestion', suggestionSchema, 'competitor_suggestions');
export const CompetitorCandidateModel = model('CompetitorCandidate', candidateSchema, 'competitor_candidates');
export const CompetitorSearchModel = model('CompetitorSearch', searchSchema, 'competitor_searches');
