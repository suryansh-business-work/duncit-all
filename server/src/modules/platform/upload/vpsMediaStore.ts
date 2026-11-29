import path from 'node:path';
import fsp from 'node:fs/promises';
import { GraphQLError } from 'graphql';
import { getUrlConfigs } from '@config/url-configs';
import { OWN_MEDIA_PATH, isOwnMediaUrl, rememberOwnMediaOrigin, trimTrailingSlash } from '@utils/url';
import { deleteStoredFile, diskUsage, ensureDir, hasRoomIn, pathInside, safeStoredName, type DiskUsage } from './diskStore';

/**
 * The VPS media store: where a file over ImageKit's 20 MiB account ceiling is
 * kept instead, served by nginx at `<serverUrl>/media/<storedName>` with its
 * real type and `nosniff`.
 *
 * Defaults to `<cwd>/vps-media` — `/app/vps-media` in the container, the path
 * compose bind-mounts from `/opt/duncit/vps-media` (`/opt/duncit-staging/…` on
 * staging). Read on every call so a test, or an operator, can point it elsewhere.
 *
 * Flat on purpose: the folder a file belongs to lives on its `media_files`
 * record, and a stored name that carries a whole random UUID cannot be guessed
 * from another file's link.
 */

/** The `fileId` prefix that marks a file as kept here rather than on ImageKit. */
export const VPS_FILE_ID_PREFIX = 'vps:';

export const vpsMediaRoot = (): string => path.resolve(process.env.VPS_MEDIA_DIR || path.join(process.cwd(), 'vps-media'));

/** Absolute path of a stored file, or null when the name would escape the directory. */
export const vpsFilePath = (name: string): string | null => pathInside(vpsMediaRoot(), name);

/** The stored name behind a `vps:<name>` file id; null for any other id. */
export function vpsNameFromFileId(fileId: string | null | undefined): string | null {
  const id = fileId ?? '';
  if (!id.startsWith(VPS_FILE_ID_PREFIX)) return null;
  const name = id.slice(VPS_FILE_ID_PREFIX.length);
  return vpsFilePath(name) ? name : null;
}

/** The public link of a stored file. Also teaches the URL vetting that this origin serves media. */
export async function vpsMediaUrl(name: string): Promise<string> {
  const { serverUrl } = await getUrlConfigs();
  rememberOwnMediaOrigin(serverUrl);
  return `${trimTrailingSlash(serverUrl)}${OWN_MEDIA_PATH}${encodeURIComponent(name)}`;
}

/** The file on this server's disk behind one of our own `/media/` links; null for any other address. */
export function vpsPathFromUrl(url: string): string | null {
  if (!isOwnMediaUrl(url)) return null;
  try {
    return vpsFilePath(decodeURIComponent(new URL(url).pathname.slice(OWN_MEDIA_PATH.length)));
  } catch {
    return null;
  }
}

export interface VpsStoredFile {
  url: string;
  fileId: string;
  name: string;
}

/**
 * Keep one file: refuse when the volume would be left short, write it under a
 * fresh name, and hand back its link. `write` puts the bytes at the path it is
 * given (a copy from a spooled upload, or a buffer); a half-written file is
 * removed, so a failed write never leaves a broken download behind.
 */
export async function saveToVps(input: {
  fileName: string;
  size: number;
  write: (destPath: string) => Promise<void>;
}): Promise<VpsStoredFile> {
  const root = vpsMediaRoot();
  await ensureDir(root);
  if (!(await hasRoomIn(root, input.size))) {
    throw new GraphQLError('The server is low on storage, so this large file was not kept. Try a smaller file.', {
      extensions: { code: 'STORAGE_FULL' },
    });
  }
  const name = safeStoredName(input.fileName);
  const dest = path.join(root, name);
  try {
    await input.write(dest);
  } catch (error) {
    await fsp.unlink(dest).catch(() => undefined);
    throw error;
  }
  return { url: await vpsMediaUrl(name), fileId: `${VPS_FILE_ID_PREFIX}${name}`, name };
}

/** Remove a stored file by name. Missing is success. */
export const deleteVpsFile = (name: string): Promise<void> => deleteStoredFile(vpsMediaRoot(), name);

/** The volume the store lives on, or null when it cannot be measured. */
export async function vpsDiskUsage(): Promise<DiskUsage | null> {
  const root = vpsMediaRoot();
  await ensureDir(root).catch(() => undefined);
  return diskUsage(root);
}
