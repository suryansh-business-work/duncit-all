import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import { driveAccessAdvice, driveContent, driveFile, type DriveEntry } from '@modules/ai/reel/reel.drive';
import { writeLimited } from '@modules/ai/speech/media/speech.media';
import { parseDriveItemId } from '@modules/platform/googleDrive/googleDrive.client';
import { badField } from './mediaAsset.errors';
import { FAMILY_WORDS, familyOf, type MediaAssetKind } from './mediaAsset.types';

/**
 * A Google Drive file link given to the Media Library: the file is read with
 * Duncit's Drive account (it must be shared with it) and written to a temp
 * file with a byte cap, so a large clip is never held in memory. What is
 * stored afterwards is the caller's business (mediaAsset.store.ts).
 */

/** Long enough for a few hundred MB on a slow day; the cap stops anything larger. */
const DOWNLOAD_TIMEOUT_MS = 10 * 60_000;

/** The Drive file id behind a Google link, or null when the address is not a Google one. */
export function driveFileIdOf(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (!/(^|\.)google\.com$/i.test(url.hostname)) return null;
  return parseDriveItemId(url.href);
}

/** The file's facts, refused unless it is a file of the family the kind holds. */
export async function driveFileFor(fileId: string, kind: MediaAssetKind): Promise<DriveEntry> {
  const entry = await driveFile(fileId);
  if (!entry || entry.kind === 'FOLDER') {
    throw badField('url', 'That Google Drive link is not a picture, video or sound file. To use a whole folder, add it as a Drive folder.');
  }
  const family = familyOf(kind);
  const found = FAMILY_OF_DRIVE_KIND[entry.kind];
  if (found !== family) {
    throw badField('url', `That Google Drive file is ${FAMILY_WORDS[found]}; the kind ${kind} needs ${FAMILY_WORDS[family]}.`);
  }
  return entry;
}

/** Each Drive file kind as the media family it is. */
const FAMILY_OF_DRIVE_KIND = { IMAGE: 'image', VIDEO: 'video', AUDIO: 'audio' } as const;

const tooLarge = (maxBytes: number) => badField('url', `The file is larger than ${Math.round(maxBytes / (1024 * 1024))} MB.`);

/** The Drive file's bytes at `destPath`, at most `maxBytes` of them. */
export async function downloadDriveFile(entry: DriveEntry, destPath: string, maxBytes: number): Promise<void> {
  if (entry.size_bytes > maxBytes) throw tooLarge(maxBytes);
  const res = await driveContent(entry.id, '', AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS));
  if (!res.ok || !res.body) {
    throw badField('url', `Google Drive would not hand over that file (HTTP ${res.status}). ${await driveAccessAdvice()}`);
  }
  await writeLimited(Readable.fromWeb(res.body as WebReadableStream<Uint8Array>), destPath, maxBytes, tooLarge);
}
