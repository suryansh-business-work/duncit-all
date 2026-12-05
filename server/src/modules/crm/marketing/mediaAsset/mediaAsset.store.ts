import { randomUUID } from 'node:crypto';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { isOwnMediaUrl } from '@utils/url';
import { uploadCapBytes } from '@modules/platform/upload/upload.service';
import { mimeFromFileName } from '@modules/platform/upload/mediaKind';
import { vpsPathFromUrl } from '@modules/platform/upload/vpsMediaStore';
import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import { importUploadFromUrl } from '@modules/platform/uploadedFile/uploadedFile.import';
import { storeManagedUpload, type StoredUpload } from '@modules/platform/uploadedFile/uploadedFile.store';
import { uploadedFileService } from '@modules/platform/uploadedFile/uploadedFile.service';
import type { UploadRecordMeta } from '@modules/platform/uploadedFile/uploadedFile.origin';
import { fetchImage } from '../podPromo/banner/banner.images';
import { badField } from './mediaAsset.errors';
import { downloadPublicImage, httpsUrl } from './mediaAsset.download';
import { downloadDriveFile, driveFileFor, driveFileIdOf } from './mediaAsset.drive';
import { fileStem, ingestImage, inspectImage, libraryFolder, thumbnailOf, type Ingested } from './mediaAsset.ingest';
import { FAMILY_WORDS, MEDIA_LIMITS, familyOf, isImageKind, type MediaAssetKind, type MediaAssetStore, type MediaStorageChoice } from './mediaAsset.types';

/**
 * Every way a file reaches the Media Library, and the store it ends up in.
 *
 * - An upload the console already made (an ImageKit or a Duncit VPS `/media/`
 *   address) is read, measured and kept where it is.
 * - A Google Drive file link is downloaded with Duncit's Drive account.
 * - Any other https link is downloaded under the SSRF rules.
 *
 * Downloaded files go to the store the person chose (AUTO: ImageKit up to its
 * 20 MB ceiling, the VPS above) through the managed-upload path, so they show
 * in the Uploads console like any other file. A picture keeps the banner
 * bounds (format, sides, 10 MB) and is checked BEFORE it is stored; a video or
 * sound file is held to the Upload Settings caps.
 */

export interface IngestRequest {
  name: string;
  kind: MediaAssetKind;
  storage: MediaStorageChoice;
  userId: string;
  meta: UploadRecordMeta;
}

export type IngestedMedia = Ingested & { storage: MediaAssetStore };

/** Library uploads are staff uploads: the PORTALS Upload Settings apply. */
const SURFACE = 'PORTALS';

export const storeOfUrl = (url: string): MediaAssetStore => (isOwnMediaUrl(url) ? 'VPS' : 'IMAGEKIT');

const isImagekitUrl = (url: URL) => /(^|\.)imagekit\.io$/i.test(url.hostname);

/** ImageKit makes a frame of any video it holds; the VPS store makes none. */
function previewOf(url: string, kind: MediaAssetKind): string {
  if (isImageKind(kind)) return storeOfUrl(url) === 'IMAGEKIT' ? thumbnailOf(url) : url;
  if (kind === 'VIDEO' && storeOfUrl(url) === 'IMAGEKIT') return `${url.split('?')[0]}/ik-thumbnail.jpg`;
  return '';
}

function assertFamily(mime: string, kind: MediaAssetKind): void {
  const family = familyOf(kind);
  if (!mime.startsWith(`${family}/`)) throw badField('url', `That file is ${mime || 'of an unknown type'}; the kind ${kind} needs ${FAMILY_WORDS[family]}.`);
}

/** A file the console already uploaded, read off our own store. */
async function fromOwnStore(url: URL, req: IngestRequest): Promise<IngestedMedia> {
  if (isImageKind(req.kind)) {
    const local = vpsPathFromUrl(url.href);
    const bytes = local ? await fsp.readFile(local).catch(() => null) : await fetchImage(url.href);
    if (!bytes) throw badField('url', 'That image could not be read from the Duncit media store.');
    const { info } = await inspectImage(bytes);
    return { url: url.href, thumbnail_url: previewOf(url.href, req.kind), file_id: '', ...info, source: 'UPLOAD', source_url: '', storage: storeOfUrl(url.href) };
  }
  const record = await MediaFileModel.findOne({ url: url.href, status: 'ACTIVE' }).lean();
  const mime = record?.mime_type || mimeFromFileName(url.pathname);
  assertFamily(mime, req.kind);
  return {
    url: url.href,
    thumbnail_url: previewOf(url.href, req.kind),
    file_id: record?.file_id ?? '',
    mime,
    width: record?.width ?? 0,
    height: record?.height ?? 0,
    size_bytes: record?.size_bytes ?? 0,
    source: 'UPLOAD',
    source_url: '',
    storage: storeOfUrl(url.href),
  };
}

/** The stored copy as a library file. */
function fromStored(stored: StoredUpload, req: IngestRequest, source: Ingested['source'], sourceUrl: string): IngestedMedia {
  if (!stored.public_url) throw badField('url', 'The file was kept privately, so it cannot be used in the library.');
  return {
    url: stored.public_url,
    thumbnail_url: previewOf(stored.public_url, req.kind),
    file_id: stored.file_id,
    mime: stored.mime_type,
    width: stored.width ?? 0,
    height: stored.height ?? 0,
    size_bytes: stored.size_bytes,
    source,
    source_url: sourceUrl,
    storage: stored.storage,
  };
}

/** Keep a file already on this server's disk in the chosen store. */
const keep = (filePath: string, fileName: string, mimeType: string, req: IngestRequest) =>
  storeManagedUpload({
    filePath,
    fileName,
    mimeType,
    folder: libraryFolder(),
    storage: req.storage,
    surface: SURFACE,
    userId: req.userId,
    meta: { ...req.meta, source: req.meta.source === 'MCP' ? 'MCP' : 'IMPORT', imported: true },
  });

/** A temp path that is removed whatever happens inside `work`. */
async function withTemp<T>(work: (tmp: string) => Promise<T>): Promise<T> {
  const tmp = path.join(os.tmpdir(), `duncit-media-${randomUUID()}`);
  try {
    return await work(tmp);
  } finally {
    await fsp.unlink(tmp).catch(() => undefined);
  }
}

/** A picture from a public link, kept on the VPS (or wherever AUTO puts it) — checked before it is stored. */
async function imageToStore(url: URL, req: IngestRequest): Promise<IngestedMedia> {
  const download = await downloadPublicImage(url);
  const { ext } = await inspectImage(download.bytes);
  return withTemp(async (tmp) => {
    await fsp.writeFile(tmp, download.bytes);
    return fromStored(await keep(tmp, `${fileStem(req.name)}.${ext}`, download.content_type, req), req, 'LINK', url.href);
  });
}

/** A video or sound file from a public link; a file of the wrong family is removed again. */
async function mediaToStore(url: URL, req: IngestRequest): Promise<IngestedMedia> {
  const stored = await importUploadFromUrl({ url: url.href, folder: libraryFolder(), fileName: fileStem(req.name), storage: req.storage, userId: req.userId, meta: req.meta });
  try {
    assertFamily(stored.mime_type, req.kind);
  } catch (error) {
    await uploadedFileService.remove(stored.id, `Not ${FAMILY_WORDS[familyOf(req.kind)]} for the Media Library.`, { actorId: req.userId, origin: req.meta.origin, surface: req.meta.surface });
    throw error;
  }
  return fromStored(stored, req, 'LINK', url.href);
}

/** A Google Drive file, downloaded with Duncit's Drive account into the chosen store. */
async function fromDrive(fileId: string, raw: string, req: IngestRequest): Promise<IngestedMedia> {
  const entry = await driveFileFor(fileId, req.kind);
  const image = isImageKind(req.kind);
  const cap = image ? MEDIA_LIMITS.bytes : await uploadCapBytes(entry.name, SURFACE);
  return withTemp(async (tmp) => {
    await downloadDriveFile(entry, tmp, cap);
    if (image) await inspectImage(await fsp.readFile(tmp));
    return fromStored(await keep(tmp, entry.name, entry.mime_type, req), req, 'DRIVE', raw.trim());
  });
}

export async function ingestMedia(raw: string, req: IngestRequest): Promise<IngestedMedia> {
  const driveId = driveFileIdOf(raw);
  if (driveId) return fromDrive(driveId, raw, req);
  const url = httpsUrl(raw);
  const own = isImagekitUrl(url) || isOwnMediaUrl(url.href);
  // Pictures to ImageKit keep the library's first path exactly (ingestImage).
  if (isImageKind(req.kind) && (isImagekitUrl(url) || (!own && req.storage !== 'VPS'))) {
    return { ...(await ingestImage(raw, req)), storage: 'IMAGEKIT' };
  }
  if (own) return fromOwnStore(url, req);
  return isImageKind(req.kind) ? imageToStore(url, req) : mediaToStore(url, req);
}
