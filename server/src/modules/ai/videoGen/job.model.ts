import mongoose, { Schema, type Document } from 'mongoose';
import {
  JOB_KINDS,
  JOB_STATUSES,
  VIDEO_ASPECTS,
  VIDEO_QUALITIES,
  type RenderParams,
  type VideoAspect,
  type VideoJobKind,
  type VideoJobStatus,
  type VideoQuality,
} from './videoGen.types';

/**
 * One clip to render on a paired computer.
 *
 * The queue is this collection: the bridge asks for work, and the job it is
 * given carries a LEASE that its reports keep alive. A server restart, a deploy
 * or a computer that slept loses nothing — the job is still here, and a lease
 * that ran out puts it back. `run_id` is also ComfyUI's own id for the prompt,
 * so a job handed over twice is found already rendered instead of rendered again.
 */

export interface JobProgress {
  /** A code the page has words for: WAITING_MEMORY, QUEUED, LOADING, SAMPLING, DECODING, SAVING, UPLOADING. */
  phase: string;
  step: number;
  steps: number;
  /** Prompts ahead of this one in ComfyUI, other people's included. */
  queue_position: number;
}

export interface JobResult {
  url: string;
  media_file_id: string;
  size_bytes: number;
  duration_ms: number;
  render_ms: number;
  gpu_name: string;
}

export interface IVideoJob extends Document {
  project_id: string;
  scene_id: string;
  kind: VideoJobKind;
  quality: VideoQuality;
  aspect: VideoAspect;
  profile_key: string;
  profile_label: string;
  device_id: string;
  user_id: string;
  user_email: string;
  run_id: string;
  params: RenderParams;
  status: VideoJobStatus;
  progress: JobProgress;
  /** The last preview frame, a small JPEG; cleared when the job ends. */
  preview: Buffer | null;
  lease_until: Date | null;
  attempts: number;
  /** How many times the clip was asked for again with less memory. */
  step_downs: number;
  cancel_requested: boolean;
  error_code: string;
  error: string;
  result: JobResult | null;
  started_at: Date | null;
  finished_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const paramsSchema = new Schema<RenderParams>(
  {
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    frames: { type: Number, required: true },
    fps: { type: Number, required: true },
    steps: { type: Number, required: true },
    cfg: { type: Number, required: true },
    shift: { type: Number, default: 0 },
    seed: { type: Number, required: true },
    prompt: { type: String, default: '' },
    negative: { type: String, default: '' },
    tiled: { type: Boolean, default: false },
  },
  { _id: false }
);

const progressSchema = new Schema<JobProgress>(
  {
    phase: { type: String, default: 'QUEUED' },
    step: { type: Number, default: 0 },
    steps: { type: Number, default: 0 },
    queue_position: { type: Number, default: 0 },
  },
  { _id: false }
);

const resultSchema = new Schema<JobResult>(
  {
    url: { type: String, default: '' },
    media_file_id: { type: String, default: '' },
    size_bytes: { type: Number, default: 0 },
    duration_ms: { type: Number, default: 0 },
    render_ms: { type: Number, default: 0 },
    gpu_name: { type: String, default: '' },
  },
  { _id: false }
);

const schema = new Schema<IVideoJob>(
  {
    project_id: { type: String, default: '' },
    scene_id: { type: String, default: '' },
    kind: { type: String, enum: JOB_KINDS, default: 'CLIP' },
    quality: { type: String, enum: VIDEO_QUALITIES, required: true },
    aspect: { type: String, enum: VIDEO_ASPECTS, required: true },
    profile_key: { type: String, required: true },
    profile_label: { type: String, default: '' },
    device_id: { type: String, required: true },
    user_id: { type: String, required: true },
    user_email: { type: String, default: '' },
    run_id: { type: String, required: true, unique: true },
    params: { type: paramsSchema, required: true },
    status: { type: String, enum: JOB_STATUSES, default: 'QUEUED' },
    progress: { type: progressSchema, default: () => ({ phase: 'QUEUED', step: 0, steps: 0, queue_position: 0 }) },
    preview: { type: Buffer, default: null, select: false },
    lease_until: { type: Date, default: null },
    attempts: { type: Number, default: 0 },
    step_downs: { type: Number, default: 0 },
    cancel_requested: { type: Boolean, default: false },
    error_code: { type: String, default: '' },
    error: { type: String, default: '' },
    result: { type: resultSchema, default: null },
    started_at: { type: Date, default: null },
    finished_at: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'video_gen_jobs' }
);

// The bridge's question: the oldest job waiting for this computer.
schema.index({ device_id: 1, status: 1, created_at: 1 });
// The page's question: one project's clips, newest first.
schema.index({ project_id: 1, created_at: -1 });
// The time estimate reads what this computer measured with this model.
schema.index({ device_id: 1, profile_key: 1, status: 1, finished_at: -1 });

export const VideoJobModel = (mongoose.models.VideoGenJob as mongoose.Model<IVideoJob> | undefined) ?? mongoose.model<IVideoJob>('VideoGenJob', schema);
