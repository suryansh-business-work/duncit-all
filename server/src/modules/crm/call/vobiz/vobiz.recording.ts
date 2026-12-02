import fsp from 'node:fs/promises';
import { fetchLimited } from '@modules/ai/speech/media/speech.media';
import { saveToVps, vpsPrivatePath, vpsPrivateUrl, VPS_PRIVATE_FILE_ID_PREFIX } from '@modules/platform/upload/vpsMediaStore';
import { vobizHeaders, type VobizAuth } from './vobiz.client';

/**
 * Vobiz recordings sit behind the account's own credentials and their links
 * may expire, so each one is copied once into this server's PRIVATE store
 * (the directory nginx never serves). The portal and the app play it through
 * a short-lived signed link; transcription reads the file straight off disk.
 */

/** Room asked of the volume up front; a recording of a long call stays well under it. */
const RESERVE_BYTES = 64 * 1024 * 1024;
const MAX_BYTES = 512 * 1024 * 1024;
const VOBIZ_MEDIA_HOST = /(^|\.)vobiz\.ai$/i;

/** Only a Vobiz host is ever fetched with the account's credentials. */
export function isVobizMediaUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && VOBIZ_MEDIA_HOST.test(parsed.hostname);
  } catch {
    return false;
  }
}

/** A file Vobiz labels `.mp3` can hold WAV: the first bytes decide the extension. */
export function audioExtension(head: Buffer): 'wav' | 'mp3' {
  return head.subarray(0, 4).toString('ascii') === 'RIFF' ? 'wav' : 'mp3';
}

async function firstBytes(filePath: string): Promise<Buffer> {
  const handle = await fsp.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(4);
    await handle.read(buffer, 0, 4, 0);
    return buffer;
  } finally {
    await handle.close();
  }
}

export interface StoredRecording {
  /** `vps-private:<name>`: what transcription and signing read. */
  fileId: string;
  /** The unsigned address; it answers 404 until it carries a signed token. */
  url: string;
  bytes: number;
}

export async function storeVobizRecording(auth: VobizAuth, recordingUrl: string, logId: string): Promise<StoredRecording> {
  if (!isVobizMediaUrl(recordingUrl)) throw new Error('The recording is not on a Vobiz host');
  let bytes = 0;
  let extension: 'wav' | 'mp3' = 'mp3';
  const stored = await saveToVps({
    fileName: `crm-call-${logId}.audio`,
    size: RESERVE_BYTES,
    visibility: 'PRIVATE',
    write: async (dest) => {
      const fetched = await fetchLimited(recordingUrl, dest, MAX_BYTES, vobizHeaders(auth));
      bytes = fetched.bytes;
      extension = audioExtension(await firstBytes(dest));
    },
  });
  // The stored name keeps the real container, so a download opens in the right player.
  const renamed = stored.name.replace(/\.audio$/, `.${extension}`);
  if (renamed !== stored.name) {
    const from = vpsPrivatePath(stored.name);
    const to = vpsPrivatePath(renamed);
    if (from && to) {
      await fsp.rename(from, to);
      return { fileId: `${VPS_PRIVATE_FILE_ID_PREFIX}${renamed}`, url: await vpsPrivateUrl(renamed), bytes };
    }
  }
  return { fileId: stored.fileId, url: stored.url, bytes };
}
