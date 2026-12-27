import mongoose, { Schema, type Document } from 'mongoose';

/**
 * One export of a reel: every time Reel Studio renders a file, whether the
 * browser tab rendered it (BROWSER) or a GitHub Actions runner did because an
 * MCP client or the studio asked for a cloud render (CLOUD).
 *
 * The record exists from the moment the render starts, so a failed or
 * abandoned export is still on the list with its reason. Once the file is on
 * the VPS (`reel.export.store.ts`) the record is READY and carries its size
 * and download link; deleting the record deletes the file.
 *
 *   QUEUED     a cloud render waiting for its runner
 *   RENDERING  frames being drawn (the browser, or the runner)
 *   UPLOADING  the finished file on its way to the VPS
 *   READY      stored; `stored_name` is the file
 *   FAILED     stopped with `error`
 *   CANCELLED  the operator stopped it
 */

export const REEL_EXPORT_STATUSES = ['QUEUED', 'RENDERING', 'UPLOADING', 'READY', 'FAILED', 'CANCELLED'] as const;
export type ReelExportStatus = (typeof REEL_EXPORT_STATUSES)[number];

export const REEL_EXPORT_ENGINES = ['BROWSER', 'CLOUD'] as const;
export type ReelExportEngine = (typeof REEL_EXPORT_ENGINES)[number];

/** Still going: a record in one of these can move on; the rest are final. */
export const ACTIVE_EXPORT_STATUSES: readonly ReelExportStatus[] = ['QUEUED', 'RENDERING', 'UPLOADING'];

export interface IReelExport extends Document {
  project_id: string;
  /** The reel's name when it was exported; the record outlives a rename or a delete. */
  project_name: string;
  engine: ReelExportEngine;
  status: ReelExportStatus;
  /** The name the file downloads under. */
  file_name: string;
  /** The file on the VPS; '' until an upload is admitted. */
  stored_name: string;
  container: string;
  mime_type: string;
  video_codec: string;
  width: number;
  height: number;
  fps: number;
  duration_ms: number;
  scale: number;
  muted: boolean;
  /** Measured on disk once the upload lands; the uploader's claim before that. */
  size_bytes: number;
  /** 0–1, reported by a cloud runner while it renders. */
  progress: number;
  error: string;
  requested_by_user_id: string;
  requested_by_email: string;
  /** CLOUD: the GitHub Actions run, once the runner reports it. */
  run_url: string;
  /** CLOUD: sha256 of the one-time credential the runner was handed; never returned. */
  render_token_hash: string;
  render_token_expires_at: Date | null;
  /** CLOUD: when the current attempt was handed to GitHub; its queue limit runs from here. */
  dispatched_at: Date | null;
  /** CLOUD: 1, or 2 after the one re-dispatch; part of the run's name, so a run is matched to its attempt. */
  dispatch_attempt: number;
  completed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const schema = new Schema<IReelExport>(
  {
    project_id: { type: String, required: true },
    project_name: { type: String, default: '' },
    engine: { type: String, enum: REEL_EXPORT_ENGINES, required: true },
    status: { type: String, enum: REEL_EXPORT_STATUSES, required: true },
    file_name: { type: String, default: '' },
    stored_name: { type: String, default: '' },
    container: { type: String, default: 'mp4' },
    mime_type: { type: String, default: 'video/mp4' },
    video_codec: { type: String, default: '' },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    fps: { type: Number, default: 0 },
    duration_ms: { type: Number, default: 0 },
    scale: { type: Number, default: 1 },
    muted: { type: Boolean, default: false },
    size_bytes: { type: Number, default: 0 },
    progress: { type: Number, default: 0 },
    error: { type: String, default: '' },
    requested_by_user_id: { type: String, default: '' },
    requested_by_email: { type: String, default: '' },
    run_url: { type: String, default: '' },
    render_token_hash: { type: String, default: '', select: false },
    render_token_expires_at: { type: Date, default: null },
    dispatched_at: { type: Date, default: null },
    dispatch_attempt: { type: Number, default: 1 },
    completed_at: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'reel_exports' }
);

// The studio lists one reel's exports, newest first.
schema.index({ project_id: 1, created_at: -1 });
// The staleness pass looks for records still going past their deadline.
schema.index({ status: 1, updated_at: 1 });

export const ReelExportModel =
  (mongoose.models.ReelExport as mongoose.Model<IReelExport> | undefined) ?? mongoose.model<IReelExport>('ReelExport', schema);
