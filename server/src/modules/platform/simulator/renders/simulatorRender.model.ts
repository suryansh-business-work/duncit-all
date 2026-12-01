import { Schema, model, type Document } from 'mongoose';
import { RENDER_STATUSES, type RenderStatus } from '../simulator.constants';

/**
 * One request to make a file of one revision of a video. The queue is this
 * collection: a job waits, runs one at a time on the render worker, and is
 * retried on its own; one that keeps failing is DEAD and waits for a person.
 */
export interface ISimulatorRender extends Document {
  project_id: string;
  project_name: string;
  revision: number;
  owner_id: string;
  status: RenderStatus;
  progress: number;
  width: number;
  height: number;
  fps: number;
  crf: number;
  /** The same revision in the same shape is the same job. */
  idempotency_key: string;
  attempts: number;
  /** Not before this moment; how a retry waits its turn. */
  run_after: Date;
  timeline: unknown;
  duration_ms: number;
  size_bytes: number;
  codec: string;
  checksum: string;
  file_id: string;
  poster_file_id: string;
  subtitles_file_id: string;
  error_code: string;
  error_message: string;
  started_at: Date | null;
  finished_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const text = { type: String, default: '' };
const number = { type: Number, default: 0 };
const date = { type: Date, default: null };

const simulatorRenderSchema = new Schema<ISimulatorRender>(
  {
    project_id: { type: String, required: true },
    project_name: text,
    revision: { type: Number, required: true },
    owner_id: { type: String, required: true },
    status: { type: String, enum: RENDER_STATUSES, default: 'QUEUED' },
    progress: number,
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    fps: { type: Number, required: true },
    crf: { type: Number, default: 19 },
    idempotency_key: { type: String, required: true },
    attempts: number,
    run_after: { type: Date, required: true },
    timeline: { type: Schema.Types.Mixed, default: {} },
    duration_ms: number,
    size_bytes: number,
    codec: text,
    checksum: text,
    file_id: text,
    poster_file_id: text,
    subtitles_file_id: text,
    error_code: text,
    error_message: text,
    started_at: date,
    finished_at: date,
  },
  { collection: 'simulator_renders', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

simulatorRenderSchema.index({ status: 1, run_after: 1, created_at: 1 });
simulatorRenderSchema.index({ owner_id: 1, created_at: -1 });
simulatorRenderSchema.index({ project_id: 1, created_at: -1 });
// One live or finished job per idempotency key; a failed one may be asked for again.
simulatorRenderSchema.index(
  { idempotency_key: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ['QUEUED', 'PREPARING', 'PROCESSING', 'RENDERING', 'VALIDATING', 'UPLOADING', 'COMPLETED'] } } }
);

export const SimulatorRenderModel = model<ISimulatorRender>('SimulatorRender', simulatorRenderSchema);
