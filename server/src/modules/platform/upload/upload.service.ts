import crypto from 'node:crypto';
import { openAsBlob } from 'node:fs';
import fsp from 'node:fs/promises';
import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { outboundFetch } from '@utils/outboundFetch';
import { isStockLibraryHost, isTrustedMediaHost } from '@utils/url';
import { getUrlConfigs } from '../../../config/url-configs';
import { issueUploadTicket, type UploadTicketMeta } from './uploadTicket';
import { isPrivateUploadFolder, resolveUploadFolder } from './uploadFolder';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { mediaScanService } from '@modules/ai/aiMonitoring/aiMonitoring.service';
import { recordUploadedFile, type RecordUploadInput } from '@modules/platform/uploadedFile/uploadedFile.recorder';
import type { UploadRecordMeta } from '@modules/platform/uploadedFile/uploadedFile.origin';
import { chooseMediaStore, effectiveVisibility, type MediaVisibility, type UploadStorage } from './mediaStore';
import { storageForFolder } from './folderStorage';
import { saveToVps } from './vpsMediaStore';
import { mimeFromFileName } from './mediaKind';
import { UPLOAD_MAX_BYTES } from './uploadLimits';
import {
  getUploadSettingsSafe,
  isProcessableImage,
  processImageBytes,
  type CropRect,
} from './mediaProcessing';

const IMAGEKIT_UPLOAD_URL = 'https://upload.imagekit.io/api/v1/files/upload';

/**
 * The one place the ImageKit credentials are read. Also the media library's.
 *
 * ONE read for all three values, from ONE entry.
 *
 * They used to be three independent lookups — a separate
 * `findOne({ category, is_active, is_default })` per key. Three queries with
 * the same filter are only guaranteed to return the same document while
 * exactly one matches it; with two entries left active and default, Mongo may
 * answer them from different records, and the public key of one account gets
 * signed with the private key of another. ImageKit calls that an "invalid
 * signature parameter", which says nothing about where it came from — and the
 * Tech portal's test, which reads a single entry by id, could never reproduce
 * it.
 *
 * A signed request has to carry one credential set. This reads one record.
 */
export async function getImagekitConfig() {
  const entries = await EnvEntryModel.find({
    category: 'IMAGEKIT',
    is_active: true,
    is_default: true,
  }).lean();

  if (entries.length > 1) {
    const names = entries.map((entry: any) => entry.name).join(', ');
    logs.server.error('upload', 'getImagekitConfig', {
      error: `Multiple default ImageKit entries: ${names}`,
    });
    throw new GraphQLError(
      `More than one ImageKit entry is marked active and default (${names}). Uploads sign with one entry's private key and send another's public key, which ImageKit rejects as an invalid signature. Leave exactly one default in Tech portal → Environment Variables → ImageKit.`,
      { extensions: { code: 'CONFIG_ERROR' } }
    );
  }

  const config = (entries[0]?.config ?? {}) as Record<string, unknown>;
  const read = (field: string) => {
    const value = config[field];
    return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
  };
  return {
    publicKey: read('public_key'),
    privateKey: read('private_key'),
    urlEndpoint: read('url_endpoint'),
  };
}

/**
 * Nothing here signs an upload any more, and that is deliberate.
 *
 * ImageKit's browser upload authenticates with a public key plus an
 * HMAC-SHA1(privateKey, token+expire) signature. That only works while the two
 * keys are a matched pair from ONE account, and when they are not, ImageKit
 * rejects every upload as an "invalid signature parameter" — a message that
 * names neither key nor cause. Every upload now goes out over Basic auth with
 * the private key alone, which is one credential that either works or does not.
 *
 * The public key is consequently unused by any upload path. It stays a
 * configurable field (ImageKit's own client SDKs want it) but no upload, and no
 * test of an upload, may depend on it again.
 */

/**
 * Where the browser should send a file, and the one-shot pass that lets it.
 *
 * This used to return an ImageKit signature so the browser could upload straight
 * to ImageKit. That only works while the public and private keys are a matched
 * pair — and a mismatched pair fails every upload with a message that names no
 * cause, which is exactly what happened. Uploads now come through the server on
 * the private key alone, so there is no signature to get wrong and no public key
 * in play at all.
 *
 * `urlEndpoint` still comes back: callers render from it.
 */
export async function getImagekitAuth(userId: string, folder = '/uploads', surface = '', meta: UploadTicketMeta = {}) {
  const config = await getImagekitConfig();
  if (!config.privateKey) {
    throw new GraphQLError(
      'ImageKit is not configured. Add it in Tech portal → Environment Variables → ImageKit.',
      { extensions: { code: 'CONFIG_ERROR' } }
    );
  }
  const { serverUrl } = await getUrlConfigs();
  return {
    uploadUrl: `${serverUrl.replace(/\/$/, '')}/upload`,
    ticket: issueUploadTicket(userId, folder, 'imagekit', surface, '', meta),
    urlEndpoint: config.urlEndpoint,
  };
}

export interface ImagekitUploadResult {
  url: string;
  fileId: string;
  thumbnailUrl?: string;
}

/** What ImageKit says about a file it took, beyond the three fields callers get. */
interface ImagekitPosted extends ImagekitUploadResult {
  name?: string;
  width?: number;
  height?: number;
}

/** An upload by the server itself (a rendered banner, a voiceover) — nobody's request to attribute it to. */
const SYSTEM_UPLOAD: UploadRecordMeta = { surface: 'SYSTEM', source: 'UPLOAD' };

/**
 * What a refused ImageKit upload answers. A spent upload limit is told apart (`reason`), because trying the
 * same file again cannot work: the VPS store, or an address the file already has, can.
 */
function imagekitRefusal(reason: string): GraphQLError {
  const limit = reason.toLowerCase().includes('upload limit');
  const way = limit ? '. The ImageKit account has no uploads left: store the file on the VPS instead, or use an address it already has.' : '';
  return new GraphQLError(`ImageKit upload failed: ${reason}${way}`, {
    extensions: { code: 'UPSTREAM_ERROR', ...(limit ? { reason: 'IMAGEKIT_UPLOAD_LIMIT' } : {}) },
  });
}

/**
 * The ONE call that puts a file on ImageKit. Every upload — browser, native,
 * Pexels import, CI artifact, the Tech portal's test — ends up here, so there is
 * a single authentication mechanism to get right.
 *
 * `file` is a Blob rather than a Buffer because a Blob can be backed by a file
 * on disk (fs.openAsBlob), which is what lets a 150 MB build artifact stream
 * through without ever being held in memory.
 */
async function postToImagekit(
  privateKey: string,
  file: Blob,
  opts: { fileName: string; folder?: string; tags?: string[]; visibility?: MediaVisibility }
): Promise<ImagekitPosted> {
  if (!privateKey) {
    throw new GraphQLError('ImageKit is not configured', {
      extensions: { code: 'CONFIG_ERROR' },
    });
  }
  const form = new FormData();
  form.append('file', file, opts.fileName);
  form.append('fileName', opts.fileName);
  form.append('useUniqueFileName', 'true');
  // Callers resolve the owner's folder with the uploader in hand; this is the
  // floor under the ones that cannot (AI fills, status-report screenshots), so
  // nothing lands outside its environment's root. Resolving twice is a no-op.
  const folder = resolveUploadFolder(opts.folder);
  form.append('folder', folder);
  // Payment evidence is an ImageKit PRIVATE file: its URL serves nothing until
  // the server signs it (privateMedia.ts), so a leaked link is not the file.
  // A file uploaded as PRIVATE is one too, whatever its folder.
  if (effectiveVisibility(folder, opts.visibility) === 'PRIVATE') form.append('isPrivateFile', 'true');
  if (opts.tags?.length) form.append('tags', opts.tags.join(','));

  const auth = 'Basic ' + Buffer.from(privateKey + ':').toString('base64');
  // Through outboundFetch like every other outbound call: a handshake ImageKit
  // drops is retried once (the connect never landed, so nothing uploaded
  // twice), and what does fail says "ImageKit did not respond in time" rather
  // than the bare "fetch failed" this used to hand back.
  const res = await outboundFetch('ImageKit', IMAGEKIT_UPLOAD_URL, {
    method: 'POST',
    headers: { Authorization: auth },
    body: form as any,
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) throw imagekitRefusal(String(json?.message || res.statusText));
  return {
    url: json.url,
    fileId: json.fileId,
    thumbnailUrl: json.thumbnailUrl,
    name: json.name,
    width: json.width,
    height: json.height,
  };
}

/** The bytes of one upload, however they are held: their size, and the two ways to hand them on. */
interface UploadSource {
  size: number;
  /** For ImageKit: a Blob, disk-backed when the bytes are on disk. */
  blob: () => Promise<Blob>;
  /** For the VPS store: put the bytes at this path. */
  write: (destPath: string) => Promise<void>;
}

/** Where a caller wants its file kept, and who may open it. Both default to what uploads have always done. */
export interface StorePreference {
  storage?: UploadStorage;
  visibility?: MediaVisibility;
  /** Takes the record instead of the fire-and-forget write — for a caller that writes it itself and waits. */
  record?: (input: RecordUploadInput) => void;
}

interface StoreOptions extends StorePreference {
  fileName: string;
  folder?: string;
  tags?: string[];
  /** Who and where the upload is recorded as coming from (media_files). */
  meta?: UploadRecordMeta;
}

/**
 * Put one file in the store it belongs in and record it. ImageKit takes up to
 * its 20 MiB account ceiling; anything larger is kept on the VPS media store
 * with the same response shape (`fileId` = `vps:<name>`, no thumbnail), and a
 * private file over the ceiling is refused (chooseMediaStore). Every upload
 * that lands is recorded once, fire-and-forget, so recording never fails it.
 */
async function storeUpload(source: UploadSource, opts: StoreOptions): Promise<ImagekitUploadResult> {
  // Callers resolve the owner's folder with the uploader in hand; resolving
  // again is a no-op, and the store decision needs the final one.
  const folder = resolveUploadFolder(opts.folder);
  // What the caller asked for, else what the folder's owner chose, else AUTO.
  const storage = opts.storage ?? (await storageForFolder(folder));
  const store = chooseMediaStore(source.size, folder, storage);
  const visibility = effectiveVisibility(folder, opts.visibility);
  let result: ImagekitUploadResult;
  let posted: ImagekitPosted | null = null;
  if (store === 'VPS') {
    const saved = await saveToVps({ fileName: opts.fileName, size: source.size, write: source.write, visibility });
    result = { url: saved.url, fileId: saved.fileId };
  } else {
    const { privateKey } = await getImagekitConfig();
    posted = await postToImagekit(privateKey, await source.blob(), { ...opts, folder });
    result = { url: posted.url, fileId: posted.fileId, thumbnailUrl: posted.thumbnailUrl };
  }
  const record = opts.record ?? recordUploadedFile;
  record({
    store,
    ...(visibility === 'PRIVATE' ? { visibility } : {}),
    url: result.url,
    fileId: result.fileId,
    fileName: posted?.name || opts.fileName,
    folder,
    sizeBytes: source.size,
    width: posted?.width,
    height: posted?.height,
    meta: opts.meta ?? SYSTEM_UPLOAD,
  });
  return result;
}

/**
 * Server-side upload. Used when importing a URL (e.g. a Pexels stock photo) —
 * the server fetches the file, then stores it so it ends up on our CDN (or, over
 * ImageKit's ceiling, on the VPS media store) rather than being hot-linked.
 *
 * `privateKey` overrides the configured credentials so the Tech portal can test
 * ONE named entry through this exact function. A test that authenticates its own
 * way is a test that can pass while every real upload fails. That test always
 * reaches ImageKit itself and is not a library file, so it is not recorded.
 */
export async function uploadToImagekit(
  opts: StoreOptions & { fileBytes: Buffer; privateKey?: string }
): Promise<ImagekitUploadResult> {
  const blob = () => Promise.resolve(new Blob([new Uint8Array(opts.fileBytes)]));
  if (opts.privateKey !== undefined) {
    const posted = await postToImagekit(opts.privateKey, await blob(), opts);
    return { url: posted.url, fileId: posted.fileId, thumbnailUrl: posted.thumbnailUrl };
  }
  return storeUpload({ size: opts.fileBytes.length, blob, write: (dest) => fsp.writeFile(dest, opts.fileBytes) }, opts);
}

/**
 * The same upload, streamed from a file on disk instead of from memory.
 *
 * A build artifact is 60–150 MB. Reading one into a Buffer to upload it costs
 * that much resident memory on the API server (twice, while concatenating), for
 * no benefit — openAsBlob hands ImageKit a lazily-read Blob, so the bytes go
 * from disk to socket and peak memory stays flat regardless of file size.
 */
export async function uploadFileToImagekit(
  opts: StoreOptions & { filePath: string }
): Promise<ImagekitUploadResult> {
  const { size } = await fsp.stat(opts.filePath);
  // A copy, not a rename: the spool sits in the container's tmpdir and the VPS
  // store is a bind mount, so a rename across them fails with EXDEV.
  return storeUpload(
    { size, blob: () => openAsBlob(opts.filePath), write: (dest) => fsp.copyFile(opts.filePath, dest) },
    opts
  );
}

// Documents are only accepted when the caller opts in (support attachments) —
// avatars / pod media stay image+video only.
const DOC_MIME_RE = /^(application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.[a-z.]+|application\/vnd\.ms-(excel|powerpoint)|text\/plain|text\/csv)$/i;
// Extension fallbacks: browsers / pickers frequently report an empty or generic
// (application/octet-stream) mime for less-common containers, which would
// otherwise let a video slip past the 50 MB cap as an "image". We classify by
// the file extension too so the size rule can't be evaded.
const VIDEO_EXT_RE = /\.(mp4|mov|m4v|avi|webm|mkv|3gp|ts|flv|wmv|mpe?g)$/i;
const DOC_EXT_RE = /\.(pdf|docx?|xlsx?|pptx?|txt|csv)$/i;

type UploadSetting = NonNullable<Awaited<ReturnType<typeof getUploadSettingsSafe>>>;

type UploadKind = { isVideo: boolean; isDocument: boolean; isImage: boolean };

// Documents keep a fixed 100 MB ceiling (support attachments spec). Images and
// videos honour the admin Upload Settings caps; the fallbacks below only apply
// when the settings row is unreadable (no DB — e.g. unit tests).
const DOCUMENT_MAX_MB = 100;
const FALLBACK_IMAGE_MAX_MB = 100;
const FALLBACK_VIDEO_MAX_MB = 50;

const megabytes = (mb: number) => mb * 1024 * 1024;

/**
 * Enforce the upload size ceiling. Images/videos use the per-surface admin
 * limits (max_image_mb / max_video_mb) so raising or lowering them in the admin
 * panel actually takes effect; documents keep the fixed attachment ceiling.
 */
function capMb(kind: UploadKind, setting: UploadSetting | null): number {
  if (kind.isVideo) return setting?.max_video_mb ?? FALLBACK_VIDEO_MAX_MB;
  return kind.isDocument ? DOCUMENT_MAX_MB : (setting?.max_image_mb ?? FALLBACK_IMAGE_MAX_MB);
}

function kindLabel(kind: UploadKind): string {
  if (kind.isVideo) return 'Video';
  return kind.isDocument ? 'Document' : 'Image';
}

function assertUploadSize(bytes: number, kind: UploadKind, setting: UploadSetting | null) {
  const maxMb = capMb(kind, setting);
  if (bytes > megabytes(maxMb)) {
    throw new GraphQLError(`${kindLabel(kind)} is too large (max ${maxMb} MB)`, {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
}

// Classify the upload by mime + extension, throwing when it's none of the
// accepted kinds. Video wins if EITHER the mime or the extension says so, so a
// video with a missing/generic mime is still capped at 50 MB (not a 100 MB image).
function classifyUpload(mimeType: string, fileName: string, allowDocuments?: boolean): UploadKind {
  const isVideo = /^video\//i.test(mimeType) || VIDEO_EXT_RE.test(fileName);
  const isDocument =
    !isVideo &&
    allowDocuments === true &&
    (DOC_MIME_RE.test(mimeType) || DOC_EXT_RE.test(fileName));
  const isImage = !isVideo && !isDocument && /^image\//i.test(mimeType);
  if (!isImage && !isVideo && !isDocument) {
    const msg = allowDocuments
      ? 'Only image, video or document uploads are allowed'
      : 'Only image or video uploads are allowed';
    throw new GraphQLError(msg, { extensions: { code: 'BAD_USER_INPUT' } });
  }
  return { isVideo, isDocument, isImage };
}

function assertVideoFormatAllowed(safeName: string, setting: UploadSetting) {
  const ext = (/\.([a-z0-9]{2,5})$/i.exec(safeName)?.[1] ?? '').toLowerCase();
  if (ext && !setting.allowed_video_formats.includes(ext)) {
    throw new GraphQLError(
      `Video format .${ext} is not allowed (allowed: ${setting.allowed_video_formats.join(', ')})`,
      { extensions: { code: 'BAD_USER_INPUT' } },
    );
  }
}

// Reject a disallowed image format. Processable formats (jpg/png/webp) that fall
// outside the allow-list are transparently re-encoded to JPEG downstream, so we
// only hard-reject NON-processable images (gif/svg/heic, …) that can't be
// converted — this is what makes "remove gif from allowed formats" actually block
// a gif upload instead of letting it pass through untouched.
function assertImageFormatAllowed(safeName: string, mimeType: string, setting: UploadSetting) {
  const ext = (/\.([a-z0-9]{2,5})$/i.exec(safeName)?.[1] ?? '').toLowerCase();
  const normalized = ext === 'jpeg' ? 'jpg' : ext;
  if (!normalized) return;
  const allowed = setting.allowed_image_formats.map((f) => (f === 'jpeg' ? 'jpg' : f));
  if (allowed.includes(normalized) || isProcessableImage(mimeType)) return;
  throw new GraphQLError(
    `Image format .${normalized} is not allowed (allowed: ${allowed.join(', ')})`,
    { extensions: { code: 'BAD_USER_INPUT' } },
  );
}

// Apply admin Upload Settings (crop / compression / format). Processing is an
// enhancement, never a gate — on failure the original bytes/name are returned.
async function processImageForUpload(params: {
  fileBytes: Buffer;
  safeName: string;
  mimeType: string;
  setting: UploadSetting;
  crop?: CropRect | null;
  cropPresetKey?: string | null;
  keepQuality?: boolean;
}): Promise<{ fileBytes: Buffer; safeName: string }> {
  let fileBytes = params.fileBytes;
  let safeName = params.safeName;
  try {
    const ext = (/\.([a-z0-9]{2,5})$/i.exec(safeName)?.[1] ?? '').toLowerCase();
    const normalized = ext === 'jpeg' ? 'jpg' : ext;
    const allowed = params.setting.allowed_image_formats.map((f) => (f === 'jpeg' ? 'jpg' : f));
    const forceJpeg =
      !!normalized && !allowed.includes(normalized) && isProcessableImage(params.mimeType);
    fileBytes = await processImageBytes({
      fileBytes,
      mimeType: params.mimeType,
      setting: params.setting,
      crop: params.crop,
      cropPresetKey: params.cropPresetKey,
      forceJpeg,
      keepQuality: params.keepQuality,
    });
    if (forceJpeg) safeName = safeName.replace(/\.[a-z0-9]{2,5}$/i, '.jpg');
  } catch (err) {
    logs.server.error('upload', 'processImageForUpload', {
      error: err,
      msg: 'image processing failed, uploading original',
      safeName,
    });
  }
  return { fileBytes, safeName };
}

const sanitizeUploadName = (fileName: string): string =>
  (fileName || `upload-${Date.now()}`).replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 120);

/**
 * The spooled route's classification, with the mime the upload would have had.
 * The multipart body carries no reliable content type — React Native sends
 * `application/octet-stream` for half the pickers — so the extension is what
 * there is to classify on, and the image pipeline needs a mime to know what
 * sharp can round-trip. Video when either the type or the extension says so,
 * an image when the type does, and a document otherwise.
 */
function spooledKind(fileName: string): UploadKind & { mimeType: string } {
  const mimeType = mimeFromFileName(fileName);
  const isVideo = /^video\//i.test(mimeType) || VIDEO_EXT_RE.test(fileName);
  const isImage = !isVideo && /^image\//i.test(mimeType);
  return { isVideo, isImage, isDocument: !isVideo && !isImage, mimeType };
}

/**
 * The most a file of this name may weigh for this surface — the same cap the
 * upload itself enforces, so a download can stop at it instead of finding out
 * after the whole body has arrived. Never above the route's hard ceiling.
 */
export async function uploadCapBytes(fileName: string, surface?: string): Promise<number> {
  const setting = await getUploadSettingsSafe(surface);
  return Math.min(UPLOAD_MAX_BYTES, megabytes(capMb(spooledKind(fileName), setting)));
}

/**
 * The streamed upload's half of the Upload Settings, so a file that came up the
 * `/upload` route obeys the same admin rules as one that came through GraphQL.
 *
 * Both halves have always existed and only one of them enforced anything: the
 * base64 mutation applied the surface's size caps, format allow-list and sharp
 * compression, while everything that streams — every native pick, mWeb's
 * support attachments and review photos, every direct video — was gated by the
 * 300 MB nginx ceiling alone. Lowering `max_image_mb` in the admin panel simply
 * did not reach the app.
 *
 * A video is uploaded straight from disk: it is capped and format-checked, but
 * never read into memory, which is the whole reason the route spools to one. An
 * image is small by definition — its own cap decides how small — so it is read,
 * run through the same `processImageForUpload` the mutation uses, and uploaded
 * from the processed bytes.
 */
export async function uploadSpooledFileToImagekit(
  // `meta` is the attribution for the media_files record — from the ticket that admitted the upload.
  // `keepQuality` stores the picture as it came (no compression or size cap): AI and Uploads console uploads.
  opts: Omit<StoreOptions, 'tags'> & { filePath: string; bytes: number; surface?: string; keepQuality?: boolean }
): Promise<{ uploaded: ImagekitUploadResult; fileName: string; isImage: boolean }> {
  // Classified rather than gated: this route has always accepted whatever a
  // picker handed it, and a file the extension cannot name (a pasted blob) is
  // still a legitimate support attachment. So an unknown kind falls to the
  // document bucket and is capped there, instead of being refused outright.
  const { mimeType, ...kind } = spooledKind(opts.fileName);
  const preference: StorePreference = { storage: opts.storage, visibility: opts.visibility, record: opts.record };
  let safeName = sanitizeUploadName(opts.fileName);
  const meta: UploadRecordMeta = { ...opts.meta, surface: opts.meta?.surface || opts.surface };

  const setting = await getUploadSettingsSafe(opts.surface);
  assertUploadSize(opts.bytes, kind, setting);
  if (kind.isVideo && setting) {
    assertVideoFormatAllowed(safeName, setting);
  }
  if (!kind.isImage || !setting) {
    const streamed = await uploadFileToImagekit({
      filePath: opts.filePath,
      fileName: safeName,
      folder: opts.folder,
      meta,
      ...preference,
    });
    return { uploaded: streamed, fileName: safeName, isImage: kind.isImage };
  }

  assertImageFormatAllowed(safeName, mimeType, setting);
  const processed = await processImageForUpload({
    fileBytes: await fsp.readFile(opts.filePath),
    safeName,
    mimeType,
    setting,
    keepQuality: opts.keepQuality,
  });
  safeName = processed.safeName;
  const uploaded = await uploadToImagekit({
    fileBytes: processed.fileBytes,
    fileName: safeName,
    folder: opts.folder,
    meta,
    ...preference,
  });
  return { uploaded, fileName: safeName, isImage: true };
}

export async function uploadBase64Image(opts: {
  fileBase64: string;
  fileName: string;
  folder?: string;
  mimeType?: string;
  allowDocuments?: boolean;
  /** Upload Settings surface of the caller (PORTALS | MOBILE | MWEB). */
  surface?: string;
  /** Source-pixel crop rect from the client crop UI (images only). */
  crop?: CropRect | null;
  /** Crop preset key (16:9, Pod Feature, …) to resize the crop to. */
  cropPresetKey?: string | null;
  /** Uploader, recorded on the AI image-monitoring scan. */
  userId?: string | null;
  /** Attribution for the media_files record (who, which surface, from where). */
  meta?: UploadRecordMeta;
}) {
  const mimeType = (opts.mimeType || '').trim() || 'image/jpeg';
  const fileName = opts.fileName || '';
  const { isVideo, isDocument, isImage } = classifyUpload(mimeType, fileName, opts.allowDocuments);

  const raw = opts.fileBase64.includes(',')
    ? opts.fileBase64.split(',').pop() || ''
    : opts.fileBase64;
  let fileBytes: Buffer = Buffer.from(raw, 'base64');
  if (!fileBytes.length) {
    throw new GraphQLError('Upload file is empty', { extensions: { code: 'BAD_USER_INPUT' } });
  }

  let safeName = (opts.fileName || `upload-${Date.now()}`)
    .replace(/[^a-zA-Z0-9_.-]/g, '_')
    .slice(0, 120);

  // Admin Upload Settings (size caps / crop / compression / formats). Settings
  // being unreadable (no DB) never blocks the upload — the file goes up as-is.
  const setting = await getUploadSettingsSafe(opts.surface);
  assertUploadSize(fileBytes.length, { isVideo, isDocument, isImage }, setting);
  if (isVideo && setting) {
    assertVideoFormatAllowed(safeName, setting);
  }
  if (isImage && setting) {
    assertImageFormatAllowed(safeName, mimeType, setting);
    const processed = await processImageForUpload({
      fileBytes,
      safeName,
      mimeType,
      setting,
      crop: opts.crop,
      cropPresetKey: opts.cropPresetKey,
    });
    fileBytes = processed.fileBytes;
    safeName = processed.safeName;
  }

  // A caller with no request to attribute (a status-report screenshot) is the server's own upload.
  const meta: UploadRecordMeta = opts.meta ?? { userId: opts.userId, surface: opts.surface || 'SYSTEM', source: 'UPLOAD' };
  const uploaded = await uploadToImagekit({
    fileBytes,
    fileName: safeName,
    folder: opts.folder,
    meta: { ...meta, mimeType },
  });
  if (isImage && !isPrivateUploadFolder(opts.folder)) {
    // Best-effort AI image monitoring (images only) — never blocks the upload.
    // Private payment evidence is never scanned: it is not public content.
    mediaScanService
      .record({
        url: uploaded.url,
        fileName: safeName,
        folder: opts.folder,
        surface: opts.surface,
        userId: opts.userId,
      })
      .catch(() => undefined);
  }
  return uploaded;
}


/**
 * Fetch a remote image (whitelisted hosts only) and upload it to ImageKit.
 * This is used to "import" a Pexels stock image — the URL we hand back to
 * the client lives on our ImageKit CDN, not the third-party origin.
 */
/** The stock-photo host as a person would name it — `images.pexels.com` is not it. */
function remoteImageServiceName(hostname: string): string {
  const host = hostname.toLowerCase();
  if (host.includes('pexels')) return 'Pexels';
  if (host.includes('unsplash')) return 'Unsplash';
  if (host.includes('imagekit')) return 'ImageKit';
  if (host.includes('pixabay')) return 'Pixabay';
  if (host.includes('jamendo')) return 'Jamendo';
  return 'The image host';
}

export async function importRemoteImage(opts: {
  remoteUrl: string;
  folder?: string;
  fileName?: string;
  tags?: string[];
  /** Upload Settings surface of the caller (PORTALS | MOBILE | MWEB). */
  surface?: string;
  /** Attribution for the media_files record (who asked for the import, from where). */
  meta?: UploadRecordMeta;
}) {
  let parsed: URL;
  try {
    parsed = new URL(opts.remoteUrl);
  } catch {
    throw new GraphQLError('Invalid remote URL', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  if (!/^https?:$/.test(parsed.protocol)) {
    throw new GraphQLError('Only http(s) URLs are allowed', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  if (!isTrustedMediaHost(parsed.hostname)) {
    throw new GraphQLError(
      `Only Pexels / Unsplash / ImageKit URLs may be imported (got ${parsed.hostname})`,
      { extensions: { code: 'BAD_USER_INPUT' } }
    );
  }
  // Named, so a failure reads "Pexels did not respond in time" rather than the
  // undici code for it. The allowlist above already fixed which hosts these
  // can be, so the label is derived from the host rather than guessed.
  const service = remoteImageServiceName(parsed.hostname);
  const remote = await outboundFetch(service, parsed.toString());
  if (!remote.ok)
    throw new GraphQLError(
      `${service} could not send that image (${remote.status} ${remote.statusText}).`,
      { extensions: { code: 'UPSTREAM_ERROR', reason: `${remote.status} ${remote.statusText}` } }
    );
  const mime = remote.headers.get('content-type') || 'image/jpeg';
  if (!/^image\//i.test(mime))
    throw new GraphQLError(`Remote URL did not return an image (got ${mime})`, {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  const buf = Buffer.from(await remote.arrayBuffer());
  // An import is an upload: it obeys the surface's admin Upload Settings like
  // any other. Two fixed ceilings used to sit here instead, which made this
  // the one way to put an uncompressed original in the library after the
  // admin had capped and compressed every other route to it.
  const setting = await getUploadSettingsSafe(opts.surface);
  assertUploadSize(buf.length, { isVideo: false, isDocument: false, isImage: true }, setting);
  const ext = (mime.split('/')[1] || 'jpg').replace('jpeg', 'jpg').split(';')[0];
  const fileName =
    (opts.fileName || `import-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`).replace(
      /[^a-zA-Z0-9_.-]/g,
      '_'
    ) + (opts.fileName?.includes('.') ? '' : `.${ext}`);
  const processed = setting
    ? await processImageForUpload({ fileBytes: buf, safeName: fileName, mimeType: mime, setting })
    : { fileBytes: buf, safeName: fileName };
  return uploadToImagekit({
    fileBytes: processed.fileBytes,
    fileName: processed.safeName,
    folder: opts.folder,
    tags: opts.tags,
    meta: importMeta(opts, mime),
  });
}

/** An import's attribution: IMPORT unless the caller says otherwise (MCP), and always an IMPORTED event. */
function importMeta(opts: { surface?: string; meta?: UploadRecordMeta }, mimeType: string): UploadRecordMeta {
  return { source: 'IMPORT', surface: opts.surface, ...opts.meta, imported: true, mimeType };
}

/**
 * Search Pexels for stock photos. Wrapped server-side so the API key never
 * ships to the browser.
 */
export async function pexelsSearch(opts: {
  query?: string;
  page?: number;
  perPage?: number;
  orientation?: string;
}) {
  const pexelsApiKey = (await getRuntimeEnvValue('PEXELS_API_KEY')).trim();
  if (!pexelsApiKey) {
    throw new GraphQLError('Pexels is not configured', {
      extensions: { code: 'CONFIG_ERROR' },
    });
  }
  const query = (opts.query || '').trim();
  const page = Math.max(1, opts.page || 1);
  const perPage = Math.min(80, Math.max(1, opts.perPage || 24));
  const orientationParam =
    opts.orientation && ['landscape', 'portrait', 'square'].includes(opts.orientation)
      ? `&orientation=${opts.orientation}`
      : '';

  const url = query
    ? `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=${perPage}&page=${page}${orientationParam}`
    : `https://api.pexels.com/v1/curated?per_page=${perPage}&page=${page}`;

  const res = await outboundFetch('Pexels', url, { headers: { Authorization: pexelsApiKey } });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new GraphQLError(`Pexels search failed: ${json?.error || res.statusText}`, {
      extensions: { code: 'UPSTREAM_ERROR' },
    });
  const wantOrient = opts.orientation && ['landscape', 'portrait', 'square'].includes(opts.orientation)
    ? opts.orientation
    : null;
  const matchesOrient = (w: number, h: number) => {
    if (!wantOrient || !w || !h) return true;
    const ratio = w / h;
    if (wantOrient === 'landscape') return ratio > 1.1;
    if (wantOrient === 'portrait') return ratio < 0.9;
    return ratio >= 0.9 && ratio <= 1.1; // square
  };
  const photos = (json.photos || [])
    .filter((p: any) => matchesOrient(p.width, p.height))
    .map((p: any) => ({
      id: String(p.id),
      width: p.width,
      height: p.height,
      photographer: p.photographer,
      photographer_url: p.photographer_url,
      avg_color: p.avg_color,
      alt: p.alt || '',
      url: p.url,
      src_original: p.src?.original,
      src_large: p.src?.large2x || p.src?.large,
      src_medium: p.src?.medium,
      src_tiny: p.src?.tiny,
    }));
  return {
    page: json.page ?? page,
    per_page: json.per_page ?? perPage,
    total_results: json.total_results ?? photos.length,
    next_page: json.next_page ?? null,
    photos,
  };
}

/**
 * Search Pexels for stock videos. Wrapped server-side so the API key never
 * ships to the browser.
 */
export async function pexelsSearchVideos(opts: {
  query?: string;
  page?: number;
  perPage?: number;
  orientation?: string;
}) {
  const pexelsApiKey = (await getRuntimeEnvValue('PEXELS_API_KEY')).trim();
  if (!pexelsApiKey) {
    throw new GraphQLError('Pexels is not configured', {
      extensions: { code: 'CONFIG_ERROR' },
    });
  }
  const query = (opts.query || '').trim();
  const page = Math.max(1, opts.page || 1);
  const perPage = Math.min(80, Math.max(1, opts.perPage || 24));
  const orientationParam =
    opts.orientation && ['landscape', 'portrait', 'square'].includes(opts.orientation)
      ? `&orientation=${opts.orientation}`
      : '';

  const url = query
    ? `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&per_page=${perPage}&page=${page}${orientationParam}`
    : `https://api.pexels.com/videos/popular?per_page=${perPage}&page=${page}`;

  const res = await outboundFetch('Pexels', url, { headers: { Authorization: pexelsApiKey } });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new GraphQLError(`Pexels video search failed: ${json?.error || res.statusText}`, {
      extensions: { code: 'UPSTREAM_ERROR' },
    });
  const wantOrientV = opts.orientation && ['landscape', 'portrait', 'square'].includes(opts.orientation)
    ? opts.orientation
    : null;
  const matchesOrientV = (w: number, h: number) => {
    if (!wantOrientV || !w || !h) return true;
    const ratio = w / h;
    if (wantOrientV === 'landscape') return ratio > 1.1;
    if (wantOrientV === 'portrait') return ratio < 0.9;
    return ratio >= 0.9 && ratio <= 1.1;
  };
  const videos = (json.videos || [])
    .filter((v: any) => matchesOrientV(v.width, v.height))
    .map((v: any) => {
    const files = (v.video_files || [])
      .filter((f: any) => /^video\/mp4$/i.test(f.file_type || ''))
      .map((f: any) => ({
        id: String(f.id),
        quality: f.quality || '',
        width: f.width || 0,
        height: f.height || 0,
        link: f.link,
      }));
    const pictures = (v.video_pictures || []).map((p: any) => p.picture).find(Boolean);
    return {
      id: String(v.id),
      width: v.width,
      height: v.height,
      duration: v.duration,
      url: v.url,
      image: v.image,
      user_name: v.user?.name || '',
      user_url: v.user?.url || '',
      preview: pictures || v.image,
      video_files: files,
    };
  });
  return {
    page: json.page ?? page,
    per_page: json.per_page ?? perPage,
    total_results: json.total_results ?? videos.length,
    next_page: json.next_page ?? null,
    videos,
  };
}

/**
 * Fetch a remote image, video or sound file (whitelisted hosts) and upload it
 * to ImageKit. The stock libraries Reel Studio copies from (Pixabay, Jamendo)
 * are allowed here and only here: their files are imported, never hotlinked.
 */
export async function importRemoteMedia(opts: {
  remoteUrl: string;
  folder?: string;
  fileName?: string;
  tags?: string[];
  /** Upload Settings surface of the caller (PORTALS | MOBILE | MWEB). */
  surface?: string;
  /** Attribution for the media_files record (who asked for the import, from where). */
  meta?: UploadRecordMeta;
}) {
  let parsed: URL;
  try {
    parsed = new URL(opts.remoteUrl);
  } catch {
    throw new GraphQLError('Invalid remote URL', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  if (!/^https?:$/.test(parsed.protocol)) {
    throw new GraphQLError('Only http(s) URLs are allowed', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  if (!isTrustedMediaHost(parsed.hostname) && !isStockLibraryHost(parsed.hostname)) {
    throw new GraphQLError(
      `Only Pexels / Unsplash / Pixabay / Jamendo / ImageKit URLs may be imported (got ${parsed.hostname})`,
      { extensions: { code: 'BAD_USER_INPUT' } }
    );
  }
  // Named, so a failure reads "Pexels did not respond in time" rather than the
  // undici code for it. The allowlist above already fixed which hosts these
  // can be, so the label is derived from the host rather than guessed.
  const service = remoteImageServiceName(parsed.hostname);
  const remote = await outboundFetch(service, parsed.toString());
  if (!remote.ok)
    throw new GraphQLError(
      `${service} could not send that file (${remote.status} ${remote.statusText}).`,
      { extensions: { code: 'UPSTREAM_ERROR', reason: `${remote.status} ${remote.statusText}` } }
    );
  const mime = remote.headers.get('content-type') || 'application/octet-stream';
  const isImage = /^image\//i.test(mime);
  const isVideo = /^video\//i.test(mime);
  const isAudio = /^audio\//i.test(mime);
  if (!isImage && !isVideo && !isAudio)
    throw new GraphQLError(`Remote URL must be an image, a video or a sound file (got ${mime})`, {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  const buf = Buffer.from(await remote.arrayBuffer());
  // Same admin Upload Settings as every other route in, per kind.
  const setting = await getUploadSettingsSafe(opts.surface);
  // A sound file is held to the video ceiling: both are media stored as sent,
  // never recompressed here.
  assertUploadSize(buf.length, { isVideo: isVideo || isAudio, isDocument: false, isImage }, setting);
  const subtype = (mime.split('/')[1] || (isVideo ? 'mp4' : 'jpg')).replace('jpeg', 'jpg').split(';')[0];
  // audio/mpeg is an MP3; video/mpeg keeps its own name.
  const ext = isAudio && subtype === 'mpeg' ? 'mp3' : subtype;
  const fileName =
    (opts.fileName || `import-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`).replace(
      /[^a-zA-Z0-9_.-]/g,
      '_'
    ) + (opts.fileName?.includes('.') ? '' : `.${ext}`);
  const processed = isImage && setting
    ? await processImageForUpload({ fileBytes: buf, safeName: fileName, mimeType: mime, setting })
    : { fileBytes: buf, safeName: fileName };
  return uploadToImagekit({
    fileBytes: processed.fileBytes,
    fileName: processed.safeName,
    folder: opts.folder,
    tags: opts.tags,
    meta: importMeta(opts, mime),
  });
}
