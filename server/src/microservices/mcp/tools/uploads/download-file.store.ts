import { promises as fsp } from 'node:fs';
import path from 'node:path';
import { extensionForMime, extensionOf } from '@modules/platform/upload/mediaKind';
import {
  PRIVATE_LINK_TTL_MS,
  deleteVpsPrivateFile,
  saveToVps,
  signedVpsPrivateUrl,
  vpsPrivateRoot,
} from '@modules/platform/upload/vpsMediaStore';
import { startClusterJob } from '@utils/clusterJob';
import type { DownloadedFile } from './download-file.operations';

/**
 * Where uploads_download_file keeps a file for its link: the VPS private
 * directory nginx never serves, opened only by a signed link that dies after
 * ten minutes, and swept away soon after. Every name carries DOWNLOAD_MARK
 * after the store's UUID, so the sweep can never touch another feature's files.
 */

export const DOWNLOAD_MARK = 'mcp-download-';
/** A file outlives its link by five minutes, then the sweep removes it. */
export const DOWNLOAD_KEEP_MS = PRIVATE_LINK_TTL_MS + 5 * 60_000;
const SWEEP_EVERY_MS = 5 * 60_000;
/** A stored name is `<uuid>-<name>`: 36 characters and a dash. */
const UUID_PREFIX = 37;

/**
 * The extensions a download may keep. The file route serves by extension, so
 * anything else (a WhatsApp file sent as HTML or SVG, say) is kept as .bin and
 * can only ever be saved, never rendered on Duncit's own origin.
 */
const SAFE_EXTENSIONS: ReadonlySet<string> = new Set([
  'pdf', 'csv', 'txt', 'jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'mp4', '3gp', 'mov',
  'ogg', 'opus', 'mp3', 'm4a', 'aac', 'amr', 'wav', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx',
]);

/** The name a download is kept under: its own name with a safe extension, marked as ours. */
export function downloadName(fileName: string, mime: string): string {
  const own = extensionOf(fileName);
  const base = own ? fileName.slice(0, -(own.length + 1)) : fileName;
  const fromMime = extensionForMime(mime);
  let extension = 'bin';
  if (SAFE_EXTENSIONS.has(own)) extension = own;
  else if (SAFE_EXTENSIONS.has(fromMime)) extension = fromMime;
  return `${DOWNLOAD_MARK}${base}.${extension}`;
}

export interface StoredDownload {
  url: string;
  expires_at: string;
  file_name: string;
  mime: string;
  bytes: number;
}

/** Keep one file and hand back a link that saves it, valid for ten minutes. */
export async function storeDownload(file: DownloadedFile): Promise<StoredDownload> {
  const data = file.base64 === undefined ? Buffer.from(file.text ?? '', 'utf8') : Buffer.from(file.base64, 'base64');
  const stored = await saveToVps({
    fileName: downloadName(file.fileName, file.mime),
    size: data.length,
    visibility: 'PRIVATE',
    write: (dest) => fsp.writeFile(dest, data),
  });
  const link = await signedVpsPrivateUrl(stored.name);
  return {
    // download=1: always saved as an attachment under its own name, never opened in the page.
    url: `${link.url}&download=1`,
    expires_at: link.expiresAt.toISOString(),
    file_name: stored.name.slice(UUID_PREFIX + DOWNLOAD_MARK.length),
    mime: file.mime,
    bytes: data.length,
  };
}

/** Remove every download older than DOWNLOAD_KEEP_MS. Answers how many went. */
export async function sweepDownloads(now: number = Date.now()): Promise<number> {
  const root = vpsPrivateRoot();
  const names = await fsp.readdir(root).catch(() => [] as string[]);
  let removed = 0;
  for (const name of names.filter((entry) => entry.slice(UUID_PREFIX).startsWith(DOWNLOAD_MARK))) {
    const stat = await fsp.stat(path.join(root, name)).catch(() => null);
    if (stat?.isFile() && now - stat.mtimeMs > DOWNLOAD_KEEP_MS) {
      await deleteVpsPrivateFile(name);
      removed += 1;
    }
  }
  return removed;
}

/** Sweep old downloads every five minutes, on the scheduler leader. */
export const startMcpDownloadSweeper = (): (() => void) =>
  startClusterJob({ component: 'mcp-downloads', operation: 'sweep', firstDelayMs: 60_000, intervalMs: SWEEP_EVERY_MS, run: () => sweepDownloads() });
