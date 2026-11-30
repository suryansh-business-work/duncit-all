import { Schema, model, type Document, type Types } from 'mongoose';
import { MEDIA_KINDS, type MediaKindName } from '@modules/platform/upload/mediaKind';
import { MEDIA_STORES, MEDIA_VISIBILITIES, type MediaStoreName, type MediaVisibility } from '@modules/platform/upload/mediaStore';

/**
 * Every file uploaded anywhere on Duncit — images, videos, documents, reel
 * exports, app builds — and its history: who put it there, when, from where,
 * and who removed it. Read by the Uploads portal (uploads.duncit.com).
 *
 * Written fire-and-forget beside the upload (uploadedFile.recorder.ts), so a
 * record that fails to land never fails the upload it describes. Database
 * backups are private and never recorded.
 */

export const MEDIA_FILE_STATUSES = ['ACTIVE', 'DELETED'] as const;
export type MediaFileStatus = (typeof MEDIA_FILE_STATUSES)[number];

export const MEDIA_FILE_SOURCES = ['UPLOAD', 'IMPORT', 'REEL_EXPORT', 'APP_BUILD', 'MCP', 'BACKFILL'] as const;
export type MediaFileSource = (typeof MEDIA_FILE_SOURCES)[number];

export const MEDIA_FILE_ACTIONS = ['UPLOADED', 'IMPORTED', 'DELETED', 'BACKFILLED', 'RESCANNED', 'DUPLICATE'] as const;
export type MediaFileAction = (typeof MEDIA_FILE_ACTIONS)[number];

export interface IMediaFile extends Document {
  store: MediaStoreName;
  kind: MediaKindName;
  status: MediaFileStatus;
  source: MediaFileSource;
  url: string;
  /** ImageKit's fileId, `vps:<name>`, `vps-private:<name>`, `app-builds/<name>` or `reel-exports/<name>`. Unique per store. */
  file_id: string;
  file_name: string;
  /** The resolved folder the file belongs to (the VPS store itself is flat). */
  folder: string;
  mime_type: string;
  size_bytes: number;
  /** Who may open it. Records made before it existed have none: see effectiveVisibility. */
  visibility?: MediaVisibility;
  /** sha-256 of the bytes as they were sent (before any compression); '' when not taken. */
  checksum?: string;
  description?: string;
  width?: number | null;
  height?: number | null;
  /** PORTALS | MOBILE | MWEB | MCP | SYSTEM | '' */
  surface: string;
  /** Host the request came from (admin.duncit.com, MOBILE app, mcp, ci) — '' when unknown. */
  origin: string;
  uploaded_by_id?: string | null;
  deleted_by_id?: string | null;
  deleted_at?: Date | null;
  delete_reason?: string;
  created_at: Date;
  updated_at: Date;
}

const mediaFileSchema = new Schema<IMediaFile>(
  {
    store: { type: String, enum: MEDIA_STORES, required: true },
    kind: { type: String, enum: MEDIA_KINDS, default: 'OTHER' },
    status: { type: String, enum: MEDIA_FILE_STATUSES, default: 'ACTIVE' },
    source: { type: String, enum: MEDIA_FILE_SOURCES, default: 'UPLOAD' },
    url: { type: String, required: true },
    file_id: { type: String, default: '' },
    file_name: { type: String, default: '' },
    folder: { type: String, default: '' },
    mime_type: { type: String, default: '' },
    size_bytes: { type: Number, default: 0 },
    visibility: { type: String, enum: MEDIA_VISIBILITIES, default: 'PUBLIC' },
    checksum: { type: String, default: '' },
    description: { type: String, default: '' },
    width: { type: Number, default: null },
    height: { type: Number, default: null },
    surface: { type: String, default: '' },
    origin: { type: String, default: '' },
    uploaded_by_id: { type: String, default: null },
    deleted_by_id: { type: String, default: null },
    deleted_at: { type: Date, default: null },
    delete_reason: { type: String, default: '' },
  },
  { collection: 'media_files', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

mediaFileSchema.index({ created_at: -1 });
mediaFileSchema.index({ status: 1, created_at: -1 });
mediaFileSchema.index({ store: 1 });
mediaFileSchema.index({ kind: 1 });
mediaFileSchema.index({ folder: 1 });
mediaFileSchema.index({ uploaded_by_id: 1, created_at: -1 });
mediaFileSchema.index({ url: 1 });
mediaFileSchema.index({ deleted_at: -1 }, { partialFilterExpression: { status: 'DELETED' } });
// Duplicate detection: only records that carry a checksum.
mediaFileSchema.index({ checksum: 1 }, { partialFilterExpression: { checksum: { $type: 'string', $gt: '' } } });
// One record per stored file: what makes a re-recorded upload and the backfill idempotent.
mediaFileSchema.index(
  { store: 1, file_id: 1 },
  { unique: true, partialFilterExpression: { file_id: { $type: 'string', $gt: '' } } }
);

export const MediaFileModel = model<IMediaFile>('MediaFile', mediaFileSchema);

/** One thing that happened to a file. Append-only. */
export interface IMediaFileEvent extends Document {
  file_id: Types.ObjectId;
  action: MediaFileAction;
  actor_id?: string | null;
  origin: string;
  surface: string;
  note: string;
  created_at: Date;
}

const mediaFileEventSchema = new Schema<IMediaFileEvent>(
  {
    file_id: { type: Schema.Types.ObjectId, ref: 'MediaFile', required: true },
    action: { type: String, enum: MEDIA_FILE_ACTIONS, required: true },
    actor_id: { type: String, default: null },
    origin: { type: String, default: '' },
    surface: { type: String, default: '' },
    note: { type: String, default: '' },
  },
  { collection: 'media_file_events', timestamps: { createdAt: 'created_at', updatedAt: false } }
);

mediaFileEventSchema.index({ file_id: 1, created_at: 1 });

export const MediaFileEventModel = model<IMediaFileEvent>('MediaFileEvent', mediaFileEventSchema);
