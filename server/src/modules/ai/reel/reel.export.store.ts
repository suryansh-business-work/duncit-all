import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { artifactsRoot, servedFileUrl } from '@modules/platform/upload/buildArtifactStore';
import { deleteStoredFile, ensureDir, hasRoomIn, pathInside, storedFileSize } from '@modules/platform/upload/diskStore';

/**
 * Where exported reels are kept: a folder on the VPS under the directory nginx
 * already serves for app builds (`/app-builds/reel-exports/<name>`), so a
 * download link is a plain URL that works without a session — for the person
 * who exported it, a teammate, or an MCP client handing the link on.
 *
 * Not ImageKit: an export is a finished file to keep and download, often past
 * ImageKit's 20 MiB account ceiling, and nothing here needs a CDN transform.
 * The name carries a whole random UUID, so a link cannot be guessed from another.
 *
 * The disk is shared with the database — it filled once and took Mongo down —
 * so no upload is admitted that would leave the volume short (see `hasRoomFor`).
 */

export const REEL_EXPORTS_FOLDER = 'reel-exports';

const exportsDir = (): string => path.join(artifactsRoot(), REEL_EXPORTS_FOLDER);

/** The file type of a stored export, from the container the export chose. */
const EXTENSION = /^[a-z\d]{2,5}$/;

/**
 * A new stored name: a random UUID, then the readable part of the name the
 * operator will download, then the file type. Only the basename survives, so
 * nothing the caller sent can reach outside the folder.
 */
export function newExportName(fileName: string, container: string): string {
  const base = path
    .basename(fileName)
    .replace(/\.[^.]*$/, '')
    .replace(/[^\w-]/g, '_')
    .slice(0, 80);
  const ext = EXTENSION.test(container) ? container : 'bin';
  return `${randomUUID()}-${base || 'reel'}.${ext}`;
}

/** Absolute path of a stored export, or null when the name would escape the folder. */
export function exportFilePath(name: string): string | null {
  return pathInside(exportsDir(), name);
}

export function ensureExportsDir(): Promise<void> {
  return ensureDir(exportsDir());
}

/** The download link of a stored export. */
export const exportFileUrl = (name: string): Promise<string> => servedFileUrl(REEL_EXPORTS_FOLDER, name);

/** The size on disk of a stored export, or null when it is not there. */
export function exportFileSize(name: string): Promise<number | null> {
  return storedFileSize(exportsDir(), name);
}

/** Remove a stored export. Missing is success: the record must never be stuck on a file already gone. */
export function deleteExportFile(name: string): Promise<void> {
  return deleteStoredFile(exportsDir(), name);
}

/**
 * Whether the volume can take `bytes` more and still keep its floor free —
 * the one disk guard every VPS store shares (`diskStore.hasRoomIn`).
 */
export function hasRoomFor(bytes: number): Promise<boolean> {
  return hasRoomIn(exportsDir(), bytes);
}
