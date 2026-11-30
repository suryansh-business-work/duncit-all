import path from 'node:path';
import fsp from 'node:fs/promises';
import { GraphQLError } from 'graphql';
import { getUrlConfigs } from '@config/url-configs';
import { OWN_MEDIA_PATH, isOwnMediaUrl, rememberOwnMediaOrigin, trimTrailingSlash } from '@utils/url';
import { signedLink } from '@utils/signed-link';
import { deleteStoredFile, diskUsage, ensureDir, hasRoomIn, pathInside, safeStoredName, type DiskUsage } from './diskStore';

/**
 * The VPS media store: where a file over ImageKit's 20 MiB account ceiling, or
 * one somebody chose the VPS for, is kept, served by nginx at `<serverUrl>/media/<storedName>` with its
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

/** The `fileId` prefix of a PRIVATE file kept here. */
export const VPS_PRIVATE_FILE_ID_PREFIX = 'vps-private:';

/**
 * Private files live in a directory of their own, bind-mounted like the public
 * one (`/opt/duncit/vps-private`) and NOT known to nginx at all: no rewrite or
 * alias mistake can turn one into a public link. The only way out is the
 * server's signed-link route (routes/upload.files.ts).
 */
export const vpsPrivateRoot = (): string => path.resolve(process.env.VPS_PRIVATE_DIR || path.join(process.cwd(), 'vps-private'));

/** Absolute path of a private stored file, or null when the name would escape the directory. */
export const vpsPrivatePath = (name: string): string | null => pathInside(vpsPrivateRoot(), name);

/** Absolute path of a stored file, or null when the name would escape the directory. */
export const vpsFilePath = (name: string): string | null => pathInside(vpsMediaRoot(), name);

/** The stored name behind a `vps:<name>` file id; null for any other id. */
export function vpsNameFromFileId(fileId: string | null | undefined): string | null {
  const id = fileId ?? '';
  if (!id.startsWith(VPS_FILE_ID_PREFIX)) return null;
  const name = id.slice(VPS_FILE_ID_PREFIX.length);
  return vpsFilePath(name) ? name : null;
}

/** The stored name behind a `vps-private:<name>` file id; null for any other id. */
export function vpsPrivateNameFromFileId(fileId: string | null | undefined): string | null {
  const id = fileId ?? '';
  if (!id.startsWith(VPS_PRIVATE_FILE_ID_PREFIX)) return null;
  const name = id.slice(VPS_PRIVATE_FILE_ID_PREFIX.length);
  return vpsPrivatePath(name) ? name : null;
}

/** Where the server serves a private file: nothing without a signed `token`. */
export const PRIVATE_FILE_PATH = '/upload/private/';
export const PRIVATE_LINK_TTL_MS = 10 * 60_000;
const privateLink = signedLink('vps-private-media', PRIVATE_LINK_TTL_MS);

/** The address of a private file — its record's url. It answers 404 until it carries a signed token. */
export async function vpsPrivateUrl(name: string): Promise<string> {
  const { serverUrl } = await getUrlConfigs();
  return `${trimTrailingSlash(serverUrl)}${PRIVATE_FILE_PATH}${encodeURIComponent(name)}`;
}

/** A link that opens one private file for the next few minutes. */
export async function signedVpsPrivateUrl(name: string): Promise<{ url: string; expiresAt: Date }> {
  const token = privateLink.sign(name);
  return { url: `${await vpsPrivateUrl(name)}?token=${token}`, expiresAt: new Date(Date.now() + PRIVATE_LINK_TTL_MS) };
}

/** The private file `token` opens, when it was signed for exactly this name; null otherwise. */
export const openPrivateFile = (name: string, token: string): string | null =>
  privateLink.verify(token) === name ? vpsPrivatePath(name) : null;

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
  /** PRIVATE keeps it in the directory nginx does not serve. */
  visibility?: 'PUBLIC' | 'PRIVATE';
}): Promise<VpsStoredFile> {
  const isPrivate = input.visibility === 'PRIVATE';
  const root = isPrivate ? vpsPrivateRoot() : vpsMediaRoot();
  await ensureDir(root);
  if (!(await hasRoomIn(root, input.size))) {
    throw new GraphQLError('The server is low on storage, so this file was not kept. Try a smaller file.', {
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
  if (isPrivate) return { url: await vpsPrivateUrl(name), fileId: `${VPS_PRIVATE_FILE_ID_PREFIX}${name}`, name };
  return { url: await vpsMediaUrl(name), fileId: `${VPS_FILE_ID_PREFIX}${name}`, name };
}

/** Remove a stored file by name. Missing is success. */
export const deleteVpsFile = (name: string): Promise<void> => deleteStoredFile(vpsMediaRoot(), name);

/** Remove a private stored file by name. Missing is success. */
export const deleteVpsPrivateFile = (name: string): Promise<void> => deleteStoredFile(vpsPrivateRoot(), name);

/** The file on disk behind either kind of VPS file id; null for an ImageKit id. */
export function vpsPathFromFileId(fileId: string | null | undefined): string | null {
  const publicName = vpsNameFromFileId(fileId);
  if (publicName) return vpsFilePath(publicName);
  const privateName = vpsPrivateNameFromFileId(fileId);
  return privateName ? vpsPrivatePath(privateName) : null;
}

/** The volume the store lives on, or null when it cannot be measured. */
export async function vpsDiskUsage(): Promise<DiskUsage | null> {
  const root = vpsMediaRoot();
  await ensureDir(root).catch(() => undefined);
  return diskUsage(root);
}
