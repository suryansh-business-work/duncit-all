import { Schema, model, type Types } from 'mongoose';

/**
 * What was read from a transcript: what AI wrote about it, what was measured
 * from its times, and what a reviewer changed. Kept apart from the CRM's lead
 * quality score on purpose: this is about a conversation, not about a lead.
 */

export const ANALYSIS_STATUSES = ['READY', 'FAILED'] as const;
export type AnalysisStatus = (typeof ANALYSIS_STATUSES)[number];

export const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH'] as const;
export type Severity = (typeof SEVERITIES)[number];

export interface QuestionAnswer {
  question: string;
  answer: string;
  at_ms: number | null;
}

export interface ActionItem {
  text: string;
  owner: string;
  due: string;
  at_ms: number | null;
}

/** One coaching note, tied to a line that was really said. */
export interface Suggestion {
  at_ms: number | null;
  original: string;
  issue: string;
  explanation: string;
  improved: string;
  evidence: string;
  severity: Severity;
  confidence: number;
}

export interface CriterionScore {
  key: string;
  label: string;
  weight: number;
  /** 0 to 100; null when it could not be judged from this transcript. */
  score: number | null;
  reason: string;
  /** Why there is no score: NEEDS_SPEAKERS or NO_EVIDENCE; '' when there is one. */
  unavailable: string;
  override: number | null;
  override_note: string;
}

export interface SpeakerMetric {
  speaker: string;
  speaking_ms: number;
  share: number;
  words: number;
}

export interface ConversationMetrics {
  duration_ms: number;
  speech_ms: number;
  silence_ms: number;
  words: number;
  words_per_minute: number | null;
  long_pauses: { at_ms: number; ms: number }[];
  filler_words: { word: string; count: number }[];
  repeated_phrases: { phrase: string; count: number }[];
  questions: number;
  /** Everything that needs to know who spoke. Null when the transcript does not say. */
  speakers: SpeakerMetric[] | null;
  overlaps: { at_ms: number; ms: number }[] | null;
  interruptions: number | null;
}

export interface AnalysisFields {
  transcript_id: Types.ObjectId;
  job_id: Types.ObjectId;
  /** The transcript's revision it was read from; an older one is out of date. */
  transcript_revision: number;
  status: AnalysisStatus;
  error: string;
  model: string;
  summary: string;
  key_points: string[];
  questions: QuestionAnswer[];
  unresolved_questions: string[];
  objections: string[];
  requirements: string[];
  outcome: string;
  commitments: string[];
  action_items: ActionItem[];
  next_communication: string;
  suggestions: Suggestion[];
  criteria: CriterionScore[];
  metrics: ConversationMetrics;
  /** 0 to 100 over the criteria that could be judged; null when none could. */
  score: number | null;
  /** Share of the weights that could be judged, 0 to 100. */
  coverage: number;
  reviewed_by: string;
  reviewed_at: Date | null;
  review_note: string;
  requested_by: string;
  created_at: Date;
  updated_at: Date;
}

export type LeanAnalysis = AnalysisFields & { _id: Types.ObjectId };

const analysisSchema = new Schema<AnalysisFields>(
  {
    transcript_id: { type: Schema.Types.ObjectId, required: true },
    job_id: { type: Schema.Types.ObjectId, required: true },
    transcript_revision: { type: Number, default: 0 },
    status: { type: String, enum: ANALYSIS_STATUSES, required: true },
    error: { type: String, default: '' },
    model: { type: String, default: '' },
    summary: { type: String, default: '' },
    key_points: { type: [String], default: [] },
    questions: { type: Schema.Types.Mixed, default: () => [] },
    unresolved_questions: { type: [String], default: [] },
    objections: { type: [String], default: [] },
    requirements: { type: [String], default: [] },
    outcome: { type: String, default: '' },
    commitments: { type: [String], default: [] },
    action_items: { type: Schema.Types.Mixed, default: () => [] },
    next_communication: { type: String, default: '' },
    suggestions: { type: Schema.Types.Mixed, default: () => [] },
    criteria: { type: Schema.Types.Mixed, default: () => [] },
    metrics: { type: Schema.Types.Mixed, default: {} },
    score: { type: Number, default: null },
    coverage: { type: Number, default: 0 },
    reviewed_by: { type: String, default: '' },
    reviewed_at: { type: Date, default: null },
    review_note: { type: String, default: '' },
    requested_by: { type: String, default: '' },
  },
  { collection: 'speech_analyses', minimize: false, timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

analysisSchema.index({ transcript_id: 1 }, { unique: true });
analysisSchema.index({ created_at: -1 });

export const AnalysisModel = model<AnalysisFields>('SpeechAnalysis', analysisSchema);
