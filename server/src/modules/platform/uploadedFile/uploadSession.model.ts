import { Schema, model, type Document } from 'mongoose';
import { MEDIA_STORES, MEDIA_VISIBILITIES, type MediaVisibility, type UploadStorage } from '@modules/platform/upload/mediaStore';
import type { MediaFileSource } from './uploadedFile.model';

/**
 * An upload that takes more than one request: a one-time link waiting for its
 * file, or a chunked upload collecting its parts.
 *
 * In the database rather than in this process (as the browser's tickets are):
 * a link is handed to a person or a script that uses it minutes later, and it
 * must survive the deploy that happens in between. It also answers "where did
 * my file end up?" afterwards, for the caller that never saw the POST's reply.
 *
 * The link's token is kept only as a hash. Expired sessions are swept with
 * their parts (uploadSession.service.ts); the TTL index is the backstop.
 */

export const UPLOAD_SESSION_KINDS = ['LINK', 'CHUNKED'] as const;
export type UploadSessionKind = (typeof UPLOAD_SESSION_KINDS)[number];

export const UPLOAD_SESSION_STATUSES = ['OPEN', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED'] as const;
export type UploadSessionStatus = (typeof UPLOAD_SESSION_STATUSES)[number];

export interface IUploadSession extends Document {
  kind: UploadSessionKind;
  status: UploadSessionStatus;
  token_hash?: string;
  user_id: string;
  folder: string;
  storage: UploadStorage;
  visibility: MediaVisibility;
  file_name: string;
  mime_type: string;
  description: string;
  /** The Upload Settings the file is held to. */
  settings_surface: string;
  /** The record's attribution, fixed by the authenticated call that opened the session. */
  surface: string;
  origin: string;
  source: MediaFileSource;
  total_chunks: number;
  received: number[];
  received_bytes: number;
  checksum: string;
  /** The stored file (media_files id), once COMPLETED. */
  media_file_id: string | null;
  error: string;
  expires_at: Date;
  created_at: Date;
  updated_at: Date;
}

/** Kept this long past its expiry so its outcome can still be asked for. */
const KEEP_SECONDS = 24 * 60 * 60;

const uploadSessionSchema = new Schema<IUploadSession>(
  {
    kind: { type: String, enum: UPLOAD_SESSION_KINDS, required: true },
    status: { type: String, enum: UPLOAD_SESSION_STATUSES, default: 'OPEN' },
    token_hash: { type: String },
    user_id: { type: String, required: true },
    folder: { type: String, required: true },
    storage: { type: String, enum: ['AUTO', ...MEDIA_STORES], default: 'AUTO' },
    visibility: { type: String, enum: MEDIA_VISIBILITIES, default: 'PUBLIC' },
    file_name: { type: String, default: '' },
    mime_type: { type: String, default: '' },
    description: { type: String, default: '' },
    settings_surface: { type: String, default: 'PORTALS' },
    surface: { type: String, default: '' },
    origin: { type: String, default: '' },
    source: { type: String, default: 'UPLOAD' },
    total_chunks: { type: Number, default: 0 },
    received: { type: [Number], default: [] },
    received_bytes: { type: Number, default: 0 },
    checksum: { type: String, default: '' },
    media_file_id: { type: String, default: null },
    error: { type: String, default: '' },
    expires_at: { type: Date, required: true },
  },
  { collection: 'upload_sessions', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

uploadSessionSchema.index({ token_hash: 1 }, { unique: true, partialFilterExpression: { token_hash: { $type: 'string' } } });
uploadSessionSchema.index({ user_id: 1, status: 1 });
uploadSessionSchema.index({ expires_at: 1 }, { expireAfterSeconds: KEEP_SECONDS });

export const UploadSessionModel = model<IUploadSession>('UploadSession', uploadSessionSchema);
