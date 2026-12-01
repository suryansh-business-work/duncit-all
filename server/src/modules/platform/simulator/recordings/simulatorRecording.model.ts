import { Schema, model, type Document } from 'mongoose';
import { ACTOR_KINDS, RECORDING_STATUSES, SIMULATOR_ENVIRONMENTS, type ActorKind, type RecordingStatus, type SimulatorEnvironment } from '../simulator.constants';

export const PRIVACY_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type PrivacyStatus = (typeof PRIVACY_STATUSES)[number];

export interface RecordedInteraction {
  at_ms: number;
  type: string;
  actor: ActorKind;
  /** Where on the picture, from 0 to 1. */
  x: number;
  y: number;
  label: string;
}

/**
 * One real recording of one browser. The file itself is the immutable original:
 * nothing edits it, and every edit is a timeline that points at it.
 */
export interface ISimulatorRecording extends Document {
  title: string;
  owner_id: string;
  session_id: string;
  correlation_id: string;
  application_key: string;
  application_name: string;
  environment: SimulatorEnvironment;
  device_name: string;
  account_label: string;
  status: RecordingStatus;
  preset: string;
  aspect: string;
  width: number;
  height: number;
  fps: number;
  /** What the browser really painted; smaller than width × height means the file is upscaled. */
  native_width: number;
  native_height: number;
  duration_ms: number;
  size_bytes: number;
  codec: string;
  checksum: string;
  /** `vps-private:<name>`; '' until the file is here. */
  file_id: string;
  poster_file_id: string;
  markers: { at_ms: number; label: string }[];
  interactions: RecordedInteraction[];
  idle: { start_ms: number; end_ms: number }[];
  voice_notes: { media_id: string; at_ms: number; note: string; created_at: Date }[];
  pause_reason: string;
  /** How often the finished file could not be brought here. */
  collect_failures: number;
  error_code: string;
  error_message: string;
  /** Seen by everybody who may view recordings, not only its owner. */
  shared: boolean;
  privacy_status: PrivacyStatus;
  privacy_reviewer_id: string;
  privacy_note: string;
  privacy_reviewed_at: Date | null;
  retention_until: Date;
  started_at: Date;
  finished_at: Date | null;
  deleted_at: Date | null;
  deleted_by_id: string;
  created_at: Date;
  updated_at: Date;
}

const text = { type: String, default: '' };
const number = { type: Number, default: 0 };
const date = { type: Date, default: null };
const span = { start_ms: Number, end_ms: Number };

const simulatorRecordingSchema = new Schema<ISimulatorRecording>(
  {
    title: { type: String, required: true, trim: true },
    owner_id: { type: String, required: true },
    session_id: { type: String, required: true },
    correlation_id: text,
    application_key: text,
    application_name: text,
    environment: { type: String, enum: SIMULATOR_ENVIRONMENTS, required: true },
    device_name: text,
    account_label: text,
    status: { type: String, enum: RECORDING_STATUSES, required: true },
    preset: text,
    aspect: text,
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    fps: { type: Number, required: true },
    native_width: number,
    native_height: number,
    duration_ms: number,
    size_bytes: number,
    codec: text,
    checksum: text,
    file_id: text,
    poster_file_id: text,
    markers: { type: [{ at_ms: Number, label: String, _id: false }], default: [] },
    interactions: {
      type: [{ at_ms: Number, type: { type: String }, actor: { type: String, enum: ACTOR_KINDS }, x: Number, y: Number, label: String, _id: false }],
      default: [],
    },
    idle: { type: [{ ...span, _id: false }], default: [] },
    voice_notes: { type: [{ media_id: String, at_ms: Number, note: String, created_at: Date, _id: false }], default: [] },
    pause_reason: text,
    collect_failures: number,
    error_code: text,
    error_message: text,
    shared: { type: Boolean, default: false },
    privacy_status: { type: String, enum: PRIVACY_STATUSES, default: 'PENDING' },
    privacy_reviewer_id: text,
    privacy_note: text,
    privacy_reviewed_at: date,
    retention_until: { type: Date, required: true },
    started_at: { type: Date, required: true },
    finished_at: date,
    deleted_at: date,
    deleted_by_id: text,
  },
  { collection: 'simulator_recordings', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

simulatorRecordingSchema.index({ status: 1, created_at: -1 });
simulatorRecordingSchema.index({ owner_id: 1, created_at: -1 });
simulatorRecordingSchema.index({ session_id: 1 });
simulatorRecordingSchema.index({ status: 1, retention_until: 1 });

export const SimulatorRecordingModel = model<ISimulatorRecording>('SimulatorRecording', simulatorRecordingSchema);
