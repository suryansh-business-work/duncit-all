import mongoose from 'mongoose';
import { logs } from '@observability/log';
import { mediaKindOf, recordedMimeType } from '@modules/platform/upload/mediaKind';
import { effectiveVisibility, type MediaStoreName, type MediaVisibility } from '@modules/platform/upload/mediaStore';
import {
  MediaFileEventModel,
  MediaFileModel,
  type IMediaFile,
  type MediaFileAction,
} from './uploadedFile.model';
import { normalizeRecordSurface, type UploadRecordMeta } from './uploadedFile.origin';

/**
 * The writes behind the Uploads portal, made beside every upload.
 *
 * Fire-and-forget by contract: `recordUploadedFile` returns at once and its
 * write never throws, so a database hiccup costs a missing row, never a failed
 * or slower upload. Failures are logged with the URL so a gap can be traced.
 */

export interface RecordUploadInput {
  store: MediaStoreName;
  url: string;
  fileId: string;
  fileName: string;
  folder?: string | null;
  mimeType?: string | null;
  sizeBytes: number;
  width?: number | null;
  height?: number | null;
  visibility?: MediaVisibility;
  /** sha-256 of the bytes as sent. */
  checksum?: string;
  description?: string;
  meta?: UploadRecordMeta;
  /** Set for a file that existed before it was recorded (the backfill). */
  createdAt?: Date | null;
}

const MAX_NOTE = 500;

const firstAction = (meta: UploadRecordMeta): MediaFileAction => {
  if (meta.source === 'BACKFILL') return 'BACKFILLED';
  return meta.imported || meta.source === 'IMPORT' ? 'IMPORTED' : 'UPLOADED';
};

const positiveOrNull = (value: number | null | undefined): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : null;

/** The record's fields, before the store and file id that identify it. */
export function recordFields(input: RecordUploadInput) {
  const meta = input.meta ?? {};
  const mime = recordedMimeType(meta.mimeType || input.mimeType, input.fileName);
  return {
    kind: mediaKindOf(mime, input.fileName),
    status: 'ACTIVE' as const,
    source: meta.source ?? 'UPLOAD',
    url: input.url,
    file_name: input.fileName,
    folder: input.folder ?? '',
    mime_type: mime,
    size_bytes: Math.max(0, Math.round(input.sizeBytes || 0)),
    visibility: effectiveVisibility(input.folder, input.visibility),
    checksum: input.checksum ?? '',
    description: input.description ?? '',
    width: positiveOrNull(input.width),
    height: positiveOrNull(input.height),
    surface: normalizeRecordSurface(meta.surface),
    origin: (meta.origin ?? '').slice(0, 200),
    uploaded_by_id: meta.userId ?? null,
    ...(input.createdAt ? { created_at: input.createdAt, updated_at: input.createdAt } : {}),
  };
}

/**
 * Write one record and its first event. Idempotent per store + file id: a file
 * recorded twice (a retried call, a backfill racing an upload) keeps its first
 * record and gains no second event. Resolves true when a record was added.
 */
export async function writeUploadedFile(input: RecordUploadInput): Promise<boolean> {
  if (mongoose.connection.readyState !== 1) return false;
  try {
    const fields = recordFields(input);
    let id: string | null;
    if (input.fileId) {
      const res = await MediaFileModel.updateOne(
        { store: input.store, file_id: input.fileId },
        { $setOnInsert: fields },
        { upsert: true, timestamps: !input.createdAt }
      );
      id = res.upsertedId ? String(res.upsertedId) : null;
    } else {
      id = String((await MediaFileModel.create({ ...fields, store: input.store, file_id: '' }))._id);
    }
    if (!id) return false;
    const meta = input.meta ?? {};
    await MediaFileEventModel.create({
      file_id: id,
      action: firstAction(meta),
      actor_id: meta.userId ?? null,
      origin: fields.origin,
      surface: fields.surface,
      note: '',
    });
    return true;
  } catch (error) {
    logs.server.error('uploadedFile', 'record', { error, url: input.url, store: input.store });
    return false;
  }
}

/** Record an upload without holding it up. */
export function recordUploadedFile(input: RecordUploadInput): void {
  writeUploadedFile(input).catch(() => undefined);
}

export interface DeleteAttribution {
  actorId?: string | null;
  origin?: string;
  surface?: string;
  reason?: string;
}

/**
 * Mark one record DELETED and log the event — only when it was still ACTIVE,
 * so a delete that two people send at once is recorded once. Resolves the
 * record as it now stands, or null when it was not active.
 */
export async function markRecordDeleted(
  filter: Record<string, unknown>,
  who: DeleteAttribution
): Promise<IMediaFile | null> {
  const reason = (who.reason ?? '').trim().slice(0, MAX_NOTE);
  const doc = await MediaFileModel.findOneAndUpdate(
    { ...filter, status: 'ACTIVE' },
    { $set: { status: 'DELETED', deleted_by_id: who.actorId ?? null, deleted_at: new Date(), delete_reason: reason } },
    { new: true }
  );
  if (!doc) return null;
  await MediaFileEventModel.create({
    file_id: doc._id,
    action: 'DELETED',
    actor_id: who.actorId ?? null,
    origin: (who.origin ?? '').slice(0, 200),
    surface: normalizeRecordSurface(who.surface),
    note: reason,
  });
  return doc;
}

/**
 * Mark the records of files removed somewhere else (the media drawer, an app
 * build, a reel export) DELETED. Never throws: the files are already gone, and
 * a missing history row must not fail the call that removed them.
 */
export async function writeDeletedFiles(input: DeleteAttribution & { store: MediaStoreName; fileIds: string[] }): Promise<number> {
  const ids = [...new Set(input.fileIds.filter(Boolean))];
  if (!ids.length || mongoose.connection.readyState !== 1) return 0;
  let marked = 0;
  try {
    for (const fileId of ids) {
      if (await markRecordDeleted({ store: input.store, file_id: fileId }, input)) marked += 1;
    }
  } catch (error) {
    logs.server.error('uploadedFile', 'recordDeleted', { error, store: input.store, count: ids.length });
  }
  return marked;
}

/** Record deletions without holding up the call that made them. */
export function recordDeletedFiles(input: DeleteAttribution & { store: MediaStoreName; fileIds: string[] }): void {
  writeDeletedFiles(input).catch(() => undefined);
}

/** Append one event to a record's history (a rescan). */
export async function appendFileEvent(input: {
  fileId: string;
  action: MediaFileAction;
  actorId?: string | null;
  origin?: string;
  surface?: string;
  note?: string;
}): Promise<void> {
  await MediaFileEventModel.create({
    file_id: input.fileId,
    action: input.action,
    actor_id: input.actorId ?? null,
    origin: (input.origin ?? '').slice(0, 200),
    surface: normalizeRecordSurface(input.surface),
    note: (input.note ?? '').slice(0, MAX_NOTE),
  });
}
