import { GraphQLError } from 'graphql';
import mongoose from 'mongoose';
import { getUrlConfigs } from '@config/url-configs';
import { logs } from '@observability/log';
import { issueUploadTicket } from '@modules/platform/upload/uploadTicket';
import { UPLOAD_MAX_BYTES } from '@modules/platform/upload/uploadLimits';
import { ACTIVE_EXPORT_STATUSES, ReelExportModel, type IReelExport } from './reel.export.model';
import { REEL_EXPORTS_FOLDER, deleteExportFile, exportFileSize, exportFileUrl, hasRoomFor, newExportName } from './reel.export.store';
import { recordDeletedFiles, recordUploadedFile } from '@modules/platform/uploadedFile/uploadedFile.recorder';
import { badInput, load, str, type ReelActor } from './reel.shared';

/**
 * The record of every Reel Studio export and the file it produced.
 *
 * A browser export (the studio renders in the tab) is kept in four calls the
 * tab makes as it goes: start → prepare the upload → (the bytes go to
 * /upload on a one-time ticket) → complete; or fail. A cloud render
 * (`reel.export.cloud.ts`) reaches the same prepare/complete steps from its
 * runner. Either way the server measures the file on disk before a record
 * says READY — never the uploader's word.
 */

/** The file types the studio exports, and what each one is served as. */
export const CONTAINER_MIME: Readonly<Record<string, string>> = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  mov: 'video/quicktime',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
};
const VIDEO_CODECS = new Set(['', 'h264', 'h265', 'vp9', 'vp8', 'av1']);

const MAX_SIDE = 8192;
const MAX_FPS = 120;
const MAX_DURATION_MS = 10 * 60_000;
const MAX_ERROR = 500;
const MAX_LIST = 50;
/** A browser export with no word for this long was abandoned: the tab closed or lost its connection. */
const BROWSER_STALE_MS = 3 * 60 * 60_000;
/** A cloud render reports at least this often while it runs; silence past it means the runner died. */
export const CLOUD_STALE_MS = 60 * 60_000;
/**
 * How long a cloud render may wait in GitHub's queue after its dispatch. Kept
 * under the render token's lifetime, so a runner picked up at the last minute
 * still has time to finish.
 */
export const CLOUD_QUEUE_MS = 2 * 60 * 60_000;
const TICKET_FOLDER = '/reel-exports';

export interface ReelExportStartInput {
  project_id: string;
  file_name?: string | null;
  container: string;
  video_codec?: string | null;
  width: number;
  height: number;
  fps: number;
  duration_ms: number;
  scale?: number | null;
  muted?: boolean | null;
}

const refuse = (code: string, message: string) => new GraphQLError(message, { extensions: { code } });

/** A whole number in [0, max], or the refusal naming the field. */
function whole(value: number, max: number, field: string): number {
  if (!Number.isFinite(value) || value < 0 || value > max) throw badInput(`${field} is out of range.`);
  return Math.round(value);
}

const exportNotFound = () => refuse('NOT_FOUND', 'That export no longer exists.');

export async function loadExport(id: string): Promise<IReelExport> {
  const doc = mongoose.isValidObjectId(id) ? await ReelExportModel.findById(id) : null;
  if (!doc) throw exportNotFound();
  return doc;
}

const iso = (value: Date | null | undefined): string | null => (value ? value.toISOString() : null);

/** A record as GraphQL returns it: the download link only once the file is stored. */
export async function toPubExport(doc: IReelExport) {
  const ready = doc.status === 'READY' && Boolean(doc.stored_name);
  return {
    id: String(doc._id),
    project_id: doc.project_id,
    project_name: doc.project_name,
    engine: doc.engine,
    status: doc.status,
    file_name: doc.file_name,
    container: doc.container,
    mime_type: doc.mime_type,
    video_codec: doc.video_codec,
    width: doc.width,
    height: doc.height,
    fps: doc.fps,
    duration_ms: doc.duration_ms,
    scale: doc.scale,
    muted: doc.muted,
    size_bytes: doc.size_bytes,
    progress: doc.progress,
    error: doc.error || null,
    requested_by: doc.requested_by_email,
    run_url: doc.run_url || null,
    download_url: ready ? await exportFileUrl(doc.stored_name) : null,
    created_at: iso(doc.created_at),
    updated_at: iso(doc.updated_at),
    completed_at: iso(doc.completed_at),
  };
}

export type PubReelExport = Awaited<ReturnType<typeof toPubExport>>;

/**
 * Mark a record final, with its part-file removed. Only a record that is still
 * going moves — the status is the update's own filter, so a READY export that
 * a late failure report reaches keeps its file.
 */
async function finish(doc: IReelExport, status: 'FAILED' | 'CANCELLED', error: string): Promise<IReelExport> {
  const done = await ReelExportModel.findOneAndUpdate(
    { _id: doc._id, status: { $in: ACTIVE_EXPORT_STATUSES } },
    { $set: { status, error: error.slice(0, MAX_ERROR), stored_name: '', completed_at: new Date() } },
    { new: true }
  );
  if (!done) return (await ReelExportModel.findById(doc._id)) ?? doc;
  if (doc.stored_name) await deleteExportFile(doc.stored_name);
  return done;
}

/**
 * The cloud renders that are past their deadline. One still queued is judged
 * from its dispatch (its runner has not started, so it has nothing to report);
 * one that started, from the last word heard from it.
 */
export function staleCloudFilters(now: number) {
  const queuedSince = new Date(now - CLOUD_QUEUE_MS);
  return [
    { engine: 'CLOUD', status: 'QUEUED', dispatched_at: { $lt: queuedSince } },
    // A record written before `dispatched_at` existed.
    { engine: 'CLOUD', status: 'QUEUED', dispatched_at: null, created_at: { $lt: queuedSince } },
    { engine: 'CLOUD', status: { $in: ['RENDERING', 'UPLOADING'] }, updated_at: { $lt: new Date(now - CLOUD_STALE_MS) } },
  ];
}

const staleReason = (doc: IReelExport): string => {
  if (doc.engine !== 'CLOUD') return 'The export stopped before it finished: the studio tab was closed or lost its connection.';
  if (doc.status === 'QUEUED') return 'No GitHub Actions runner picked up the render in time. Export again.';
  return 'The cloud render stopped reporting. Open its GitHub Actions run to see why, then export again.';
};

/**
 * Records still going past their engine's deadline are closed as FAILED, with
 * the reason, before a list is read — so a closed tab or a dead runner never
 * leaves an export "rendering" forever, and no scheduler is needed for it.
 */
async function expireStale(projectId: string): Promise<void> {
  const now = Date.now();
  const stale = await ReelExportModel.find({
    project_id: projectId,
    status: { $in: ACTIVE_EXPORT_STATUSES },
    $or: [{ engine: 'BROWSER', updated_at: { $lt: new Date(now - BROWSER_STALE_MS) } }, ...staleCloudFilters(now)],
  }).limit(MAX_LIST);
  for (const doc of stale) await finish(doc, 'FAILED', staleReason(doc));
}

/** What the uploader needs: the record, where to POST, and the one-time ticket. */
export async function prepareUpload(doc: IReelExport, sizeBytes: number, userId: string) {
  if (doc.status !== 'RENDERING' && doc.status !== 'UPLOADING') {
    throw refuse('CONFLICT', 'This export is no longer waiting for its file.');
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) throw badInput('The rendered file is empty.');
  if (sizeBytes > UPLOAD_MAX_BYTES) {
    const mb = Math.round(UPLOAD_MAX_BYTES / (1024 * 1024));
    throw badInput(`The file is larger than ${mb} MB, the most an export can keep. Export a shorter or smaller file.`);
  }
  if (!(await hasRoomFor(sizeBytes))) {
    logs.server.warn('reel', 'exportDiskFull', { export_id: String(doc._id), bytes: sizeBytes });
    throw refuse('STORAGE_FULL', 'The server is low on storage, so the file was not kept. You can still save it to your computer.');
  }
  doc.stored_name ||= newExportName(doc.file_name, doc.container);
  doc.status = 'UPLOADING';
  doc.size_bytes = Math.round(sizeBytes);
  await doc.save();
  const { serverUrl } = await getUrlConfigs();
  return {
    export: await toPubExport(doc),
    upload_url: `${serverUrl.replace(/\/$/, '')}/upload`,
    ticket: issueUploadTicket(userId, TICKET_FOLDER, 'reel-exports', '', doc.stored_name),
  };
}

/** The file has landed: measure it and close the record as READY, or FAILED when nothing arrived. */
export async function completeUpload(doc: IReelExport): Promise<IReelExport> {
  if (doc.status === 'READY') return doc;
  if (doc.status !== 'UPLOADING') throw refuse('CONFLICT', 'This export is not uploading a file.');
  const size = await exportFileSize(doc.stored_name);
  if (!size) {
    await finish(doc, 'FAILED', 'The file did not reach the server.');
    throw badInput('The file did not reach the server. Export again.');
  }
  doc.set({ status: 'READY', size_bytes: size, progress: 1, error: '', completed_at: new Date() });
  await doc.save();
  recordExport(doc, size, await exportFileUrl(doc.stored_name));
  return doc;
}

/**
 * The Uploads portal's record of a finished export: a VPS file Reel Studio
 * owns. Fire-and-forget — the export is READY whether or not its record lands.
 */
function recordExport(doc: IReelExport, size: number, url: string): void {
  recordUploadedFile({
    store: 'VPS',
    url,
    fileId: `${REEL_EXPORTS_FOLDER}/${doc.stored_name}`,
    fileName: doc.file_name,
    folder: `/${REEL_EXPORTS_FOLDER}`,
    mimeType: doc.mime_type,
    sizeBytes: size,
    width: doc.width,
    height: doc.height,
    meta: { userId: doc.requested_by_user_id, surface: 'PORTALS', source: 'REEL_EXPORT' },
  });
}

/** Its record follows a removed export's file out (Uploads portal history). */
const recordExportsRemoved = (storedNames: string[]): void =>
  recordDeletedFiles({
    store: 'VPS',
    fileIds: storedNames.filter(Boolean).map((name) => `${REEL_EXPORTS_FOLDER}/${name}`),
    reason: 'Reel export removed',
  });

/** A deleted reel takes every export with it, files included. */
export async function removeProjectExports(projectId: string): Promise<void> {
  const docs = await ReelExportModel.find({ project_id: projectId }).select('stored_name');
  for (const doc of docs) {
    if (doc.stored_name) await deleteExportFile(doc.stored_name);
  }
  recordExportsRemoved(docs.map((doc) => doc.stored_name));
  await ReelExportModel.deleteMany({ project_id: projectId });
}

export const reelExportService = {
  async list(projectId: string) {
    if (!mongoose.isValidObjectId(projectId)) return [];
    await expireStale(projectId);
    const docs = await ReelExportModel.find({ project_id: projectId }).sort({ created_at: -1 }).limit(MAX_LIST);
    return Promise.all(docs.map(toPubExport));
  },

  async get(id: string) {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await ReelExportModel.findById(id);
    return doc ? toPubExport(doc) : null;
  },

  /** A browser export has started: the record exists from the first frame, so a failure is kept too. */
  async startBrowser(input: ReelExportStartInput, actor: ReelActor) {
    const project = await load(input.project_id);
    const container = str(input.container).toLowerCase();
    const mime = CONTAINER_MIME[container];
    if (!mime) throw badInput('That file type cannot be exported.');
    const videoCodec = str(input.video_codec).toLowerCase();
    if (!VIDEO_CODECS.has(videoCodec)) throw badInput('That video codec cannot be exported.');
    const scale = input.scale ?? 1;
    if (!Number.isFinite(scale) || scale < 0.25 || scale > 4) throw badInput('The export size is out of range.');
    const fileName = str(input.file_name).slice(0, 120) || `${project.name}.${container}`;
    const doc = await ReelExportModel.create({
      project_id: String(project._id),
      project_name: project.name,
      engine: 'BROWSER',
      status: 'RENDERING',
      file_name: fileName,
      container,
      mime_type: mime,
      video_codec: videoCodec,
      width: whole(input.width, MAX_SIDE, 'The width'),
      height: whole(input.height, MAX_SIDE, 'The height'),
      fps: whole(input.fps, MAX_FPS, 'The frame rate'),
      duration_ms: whole(input.duration_ms, MAX_DURATION_MS, 'The length'),
      scale,
      muted: Boolean(input.muted),
      requested_by_user_id: actor.id,
      requested_by_email: actor.email,
    });
    return toPubExport(doc);
  },

  async prepareUpload(id: string, sizeBytes: number, actor: ReelActor) {
    const doc = await loadExport(id);
    if (doc.engine !== 'BROWSER') throw refuse('CONFLICT', 'A cloud render uploads its own file.');
    return prepareUpload(doc, sizeBytes, actor.id);
  },

  async complete(id: string) {
    return toPubExport(await completeUpload(await loadExport(id)));
  },

  /** The tab that rendered it reports why it stopped. A record already final is returned as it is. */
  async fail(id: string, error: string) {
    const doc = await loadExport(id);
    return toPubExport(await finish(doc, 'FAILED', str(error) || 'The export failed.'));
  },

  /** The operator stops an export still going — a queued cloud render's runner then finds it gone. */
  async cancel(id: string) {
    const doc = await loadExport(id);
    if (!ACTIVE_EXPORT_STATUSES.includes(doc.status)) throw refuse('CONFLICT', 'This export has already finished.');
    return toPubExport(await finish(doc, 'CANCELLED', 'Cancelled.'));
  },

  /** The record and its file. A file already gone never blocks removing the record. */
  async remove(id: string) {
    const doc = await loadExport(id);
    if (doc.stored_name) await deleteExportFile(doc.stored_name);
    recordExportsRemoved([doc.stored_name]);
    await doc.deleteOne();
    return true;
  },
};
