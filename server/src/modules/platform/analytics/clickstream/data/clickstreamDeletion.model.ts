import { Schema, model, type Document } from 'mongoose';

/**
 * A deletion dry run (spec §14 steps 2–4): what the spec would delete, counted,
 * kept for 30 minutes. Executing names the preview, so what runs is exactly
 * what the person saw and confirmed — the spec is not sent twice.
 */
export interface DeletionCount {
  data_type: string;
  rows: number;
  bytes: number;
  files: number;
  action: 'DELETE' | 'UNSET';
}

export interface IDeletionPreview extends Document {
  environment: string;
  spec: Record<string, unknown>;
  scope_text: string;
  counts: DeletionCount[];
  /** The moment the scope was fixed: rows created after it are never in it. */
  as_of: Date;
  actor_id: string;
  executed_job_id: string;
  created_at: Date;
}

const PREVIEW_TTL_SECONDS = 30 * 60;

const previewSchema = new Schema<IDeletionPreview>(
  {
    environment: { type: String, required: true },
    spec: { type: Schema.Types.Mixed, required: true },
    scope_text: { type: String, default: '' },
    counts: { type: [{ data_type: String, rows: Number, bytes: Number, files: Number, action: String, _id: false }], default: [] },
    as_of: { type: Date, required: true },
    actor_id: { type: String, required: true },
    executed_job_id: { type: String, default: '' },
  },
  { collection: 'clickstream_deletion_previews', timestamps: { createdAt: 'created_at', updatedAt: false }, minimize: false }
);

previewSchema.index({ created_at: 1 }, { expireAfterSeconds: PREVIEW_TTL_SECONDS });

export const DeletionPreviewModel = model<IDeletionPreview>('ClickstreamDeletionPreview', previewSchema);
