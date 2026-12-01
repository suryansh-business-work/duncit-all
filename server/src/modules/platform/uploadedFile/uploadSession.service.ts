import { createHash, randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { GraphQLError } from 'graphql';
import { getUrlConfigs } from '@config/url-configs';
import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { startClusterJob } from '@utils/clusterJob';
import { trimTrailingSlash } from '@utils/url';
import type { MediaVisibility, UploadStorage } from '@modules/platform/upload/mediaStore';
import { resolveUploadFolder } from '@modules/platform/upload/uploadFolder';
import { UPLOAD_MAX_BYTES } from '@modules/platform/upload/uploadLimits';
import { UPLOAD_TICKET_TTL_MS } from '@modules/platform/upload/uploadTicket';
import { MediaFileModel } from './uploadedFile.model';
import type { UploadRecordMeta } from './uploadedFile.origin';
import { sha256OfFile, storeManagedUpload, toStoredUpload, type StoredUpload } from './uploadedFile.store';
import { UploadSessionModel, type IUploadSession } from './uploadSession.model';
import { joinParts, removeParts, stalePartDirs, writePart } from './uploadSession.parts';
import { badUploadInput, decodeBase64, cleanFileName, uploadText } from './uploadedFile.input';

/**
 * One-time upload links and chunked uploads (uploadSession.model.ts). Every
 * session belongs to the person who opened it; nobody else can add to it, finish
 * it or ask what became of it.
 */

/** A chunked upload may take a chat several minutes; it is swept after this. */
export const CHUNKED_TTL_MS = 2 * 60 * 60_000;
export const MAX_CHUNKS = 4000;
export const MAX_CHUNK_BYTES = 10 * 1024 * 1024;
/** How many uploads one person may have waiting at once. */
export const MAX_OPEN_SESSIONS = 25;

export interface SessionInput {
  userId: string;
  folder?: string | null;
  fileName?: string | null;
  mimeType?: string | null;
  storage?: UploadStorage | null;
  visibility?: MediaVisibility | null;
  description?: string | null;
  surface?: string | null;
  meta: UploadRecordMeta;
}

const hashOf = (token: string): string => createHash('sha256').update(token).digest('hex');

const notFound = () => new GraphQLError('That upload does not exist, or it has expired.', { extensions: { code: 'NOT_FOUND' } });

/** Upload Settings know three surfaces; anything a tool or a script asks for is a staff upload. */
function settingsSurface(surface: string | null | undefined): string {
  const asked = (surface ?? '').trim().toUpperCase();
  return ['PORTALS', 'MOBILE', 'MWEB'].includes(asked) ? asked : 'PORTALS';
}

async function assertRoomForAnother(userId: string): Promise<void> {
  const open = await UploadSessionModel.countDocuments({ user_id: userId, status: 'OPEN', expires_at: { $gt: new Date() } });
  if (open >= MAX_OPEN_SESSIONS) {
    throw new GraphQLError(`You have ${open} uploads waiting. Finish or cancel some, or let them expire, before starting another.`, {
      extensions: { code: 'RATE_LIMITED' },
    });
  }
}

async function openSession(input: SessionInput, own: Partial<IUploadSession> & Pick<IUploadSession, 'kind' | 'expires_at'>) {
  await assertRoomForAnother(input.userId);
  const settings = settingsSurface(input.surface);
  return UploadSessionModel.create({
    user_id: input.userId,
    folder: resolveUploadFolder(input.folder, { userId: input.userId }),
    storage: input.storage ?? 'AUTO',
    visibility: input.visibility ?? 'PUBLIC',
    file_name: cleanFileName(input.fileName),
    mime_type: uploadText(input.mimeType),
    description: uploadText(input.description),
    settings_surface: settings,
    surface: input.meta.surface || settings,
    origin: input.meta.origin ?? '',
    source: input.meta.source ?? 'UPLOAD',
    ...own,
  });
}

/** Store the file a session was opened for, as it was described when it was opened. */
function storeFor(session: IUploadSession, filePath: string, fileName: string): Promise<StoredUpload> {
  return storeManagedUpload({
    filePath,
    fileName,
    mimeType: session.mime_type,
    folder: session.folder,
    storage: session.storage,
    visibility: session.visibility,
    description: session.description,
    surface: session.settings_surface,
    userId: session.user_id,
    meta: { userId: session.user_id, surface: session.surface, origin: session.origin, source: session.source },
  });
}

const failureText = (error: unknown): string => (error instanceof Error ? error.message : 'The upload failed').slice(0, 500);

/** Store the file and close the session either way; the caller is told the same failure. */
async function settle(session: IUploadSession, filePath: string, fileName: string): Promise<StoredUpload> {
  try {
    const stored = await storeFor(session, filePath, fileName);
    await UploadSessionModel.updateOne({ _id: session._id }, { $set: { status: 'COMPLETED', media_file_id: stored.id, error: '' } });
    return stored;
  } catch (error) {
    await UploadSessionModel.updateOne({ _id: session._id }, { $set: { status: 'FAILED', error: failureText(error) } });
    throw error;
  }
}

async function ownSession(id: string, userId: string): Promise<IUploadSession> {
  const session = mongoose.isValidObjectId(id) ? await UploadSessionModel.findOne({ _id: id, user_id: userId }) : null;
  if (!session) throw notFound();
  return session;
}

/** The chunked session, refused once it is closed or past its time. */
async function openChunked(id: string, userId: string): Promise<IUploadSession> {
  const session = await ownSession(id, userId);
  if (session.kind !== 'CHUNKED') throw notFound();
  if (session.status !== 'OPEN') throw badUploadInput('upload_id', `This upload is ${session.status.toLowerCase()}. Start a new one.`);
  if (session.expires_at.getTime() <= Date.now()) throw badUploadInput('upload_id', 'This upload expired. Start a new one.');
  return session;
}

const missingParts = (session: IUploadSession): number[] => {
  const have = new Set(session.received);
  return Array.from({ length: session.total_chunks }, (_unused, index) => index).filter((index) => !have.has(index));
};

async function toPubSession(session: IUploadSession) {
  const doc = session.media_file_id ? await MediaFileModel.findById(session.media_file_id) : null;
  return {
    upload_id: String(session._id),
    status: session.status,
    file_name: session.file_name,
    folder: session.folder,
    storage: session.storage,
    visibility: session.visibility,
    total_chunks: session.total_chunks,
    received_chunks: session.received.length,
    missing_chunks: session.status === 'OPEN' ? missingParts(session).slice(0, 100) : [],
    received_bytes: session.received_bytes,
    max_chunk_bytes: MAX_CHUNK_BYTES,
    max_bytes: UPLOAD_MAX_BYTES,
    expires_at: session.expires_at.toISOString(),
    error: session.error || null,
    file: doc ? toStoredUpload(doc) : null,
  };
}

export const uploadSessionService = {
  /** A one-time link to POST one file to. It is the way in, never the file's address. */
  async createLink(input: SessionInput) {
    const token = randomBytes(32).toString('base64url');
    const session = await openSession(input, {
      kind: 'LINK',
      token_hash: hashOf(token),
      expires_at: new Date(Date.now() + UPLOAD_TICKET_TTL_MS),
    });
    const params = new URLSearchParams({ ticket: token });
    const fileName = (input.fileName ?? '').trim().slice(0, 120);
    if (fileName) params.set('fileName', fileName);
    const { serverUrl } = await getUrlConfigs();
    const uploadUrl = `${trimTrailingSlash(serverUrl)}/upload?${params.toString()}`;
    return {
      upload_id: String(session._id),
      upload_url: uploadUrl,
      expires_at: session.expires_at.toISOString(),
      max_bytes: UPLOAD_MAX_BYTES,
      curl_example: `curl -F "file=@<path>" "${uploadUrl}"`,
      storage: session.storage,
      visibility: session.visibility,
    };
  },

  /** Spend a link: the session it opens, or null when it is unknown, used or expired. */
  claimLink(token: string): Promise<IUploadSession | null> {
    if (!token || mongoose.connection.readyState !== 1) return Promise.resolve(null);
    return UploadSessionModel.findOneAndUpdate(
      { token_hash: hashOf(token), kind: 'LINK', status: 'OPEN', expires_at: { $gt: new Date() } },
      { $set: { status: 'PROCESSING' } },
      { new: true }
    ).exec();
  },

  /** The file a claimed link was sent. */
  finishLink: (session: IUploadSession, filePath: string, fileName: string): Promise<StoredUpload> =>
    settle(session, filePath, cleanFileName(session.file_name || fileName) || `upload-${Date.now()}`),

  /** A claimed link whose request carried nothing that could be stored. */
  async failLink(session: IUploadSession, reason: string): Promise<void> {
    await UploadSessionModel.updateOne({ _id: session._id }, { $set: { status: 'FAILED', error: reason.slice(0, 500) } });
  },

  async startChunked(input: SessionInput & { totalChunks: number; checksum?: string | null }) {
    if (!cleanFileName(input.fileName)) throw badUploadInput('file_name', 'Give the file a name with its extension.');
    if (!Number.isInteger(input.totalChunks) || input.totalChunks < 1 || input.totalChunks > MAX_CHUNKS) {
      throw badUploadInput('total_chunks', `Send the file in 1 to ${MAX_CHUNKS} parts.`);
    }
    const checksum = uploadText(input.checksum).toLowerCase();
    if (checksum && !/^[\da-f]{64}$/.test(checksum)) throw badUploadInput('checksum_sha256', 'Give the sha-256 as 64 hexadecimal characters.');
    const session = await openSession(input, {
      kind: 'CHUNKED',
      total_chunks: input.totalChunks,
      checksum,
      expires_at: new Date(Date.now() + CHUNKED_TTL_MS),
    });
    return toPubSession(session);
  },

  /** Add (or send again) one part. Parts may come in any order. */
  async addChunk(input: { uploadId: string; index: number; base64: string; userId: string }) {
    const session = await openChunked(input.uploadId, input.userId);
    if (!Number.isInteger(input.index) || input.index < 0 || input.index >= session.total_chunks) {
      throw badUploadInput('chunk_index', `Parts are numbered 0 to ${session.total_chunks - 1}.`);
    }
    const bytes = decodeBase64('chunk_base64', input.base64, MAX_CHUNK_BYTES);
    if (session.received_bytes + bytes.length > UPLOAD_MAX_BYTES) {
      throw badUploadInput('chunk_base64', `The file is larger than ${UPLOAD_MAX_BYTES / (1024 * 1024)} MB.`);
    }
    const grew = await writePart(String(session._id), input.index, bytes);
    const updated = await UploadSessionModel.findOneAndUpdate(
      { _id: session._id, status: 'OPEN' },
      { $addToSet: { received: input.index }, $inc: { received_bytes: grew } },
      { new: true }
    );
    if (updated) return toPubSession(updated);
    // Closed while this part was on its way. Its directory belongs to whoever closed
    // it; a part that lands after that is swept as an orphan.
    throw badUploadInput('upload_id', 'This upload is already closed. Start a new one.');
  },

  /** Join the parts and store the file. Asking again after it worked answers with the same file. */
  async completeChunked(uploadId: string, userId: string): Promise<StoredUpload> {
    const known = await ownSession(uploadId, userId);
    if (known.status === 'COMPLETED' && known.media_file_id) {
      const doc = await MediaFileModel.findById(known.media_file_id);
      if (doc) return toStoredUpload(doc);
    }
    const session = await openChunked(uploadId, userId);
    const missing = missingParts(session);
    if (missing.length) {
      throw badUploadInput('upload_id', `Parts still missing: ${missing.slice(0, 20).join(', ')}${missing.length > 20 ? '…' : ''}. Send them, then complete.`);
    }
    const claimed = await UploadSessionModel.findOneAndUpdate(
      { _id: session._id, status: 'OPEN' },
      { $set: { status: 'PROCESSING' } },
      { new: true }
    );
    if (!claimed) throw badUploadInput('upload_id', 'This upload is already being completed.');
    const id = String(claimed._id);
    try {
      const joined = await joinParts(id, claimed.total_chunks);
      await assertChecksum(claimed, joined);
      return await settle(claimed, joined, claimed.file_name);
    } catch (error) {
      await UploadSessionModel.updateOne({ _id: claimed._id, status: 'PROCESSING' }, { $set: { status: 'FAILED', error: failureText(error) } });
      throw error;
    } finally {
      await removeParts(id);
    }
  },

  async cancelChunked(uploadId: string, userId: string) {
    const session = await openChunked(uploadId, userId);
    const updated = await UploadSessionModel.findOneAndUpdate(
      { _id: session._id, status: 'OPEN' },
      { $set: { status: 'CANCELLED' } },
      { new: true }
    );
    await removeParts(String(session._id));
    return toPubSession(updated ?? session);
  },

  async status(uploadId: string, userId: string) {
    return toPubSession(await ownSession(uploadId, userId));
  },
};

async function assertChecksum(session: IUploadSession, filePath: string): Promise<void> {
  if (!session.checksum) return;
  if ((await sha256OfFile(filePath)) !== session.checksum) {
    throw badUploadInput('checksum_sha256', 'The joined parts do not match the checksum. Start again and send every part in full.');
  }
}

/** Close sessions nobody finished and remove the parts they left on disk. */
export async function sweepUploadSessions(now = new Date()): Promise<number> {
  const abandoned = await UploadSessionModel.find({ status: { $in: ['OPEN', 'PROCESSING'] }, expires_at: { $lte: now } })
    .select('_id')
    .limit(500)
    .lean();
  await inSequence(abandoned, async ({ _id }) => {
    await UploadSessionModel.updateOne(
      { _id, status: { $in: ['OPEN', 'PROCESSING'] } },
      { $set: { status: 'FAILED', error: 'The upload expired before it was finished.' } }
    );
    await removeParts(String(_id));
  });
  // Directories whose session is already gone (the TTL index, a crash mid-way).
  const orphans = await stalePartDirs(new Date(now.getTime() - 2 * CHUNKED_TTL_MS));
  await inSequence(orphans, (name) => removeParts(name));
  const removed = abandoned.length + orphans.length;
  if (removed) logs.server.info('uploadedFile', 'sweepSessions', { abandoned: abandoned.length, orphans: orphans.length });
  return removed;
}

export const startUploadSessionSweeper = (): (() => void) =>
  startClusterJob({
    component: 'uploadedFile',
    operation: 'sweepSessions',
    firstDelayMs: 5 * 60_000,
    intervalMs: 15 * 60_000,
    run: () => sweepUploadSessions(),
  });
