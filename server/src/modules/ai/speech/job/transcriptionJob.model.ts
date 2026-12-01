import { Schema, model, type Types } from 'mongoose';
import { MEDIA_REF_KINDS, SPEECH_ERROR_CODES, SPEECH_LANES, SPEECH_PROVIDERS, SPEECH_STATUSES, SPEECH_TASKS, type SpeechErrorCode, type SpeechLane, type SpeechProviderKey, type SpeechStatus, type SpeechTask } from '../speech.constants';
import type { SpeechMediaRef } from '../speech.types';

/**
 * One recording on its way to a transcript. The row is the queue: a worker
 * claims it with a lease, so a restart or a second server process carries on
 * where the first one stopped and never does the same work twice at once.
 */

export interface SpeechJobOptions {
  task: SpeechTask;
  language: string;
  /** '' is the engine's own default. */
  model: string;
  word_timestamps: boolean;
  diarize: boolean;
  denoise: boolean;
  analyze: boolean;
}

export interface SpeechJobFields {
  integration: string;
  portal: string;
  source_id: string;
  media: SpeechMediaRef;
  options: SpeechJobOptions;
  /** Names the same request: one job per key while it is active, and a finished one is answered again. */
  request_key: string;
  lane: SpeechLane;
  priority: number;
  status: SpeechStatus;
  /** True until it finishes; what the one-per-request index is limited to. */
  active: boolean;
  progress: number;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  checksum: string;
  requested_by: string;
  provider: SpeechProviderKey | null;
  model: string;
  detected_language: string;
  duration_ms: number;
  processing_ms: number;
  queue_ms: number;
  transcript_id: Types.ObjectId | null;
  analysis_id: Types.ObjectId | null;
  /** The words came from an identical recording already transcribed. */
  from_cache: boolean;
  diarization: string;
  error_code: SpeechErrorCode | '';
  error_message: string;
  attempts: number;
  next_run_at: Date;
  cancel_requested: boolean;
  /** Whether the owner has been handed the result (or the failure). */
  delivered: boolean;
  delivery_attempts: number;
  lease_owner: string;
  lease_until: Date | null;
  started_at: Date | null;
  completed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export type LeanSpeechJob = SpeechJobFields & { _id: Types.ObjectId };

const optionsSchema = new Schema<SpeechJobOptions>(
  {
    task: { type: String, enum: SPEECH_TASKS, default: 'TRANSCRIBE' },
    language: { type: String, default: 'auto' },
    model: { type: String, default: '' },
    word_timestamps: { type: Boolean, default: true },
    diarize: { type: Boolean, default: false },
    denoise: { type: Boolean, default: false },
    analyze: { type: Boolean, default: false },
  },
  { _id: false }
);

const mediaSchema = new Schema<SpeechMediaRef>(
  { kind: { type: String, enum: MEDIA_REF_KINDS, required: true }, value: { type: String, required: true } },
  { _id: false }
);

const speechJobSchema = new Schema<SpeechJobFields>(
  {
    integration: { type: String, required: true },
    portal: { type: String, default: '' },
    source_id: { type: String, default: '' },
    media: { type: mediaSchema, required: true },
    options: { type: optionsSchema, default: () => ({}) },
    request_key: { type: String, required: true },
    lane: { type: String, enum: SPEECH_LANES, default: 'BATCH' },
    priority: { type: Number, default: 5 },
    status: { type: String, enum: SPEECH_STATUSES, default: 'QUEUED' },
    active: { type: Boolean, default: true },
    progress: { type: Number, default: 0 },
    file_name: { type: String, default: '' },
    mime_type: { type: String, default: '' },
    size_bytes: { type: Number, default: 0 },
    checksum: { type: String, default: '' },
    requested_by: { type: String, default: '' },
    provider: { type: String, enum: [...SPEECH_PROVIDERS, null], default: null },
    model: { type: String, default: '' },
    detected_language: { type: String, default: '' },
    duration_ms: { type: Number, default: 0 },
    processing_ms: { type: Number, default: 0 },
    queue_ms: { type: Number, default: 0 },
    transcript_id: { type: Schema.Types.ObjectId, default: null },
    analysis_id: { type: Schema.Types.ObjectId, default: null },
    from_cache: { type: Boolean, default: false },
    diarization: { type: String, default: '' },
    error_code: { type: String, enum: [...SPEECH_ERROR_CODES, ''], default: '' },
    error_message: { type: String, default: '' },
    attempts: { type: Number, default: 0 },
    next_run_at: { type: Date, default: () => new Date() },
    cancel_requested: { type: Boolean, default: false },
    delivered: { type: Boolean, default: false },
    delivery_attempts: { type: Number, default: 0 },
    lease_owner: { type: String, default: '' },
    lease_until: { type: Date, default: null },
    started_at: { type: Date, default: null },
    completed_at: { type: Date, default: null },
  },
  { collection: 'speech_jobs', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// What the worker asks for: the next job that may run, best first.
speechJobSchema.index({ status: 1, priority: 1, next_run_at: 1 });
// One active job per request, whoever asks and however often.
speechJobSchema.index(
  { request_key: 1 },
  { unique: true, name: 'one_active_request', partialFilterExpression: { active: true } }
);
speechJobSchema.index({ request_key: 1, created_at: -1 });
speechJobSchema.index({ integration: 1, source_id: 1, created_at: -1 });
speechJobSchema.index({ requested_by: 1, created_at: -1 });
speechJobSchema.index({ transcript_id: 1 });
speechJobSchema.index({ created_at: -1 });

export const SpeechJobModel = model<SpeechJobFields>('SpeechJob', speechJobSchema);
