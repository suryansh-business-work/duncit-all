import { Schema, model, type Types } from 'mongoose';
import { SPEECH_PROVIDERS, SPEECH_TASKS, type SpeechProviderKey, type SpeechTask } from '../speech.constants';
import type { TranscriptSegment, TranscriptWord } from '../speech.types';

/**
 * The words of one recording. Each job has its own copy, so a correction made
 * for one call never changes another that happens to hold the same file.
 */

export interface TranscriptFields {
  job_id: Types.ObjectId;
  integration: string;
  source_id: string;
  checksum: string;
  /** What decides whether two requests for one file want the same words. */
  options_key: string;
  provider: SpeechProviderKey;
  model: string;
  task: SpeechTask;
  language: string;
  language_probability: number | null;
  duration_ms: number;
  text: string;
  segments: TranscriptSegment[];
  /** False when the provider gave no times. */
  timed: boolean;
  diarization: string;
  /** Names a person gave the speakers, by label. */
  speaker_names: Record<string, string>;
  redacted: boolean;
  edited: boolean;
  revision: number;
  edited_by: string;
  edited_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export type LeanTranscript = TranscriptFields & { _id: Types.ObjectId };

const wordSchema = new Schema<TranscriptWord>(
  { start_ms: Number, end_ms: Number, text: { type: String, default: '' }, confidence: { type: Number, default: null } },
  { _id: false }
);

const segmentSchema = new Schema<TranscriptSegment>(
  {
    start_ms: { type: Number, default: 0 },
    end_ms: { type: Number, default: 0 },
    text: { type: String, default: '' },
    speaker: { type: String, default: null },
    confidence: { type: Number, default: null },
    words: { type: [wordSchema], default: [] },
  },
  { _id: false }
);

const transcriptSchema = new Schema<TranscriptFields>(
  {
    job_id: { type: Schema.Types.ObjectId, required: true },
    integration: { type: String, required: true },
    source_id: { type: String, default: '' },
    checksum: { type: String, default: '' },
    options_key: { type: String, default: '' },
    provider: { type: String, enum: SPEECH_PROVIDERS, required: true },
    model: { type: String, default: '' },
    task: { type: String, enum: SPEECH_TASKS, default: 'TRANSCRIBE' },
    language: { type: String, default: '' },
    language_probability: { type: Number, default: null },
    duration_ms: { type: Number, default: 0 },
    text: { type: String, default: '' },
    segments: { type: [segmentSchema], default: [] },
    timed: { type: Boolean, default: true },
    diarization: { type: String, default: '' },
    speaker_names: { type: Schema.Types.Mixed, default: {} },
    redacted: { type: Boolean, default: false },
    edited: { type: Boolean, default: false },
    revision: { type: Number, default: 0 },
    edited_by: { type: String, default: '' },
    edited_at: { type: Date, default: null },
  },
  { collection: 'speech_transcripts', minimize: false, timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

transcriptSchema.index({ job_id: 1 }, { unique: true });
// The cache: an untouched transcript of the same bytes, asked for the same way.
transcriptSchema.index({ checksum: 1, options_key: 1, edited: 1, created_at: -1 });
transcriptSchema.index({ integration: 1, source_id: 1, created_at: -1 });
transcriptSchema.index({ created_at: -1 });

export const TranscriptModel = model<TranscriptFields>('SpeechTranscript', transcriptSchema);
