import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import { sha256OfFile } from '@modules/platform/uploadedFile/uploadedFile.store';
import { signedPrivateUrl } from '@modules/platform/upload/privateMedia';
import { vpsPathFromFileId, vpsPathFromUrl, vpsPrivateNameFromFileId, vpsPrivatePath } from '@modules/platform/upload/vpsMediaStore';
import { mimeFromFileName } from '@modules/platform/upload/mediaKind';
import { isTrustedMediaUrl } from '@utils/url';
import { isObjectIdOrHexString } from 'mongoose';
import type { MediaRefKind } from '../speech.constants';
import { SpeechFailure, type LoadedMedia, type MediaLoader, type SpeechMediaRef } from '../speech.types';

/**
 * Getting a recording onto this server's disk.
 *
 * A reference always names something Duncit holds or already trusts: an upload
 * by id, an address on our own media hosts. A free address is never fetched, so
 * a transcription can not be used to reach inside the network. Modules with
 * their own storage add a loader for their kind.
 */

const FETCH_TIMEOUT_MS = 120_000;
const SIGNED_SECONDS = 600;
const PREFIX = 'duncit-speech-';

const gone = (message: string) => new SpeechFailure('MEDIA_UNAVAILABLE', message);
const tooLarge = (maxBytes: number) => new SpeechFailure('FILE_TOO_LARGE', `The recording is larger than ${Math.floor(maxBytes / (1024 * 1024))} MB.`);

/** Stream bytes to disk, refusing the rest once they pass the limit — with `refuse`'s error when the caller words it its own way. */
export async function writeLimited(source: Readable, destPath: string, maxBytes: number, refuse: (maxBytes: number) => Error = tooLarge): Promise<number> {
  let total = 0;
  const counter = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      total += chunk.length;
      if (total > maxBytes) done(refuse(maxBytes));
      else done(null, chunk);
    },
  });
  await pipeline(source, counter, fs.createWriteStream(destPath));
  return total;
}

/** Fetch one address that has already been vetted. `headers` is for a store that takes credentials. */
export async function fetchLimited(url: string, destPath: string, maxBytes: number, headers?: Record<string, string>): Promise<{ bytes: number; contentType: string }> {
  let res: Response;
  try {
    res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), headers });
  } catch {
    throw gone('The recording could not be fetched from where it is stored.');
  }
  if (!res.ok || !res.body) {
    await res.body?.cancel();
    throw gone(`The recording could not be fetched (HTTP ${res.status}).`);
  }
  if (Number(res.headers.get('content-length') ?? 0) > maxBytes) {
    await res.body.cancel();
    throw tooLarge(maxBytes);
  }
  const bytes = await writeLimited(Readable.fromWeb(res.body as never), destPath, maxBytes);
  return { bytes, contentType: (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase() };
}

async function copyLocal(filePath: string, destPath: string, maxBytes: number): Promise<number> {
  const stat = await fsp.stat(filePath).catch(() => null);
  if (!stat?.isFile()) throw gone('The recording is no longer stored.');
  if (stat.size > maxBytes) throw tooLarge(maxBytes);
  await fsp.copyFile(filePath, destPath);
  return stat.size;
}

const nameOf = (url: string): string => {
  try {
    const { pathname } = new URL(url);
    return decodeURIComponent(pathname.slice(pathname.lastIndexOf('/') + 1)) || 'recording';
  } catch {
    return 'recording';
  }
};

async function loadAddress(url: string, destPath: string, maxBytes: number): Promise<LoadedMedia> {
  const fileName = nameOf(url);
  const local = vpsPathFromUrl(url);
  if (local) return { fileName, mimeType: mimeFromFileName(fileName), sizeBytes: await copyLocal(local, destPath, maxBytes) };
  const fetched = await fetchLimited(url, destPath, maxBytes);
  return { fileName, mimeType: fetched.contentType, sizeBytes: fetched.bytes };
}

const loadTrustedUrl: MediaLoader = async (value, destPath, maxBytes) => {
  if (!isTrustedMediaUrl(value)) throw gone('Only a recording in the Duncit media store can be transcribed.');
  return loadAddress(value, destPath, maxBytes);
};

const loadUpload: MediaLoader = async (value, destPath, maxBytes) => {
  const doc = isObjectIdOrHexString(value) ? await MediaFileModel.findOne({ _id: value, status: 'ACTIVE' }).lean() : null;
  if (!doc) throw gone('That upload does not exist any more.');
  const described = { fileName: doc.file_name, mimeType: doc.mime_type };
  const local = vpsPathFromFileId(doc.file_id);
  if (local) return { ...described, sizeBytes: await copyLocal(local, destPath, maxBytes) };
  const url = doc.visibility === 'PRIVATE' ? (await signedPrivateUrl(doc.url, SIGNED_SECONDS)).url : doc.url;
  if (!isTrustedMediaUrl(url)) throw gone('That upload is stored somewhere recordings are not read from.');
  const { bytes } = await fetchLimited(url, destPath, maxBytes);
  return { ...described, sizeBytes: bytes };
};

/** A file in this server's private store, by its `vps-private:` id (a carrier recording we copied in). */
const loadPrivateFile: MediaLoader = async (value, destPath, maxBytes) => {
  const name = vpsPrivateNameFromFileId(value);
  const local = name ? vpsPrivatePath(name) : null;
  if (!name || !local) throw gone('That recording is not in the private store.');
  return { fileName: name, mimeType: mimeFromFileName(name), sizeBytes: await copyLocal(local, destPath, maxBytes) };
};

const loaders = new Map<MediaRefKind, MediaLoader>([
  ['MEDIA_URL', loadTrustedUrl],
  ['UPLOAD', loadUpload],
  ['PRIVATE_FILE', loadPrivateFile],
]);

/** Add a loader for a kind a module stores itself (Intel files, Drive clips, Twilio recordings). */
export function registerMediaLoader(kind: MediaRefKind, loader: MediaLoader): void {
  loaders.set(kind, loader);
}

export interface SpooledMedia extends LoadedMedia {
  path: string;
  checksum: string;
}

export const newSpoolPath = (): string => path.join(os.tmpdir(), `${PREFIX}${randomUUID()}`);

/** Put a recording on disk and fingerprint it. The caller removes `path`. */
export async function spoolMedia(ref: SpeechMediaRef, maxBytes: number): Promise<SpooledMedia> {
  const loader = loaders.get(ref.kind);
  if (!loader) throw gone('Recordings of that kind cannot be read here.');
  const destPath = newSpoolPath();
  try {
    const loaded = await loader(ref.value, destPath, maxBytes);
    if (loaded.sizeBytes === 0) throw new SpeechFailure('UNSUPPORTED_MEDIA', 'The recording is empty.');
    return { ...loaded, path: destPath, checksum: await sha256OfFile(destPath) };
  } catch (error) {
    await removeSpooled(destPath);
    if (error instanceof SpeechFailure) throw error;
    throw gone(error instanceof Error ? error.message : 'The recording could not be read.');
  }
}

export async function removeSpooled(filePath: string): Promise<void> {
  await fsp.rm(filePath, { force: true });
}

/** Delete what a crashed process left behind, past the retention period. Returns how many. */
export async function sweepSpool(olderThanMs: number, now = Date.now()): Promise<number> {
  const names = (await fsp.readdir(os.tmpdir())).filter((name) => name.startsWith(PREFIX));
  const removed = await Promise.all(
    names.map(async (name) => {
      const file = path.join(os.tmpdir(), name);
      const stat = await fsp.stat(file).catch(() => null);
      if (!stat || now - stat.mtimeMs < olderThanMs) return false;
      await removeSpooled(file);
      return true;
    })
  );
  return removed.filter(Boolean).length;
}
