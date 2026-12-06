import { randomUUID } from 'node:crypto';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { driveToken } from '@modules/ai/reel/reel.drive';
import { reelMediaLinks } from '@modules/ai/reel/reel.media';
import { decodePath } from '@modules/platform/upload/mediaUrl';
import { downloadToFile, publicHttpsUrl } from '@modules/platform/upload/safeDownload';
import { uploadCapBytes } from '@modules/platform/upload/upload.service';
import { nameWithExtension } from '@modules/platform/uploadedFile/uploadedFile.import';
import { logs } from '@observability/log';
import { DRIVE_MANAGE_SCOPE, UPLOAD_API, badInput, driveError, refusal } from './googleDrive.client';
import { FILE_FIELDS, toDriveFile, type DriveFile, type RawDriveFile } from './googleDrive.files';

/**
 * Putting a file INTO Google Drive. The file behind a public https link is
 * first copied to a temp file with the SSRF-safe downloader (https only,
 * public addresses only, every redirect re-checked, capped by the PORTALS
 * Upload Settings for its kind), then sent to Drive's resumable upload in
 * chunks read from disk — a multi-gigabyte video never sits in memory, and a
 * chunk Google did not keep is sent again from where Google says it stopped.
 */

/** Drive wants chunks in multiples of 256 KiB; 8 MiB keeps memory flat and requests few. */
export const CHUNK_BYTES = 32 * 256 * 1024;
const CHUNK_TIMEOUT_MS = 120_000;
/** Times one chunk is retried after Google answers without having kept all of it. */
const MAX_RESENDS = 5;
const SURFACE = 'PORTALS';

export interface UploadRequest {
  url: string;
  folderId: string;
  name?: string | null;
  description?: string | null;
}

async function startSession(name: string, folderId: string, mimeType: string, size: number, description?: string | null): Promise<string> {
  const query = new URLSearchParams({ uploadType: 'resumable', supportsAllDrives: 'true', fields: FILE_FIELDS });
  const res = await fetch(`${UPLOAD_API}/files?${query}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${await driveToken(DRIVE_MANAGE_SCOPE)}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': mimeType || 'application/octet-stream',
      'X-Upload-Content-Length': String(size),
    },
    body: JSON.stringify({ name, parents: [folderId], ...(description ? { description } : {}) }),
    signal: AbortSignal.timeout(CHUNK_TIMEOUT_MS),
  });
  if (!res.ok) throw await refusal(res, 'that folder');
  const session = res.headers.get('location');
  if (!session) throw driveError('Google Drive did not open an upload session. Try again.');
  return session;
}

/** The last byte Google confirms it holds, from a 308's Range header (bytes=0-N); -1 when none. */
export const confirmedThrough = (range: string | null): number => {
  const end = /bytes=0-(\d+)/.exec(range ?? '')?.[1];
  return end === undefined ? -1 : Number(end);
};

/** Send the temp file to the session, chunk by chunk, resuming wherever Google says it stopped. */
export async function sendChunks(session: string, filePath: string, size: number): Promise<RawDriveFile> {
  const handle = await fsp.open(filePath, 'r');
  const buffer = Buffer.alloc(Math.min(CHUNK_BYTES, size));
  try {
    let start = 0;
    let resends = 0;
    while (start < size) {
      const length = Math.min(CHUNK_BYTES, size - start);
      const { bytesRead } = await handle.read(buffer, 0, length, start);
      const end = start + bytesRead - 1;
      const res = await fetch(session, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${await driveToken(DRIVE_MANAGE_SCOPE)}`, 'Content-Range': `bytes ${start}-${end}/${size}` },
        body: buffer.subarray(0, bytesRead),
        signal: AbortSignal.timeout(CHUNK_TIMEOUT_MS),
      });
      if (res.status === 200 || res.status === 201) return (await res.json()) as RawDriveFile;
      if (res.status !== 308) throw await refusal(res, 'that upload');
      const next = confirmedThrough(res.headers.get('range')) + 1;
      if (next <= end) {
        resends += 1;
        if (resends > MAX_RESENDS) throw driveError('Google Drive kept dropping part of the upload. Try again later.');
      } else {
        resends = 0;
      }
      start = next;
    }
    throw driveError('Google Drive did not confirm the upload. Try again.');
  } finally {
    await handle.close();
  }
}

/** A file from a public https link, uploaded into a Drive folder. */
export async function uploadFromUrl(request: UploadRequest, actorId: string): Promise<DriveFile> {
  const url = publicHttpsUrl(request.url);
  const requested = request.name?.trim() || decodePath(path.posix.basename(url.pathname)) || `upload-${Date.now()}`;
  let name = requested;
  const tmp = path.join(os.tmpdir(), `duncit-drive-upload-${randomUUID()}`);
  try {
    const got = await downloadToFile(url, {
      destPath: tmp,
      capFor: (contentType) => {
        name = nameWithExtension(requested, contentType);
        return uploadCapBytes(name, SURFACE);
      },
    });
    if (!got.bytes) throw badInput('url: the link returned an empty file.');
    const session = await startSession(name, request.folderId, got.contentType, got.bytes, request.description);
    const raw = await sendChunks(session, tmp, got.bytes);
    logs.server.info('google-drive', 'upload', { file_id: raw.id, parent: request.folderId, size_bytes: got.bytes, by: actorId });
    return toDriveFile(raw, await reelMediaLinks());
  } finally {
    await fsp.unlink(tmp).catch(() => undefined);
  }
}
