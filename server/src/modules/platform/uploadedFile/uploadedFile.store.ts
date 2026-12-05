import { createHash } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { GraphQLError } from 'graphql';
import sharp from 'sharp';
import { logs } from '@observability/log';
import { mediaScanService } from '@modules/ai/aiMonitoring/aiMonitoring.service';
import { headOfFile, isSocialMime, verifyFile } from '@modules/platform/upload/fileSignature';
import { mediaLibraryService } from '@modules/platform/upload/mediaLibrary.service';
import {
  chooseMediaStore,
  effectiveVisibility,
  type MediaVisibility,
  type UploadStorage,
} from '@modules/platform/upload/mediaStore';
import { UPLOAD_MAX_BYTES } from '@modules/platform/upload/uploadLimits';
import { uploadSpooledFileToImagekit } from '@modules/platform/upload/upload.service';
import {
  deleteVpsFile,
  deleteVpsPrivateFile,
  vpsNameFromFileId,
  vpsPathFromFileId,
  vpsPrivateNameFromFileId,
} from '@modules/platform/upload/vpsMediaStore';
import { MediaFileModel, type IMediaFile } from './uploadedFile.model';
import { appendFileEvent, writeUploadedFile, type RecordUploadInput } from './uploadedFile.recorder';
import type { UploadRecordMeta } from './uploadedFile.origin';

/**
 * One file, already on this server's disk, stored because somebody asked for it
 * to be: an upload link, content an AI client sent, an import, a finished
 * chunked upload. All four end here, so they share one set of rules:
 *
 *   real type (its bytes) → Upload Settings (size, format; a picture keeps its
 *   full quality, never resized or recompressed) →
 *   duplicate check (sha-256) → the chosen store → the record, waited for.
 *
 * The record is written before the caller is answered: the answer's `id` is
 * the file's row in the Uploads console, so there has to be one. When it cannot
 * be written the stored copy is removed again rather than left unaccounted for.
 */

export interface ManagedUpload {
  filePath: string;
  fileName: string;
  /** The type the sender declared, checked against the content. */
  mimeType?: string | null;
  /** The RESOLVED folder. */
  folder: string;
  storage?: UploadStorage | null;
  visibility?: MediaVisibility | null;
  description?: string | null;
  /** The Upload Settings the file is held to (PORTALS | MOBILE | MWEB). */
  surface: string;
  userId: string;
  meta: UploadRecordMeta;
}

/** What every managed upload answers, whichever way the file came. */
export interface StoredUpload {
  id: string;
  file_id: string;
  /** The permanent https link; null for a PRIVATE file, which has none. */
  public_url: string | null;
  storage: IMediaFile['store'];
  visibility: MediaVisibility;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  folder: string;
  description: string;
  checksum_sha256: string;
  /** A picture's size in pixels; null for anything else. */
  width: number | null;
  height: number | null;
  /** True when this exact file was already there, and that copy was returned. */
  duplicate: boolean;
  /** Whether Instagram and Facebook publishing can take `public_url`. */
  social_media_ready: boolean;
  created_at: string;
  /** The names the first version of importUploadFromUrl answered with. */
  url: string;
  fileId: string;
  thumbnailUrl: string | null;
}

export const MAX_DESCRIPTION = 500;

export function toStoredUpload(doc: IMediaFile, duplicate = false): StoredUpload {
  const visibility = effectiveVisibility(doc.folder, doc.visibility);
  const isPublic = visibility === 'PUBLIC';
  return {
    id: String(doc._id),
    file_id: doc.file_id,
    public_url: isPublic ? doc.url : null,
    storage: doc.store,
    visibility,
    file_name: doc.file_name,
    mime_type: doc.mime_type,
    size_bytes: doc.size_bytes,
    folder: doc.folder,
    description: doc.description ?? '',
    checksum_sha256: doc.checksum ?? '',
    width: doc.width ?? null,
    height: doc.height ?? null,
    duplicate,
    social_media_ready: isPublic && isSocialMime(doc.mime_type),
    created_at: new Date(doc.created_at).toISOString(),
    url: doc.url,
    fileId: doc.file_id,
    thumbnailUrl: null,
  };
}

/** A picture's size in pixels, read from its header; nulls for anything sharp cannot read (a video, a PDF). */
export async function pictureSize(filePath: string, mimeType: string): Promise<{ width: number | null; height: number | null }> {
  if (!mimeType.startsWith('image/')) return { width: null, height: null };
  const meta = await sharp(filePath, { failOn: 'none' })
    .metadata()
    .catch(() => null);
  return { width: meta?.width ?? null, height: meta?.height ?? null };
}

export async function sha256OfFile(filePath: string): Promise<string> {
  const hash = createHash('sha256');
  await pipeline(fs.createReadStream(filePath), hash);
  return hash.digest('hex');
}

async function stillOnDisk(doc: IMediaFile): Promise<boolean> {
  if (doc.store !== 'VPS') return true;
  const target = vpsPathFromFileId(doc.file_id);
  return target !== null && (await fsp.stat(target).catch(() => null)) !== null;
}

/**
 * The same bytes, already kept in the same store, folder and visibility. A
 * private file only ever matches its own uploader's copy: telling somebody that
 * a file they hold is already here would tell them somebody else has it too.
 */
async function findDuplicate(
  checksum: string,
  where: { store: IMediaFile['store']; folder: string; visibility: MediaVisibility; userId: string }
): Promise<IMediaFile | null> {
  const doc = await MediaFileModel.findOne({
    checksum,
    status: 'ACTIVE',
    store: where.store,
    folder: where.folder,
    visibility: where.visibility,
    ...(where.visibility === 'PRIVATE' ? { uploaded_by_id: where.userId } : {}),
  }).sort({ created_at: 1 });
  return doc && (await stillOnDisk(doc)) ? doc : null;
}

/** Take back a stored copy whose record could not be written. */
async function removeStoredCopy(store: IMediaFile['store'], fileId: string): Promise<void> {
  if (store === 'IMAGEKIT') {
    await mediaLibraryService.removeOne(fileId);
    return;
  }
  const publicName = vpsNameFromFileId(fileId);
  if (publicName) await deleteVpsFile(publicName);
  const privateName = vpsPrivateNameFromFileId(fileId);
  if (privateName) await deleteVpsPrivateFile(privateName);
}

async function writeRecord(record: RecordUploadInput): Promise<IMediaFile> {
  await writeUploadedFile(record);
  const doc = await MediaFileModel.findOne({ store: record.store, file_id: record.fileId });
  if (doc) return doc;
  await removeStoredCopy(record.store, record.fileId).catch((error: unknown) => {
    logs.server.error('uploadedFile', 'rollback', { error, store: record.store, fileId: record.fileId });
  });
  throw new GraphQLError('The upload could not be recorded, so it was not kept. Please try again.', {
    extensions: { code: 'INTERNAL_SERVER_ERROR' },
  });
}

/** The file's size, refused when it is empty or over the hard ceiling (the admin's caps apply after). */
async function checkedSize(filePath: string): Promise<number> {
  const { size } = await fsp.stat(filePath);
  if (size > 0 && size <= UPLOAD_MAX_BYTES) return size;
  const message = size > 0 ? `The file is larger than ${UPLOAD_MAX_BYTES / (1024 * 1024)} MB.` : 'The file is empty.';
  throw new GraphQLError(`file: ${message}`, { extensions: { code: 'BAD_USER_INPUT', field: 'file' } });
}

export async function storeManagedUpload(input: ManagedUpload): Promise<StoredUpload> {
  const bytes = await checkedSize(input.filePath);
  const verified = verifyFile(await headOfFile(input.filePath), input.fileName, input.mimeType);
  const storage = input.storage ?? 'AUTO';
  const visibility = effectiveVisibility(input.folder, input.visibility ?? 'PUBLIC');
  const checksum = await sha256OfFile(input.filePath);
  const size = await pictureSize(input.filePath, verified.mimeType);

  const store = chooseMediaStore(bytes, input.folder, storage);
  const existing = await findDuplicate(checksum, { store, folder: input.folder, visibility, userId: input.userId });
  if (existing) {
    await appendFileEvent({
      fileId: String(existing._id),
      action: 'DUPLICATE',
      actorId: input.userId,
      origin: input.meta.origin,
      surface: input.meta.surface,
      note: verified.fileName,
    });
    return toStoredUpload(existing, true);
  }

  // Held in an object: the assignment happens inside the store's own callback.
  const captured: { record?: RecordUploadInput } = {};
  const { uploaded, fileName, isImage } = await uploadSpooledFileToImagekit({
    filePath: input.filePath,
    fileName: verified.fileName,
    bytes,
    folder: input.folder,
    surface: input.surface,
    storage,
    visibility,
    keepQuality: true,
    meta: { ...input.meta, mimeType: undefined },
    record: (record) => {
      captured.record = record;
    },
  });
  if (!captured.record) throw new Error('The store answered without describing the file it kept');
  const doc = await writeRecord({
    ...captured.record,
    width: size.width ?? captured.record.width,
    height: size.height ?? captured.record.height,
    visibility,
    checksum,
    description: (input.description ?? '').trim().slice(0, MAX_DESCRIPTION),
  });
  // Best-effort AI image monitoring, as for every other way an image comes in. Never a private one.
  if (isImage && visibility === 'PUBLIC') {
    mediaScanService
      .record({ url: uploaded.url, fileName, folder: input.folder, surface: input.surface, userId: input.userId })
      .catch(() => undefined);
  }
  return { ...toStoredUpload(doc), thumbnailUrl: uploaded.thumbnailUrl ?? null };
}
