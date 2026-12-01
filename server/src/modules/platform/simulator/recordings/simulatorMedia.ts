import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { GraphQLError } from 'graphql';
import { getUrlConfigs } from '@config/url-configs';
import { deleteVpsPrivateFile, saveToVps, vpsPathFromFileId, vpsPrivateNameFromFileId } from '@modules/platform/upload/vpsMediaStore';
import { sha256OfFile } from '@modules/platform/uploadedFile/uploadedFile.store';
import { inSequence } from '@utils/in-sequence';
import { signedLink } from '@utils/signed-link';
import { workerFetch, type WorkerKind } from '../worker/simulatorWorker.client';

/**
 * The simulator's own private media: raw recordings, posters, narration and
 * unpublished renders. They are in the VPS private store but not in the Uploads
 * console — a raw recording is opened by whoever may view recordings, not by
 * everybody who may read uploads. A published video goes through the Uploads
 * store like any other (publish/simulatorPublishMedia.ts).
 */

const HOUR_MS = 60 * 60 * 1000;
const LINK_TTL_MS = 4 * HOUR_MS;
const mediaLink = signedLink('simulator-media', LINK_TTL_MS);

/** The start of the current hour: the same file has the same link all hour, so a player does not fetch it again. */
const windowStart = (now: number): number => now - (now % HOUR_MS);

/** A link that plays one private file for a few hours; '' when there is no file. */
export async function mediaUrl(fileId: string, now = Date.now()): Promise<string> {
  if (!fileId) return '';
  const { serverUrl } = await getUrlConfigs();
  return `${serverUrl.replace(/\/+$/, '')}/simulator/media/${mediaLink.sign(fileId, windowStart(now))}`;
}

/** The same file for the render worker, over the private network. */
export function internalMediaUrl(fileId: string, now = Date.now()): string {
  const base = process.env.SIMULATOR_SERVER_URL || 'http://server:2001';
  return `${base}/simulator/media/${mediaLink.sign(fileId, windowStart(now))}`;
}

/** Where a stored file is, or null when it is gone. */
export function mediaPath(fileId: string): string | null {
  const file = vpsPathFromFileId(fileId);
  return file && fs.existsSync(file) ? file : null;
}

/** The file a link opens, or null when it is forged, expired or gone. */
export function openMedia(token: string): string | null {
  const fileId = mediaLink.verify(token);
  return fileId ? mediaPath(fileId) : null;
}

export interface StoredMedia {
  file_id: string;
  size_bytes: number;
  checksum: string;
}

async function keep(file: string, fileName: string): Promise<StoredMedia> {
  const { size } = await fsp.stat(file);
  const checksum = await sha256OfFile(file);
  const { fileId } = await saveToVps({ fileName, size, visibility: 'PRIVATE', write: (dest) => fsp.copyFile(file, dest) });
  return { file_id: fileId, size_bytes: size, checksum };
}

async function withTemp<T>(work: (file: string) => Promise<T>): Promise<T> {
  const file = path.join(os.tmpdir(), `simulator-${randomUUID()}`);
  try {
    return await work(file);
  } finally {
    await fsp.rm(file, { force: true });
  }
}

const COLLECT_TIMEOUT_MS = 10 * 60_000;

/**
 * Brings one file from a worker into the private store. When the worker said
 * what it made, the bytes must match: a truncated copy is not the recording.
 */
export function collectFromWorker(kind: WorkerKind, workerPath: string, fileName: string, expected = ''): Promise<StoredMedia> {
  return withTemp(async (file) => {
    const response = await workerFetch(kind, workerPath, { timeoutMs: COLLECT_TIMEOUT_MS });
    await pipeline(Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]), fs.createWriteStream(file));
    const stored = await keep(file, fileName);
    if (expected && stored.checksum !== expected) {
      await removeMedia(stored.file_id);
      throw new GraphQLError('The file did not arrive complete.', { extensions: { code: 'CHECKSUM_MISMATCH' } });
    }
    return stored;
  });
}

/** Keeps bytes this server made itself (narration audio, a subtitle file). */
export async function keepBytes(bytes: Buffer, fileName: string): Promise<StoredMedia & { path: string }> {
  let file = '';
  const write = (dest: string): Promise<void> => {
    file = dest;
    return fsp.writeFile(dest, bytes);
  };
  const { fileId } = await saveToVps({ fileName, size: bytes.length, visibility: 'PRIVATE', write });
  return { path: file, file_id: fileId, size_bytes: bytes.length, checksum: createHash('sha256').update(bytes).digest('hex') };
}

type Keep = <M extends StoredMedia>(media: Promise<M>) => Promise<M>;

/** Work that stores several files: when it fails, none of them is left behind. */
export async function storeTogether<T>(work: (keep: Keep) => Promise<T>): Promise<T> {
  const stored: string[] = [];
  const keep: Keep = async (media) => {
    const made = await media;
    stored.push(made.file_id);
    return made;
  };
  try {
    return await work(keep);
  } catch (error) {
    await inSequence(stored, removeMedia);
    throw error;
  }
}

/** Removes a private file. Missing is success. */
export async function removeMedia(fileId: string): Promise<void> {
  const name = vpsPrivateNameFromFileId(fileId);
  if (name) await deleteVpsPrivateFile(name);
}
