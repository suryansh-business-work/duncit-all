import { Schema, model, type Document, Types } from 'mongoose';

/**
 * Session replay and screen recording, as files plus a row each (spec §6–7).
 * The bytes live in the VPS private store (storage/clickstreamBlobs.ts),
 * gzipped; these rows say what each file is, so the player can fetch them in
 * order and say where the gaps are, and retention can find what to delete.
 *
 * - DOM: mWeb's sanitized DOM snapshot and incremental mutations (rrweb, inputs
 *   masked on the device, sensitive screens never recorded), in chunks.
 * - UI_STATE: the apps' state deltas — the screen, the tracked components'
 *   boxes, scroll offsets, touches — enough to redraw a wireframe, never pixels.
 * - SNAPSHOT: a UI hierarchy snapshot of an app screen (structure, no text values).
 */

export const REPLAY_KINDS = ['DOM', 'UI_STATE', 'SNAPSHOT'] as const;
export type ReplayKind = (typeof REPLAY_KINDS)[number];

export interface IReplayChunk extends Document {
  session_id: string;
  kind: ReplayKind;
  seq: number;
  platform: string;
  app_version: string;
  user_id: Types.ObjectId | null;
  device_id: string;
  screen: string;
  started_at: Date;
  ended_at: Date;
  event_count: number;
  bytes: number;
  file: string;
  created_at: Date;
}

const chunkSchema = new Schema<IReplayChunk>(
  {
    session_id: { type: String, required: true },
    kind: { type: String, enum: REPLAY_KINDS, required: true },
    seq: { type: Number, required: true, min: 0 },
    platform: { type: String, default: '' },
    app_version: { type: String, default: '' },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    device_id: { type: String, required: true },
    screen: { type: String, default: '' },
    started_at: { type: Date, required: true },
    ended_at: { type: Date, required: true },
    event_count: { type: Number, default: 0 },
    bytes: { type: Number, default: 0 },
    file: { type: String, required: true },
  },
  { collection: 'clickstream_replay_chunks', timestamps: { createdAt: 'created_at', updatedAt: false } }
);

// A chunk resent after a dropped answer is the same chunk.
chunkSchema.index({ session_id: 1, kind: 1, seq: 1 }, { unique: true });
chunkSchema.index({ created_at: 1, kind: 1 });
chunkSchema.index({ user_id: 1, created_at: -1 });

export const ReplayChunkModel = model<IReplayChunk>('ClickstreamReplayChunk', chunkSchema);

export const RECORDING_STATUSES = ['RECORDING', 'COMPLETE', 'STOPPED_LIMIT'] as const;
export type RecordingStatus = (typeof RECORDING_STATUSES)[number];

export interface RecordingFile {
  seq: number;
  name: string;
  frames: number;
  bytes: number;
  from_ms: number;
  to_ms: number;
}

export interface IRecording extends Document {
  /** Made on the device; the same key from the same device is the same recording. */
  recording_key: string;
  session_id: string;
  platform: string;
  app_version: string;
  user_id: Types.ObjectId | null;
  device_id: string;
  screen: string;
  fps: number;
  width: number;
  height: number;
  started_at: Date;
  ended_at: Date;
  frames: number;
  bytes: number;
  files: RecordingFile[];
  status: RecordingStatus;
  stop_reason: string;
  /** Why it was recorded: the trigger (SAMPLED, ERROR, AUTHORIZED_USER). */
  trigger: string;
  created_at: Date;
  updated_at: Date;
}

const recordingSchema = new Schema<IRecording>(
  {
    recording_key: { type: String, required: true },
    session_id: { type: String, required: true },
    platform: { type: String, default: '' },
    app_version: { type: String, default: '' },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    device_id: { type: String, required: true },
    screen: { type: String, default: '' },
    fps: { type: Number, default: 1 },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    started_at: { type: Date, required: true },
    ended_at: { type: Date, required: true },
    frames: { type: Number, default: 0 },
    bytes: { type: Number, default: 0 },
    files: {
      type: [{ seq: Number, name: String, frames: Number, bytes: Number, from_ms: Number, to_ms: Number, _id: false }],
      default: [],
    },
    status: { type: String, enum: RECORDING_STATUSES, default: 'RECORDING' },
    stop_reason: { type: String, default: '' },
    trigger: { type: String, default: 'SAMPLED' },
  },
  { collection: 'clickstream_recordings', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

recordingSchema.index({ device_id: 1, recording_key: 1 }, { unique: true });
recordingSchema.index({ created_at: 1 });
recordingSchema.index({ user_id: 1, created_at: -1 });
recordingSchema.index({ session_id: 1 });

export const RecordingModel = model<IRecording>('ClickstreamRecording', recordingSchema);
