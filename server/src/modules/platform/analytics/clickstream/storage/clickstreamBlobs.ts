import { promises as fsp } from 'node:fs';
import path from 'node:path';
import { deleteVpsPrivateFile, saveToVps, signedVpsPrivateUrl, vpsPrivatePath, vpsPrivateRoot } from '@modules/platform/upload/vpsMediaStore';

/**
 * Where the clickstream keeps files too big for the database (spec §7):
 * session-replay chunks, screen-recording frames and heatmap backgrounds. All
 * of them go to the VPS private directory nginx never serves; reading one
 * takes a signed link that expires in ten minutes, handed out only after the
 * reader's permission was checked and their look written to the audit log.
 */

/** Every clickstream file's name carries this after the store's UUID, so the orphan sweep can never touch another feature's files. */
export const BLOB_MARK = 'clickstream-';

export interface StoredBlob {
  name: string;
  bytes: number;
}

export async function saveClickstreamBlob(fileName: string, data: Buffer): Promise<StoredBlob> {
  const stored = await saveToVps({
    fileName: `${BLOB_MARK}${fileName}`,
    size: data.length,
    visibility: 'PRIVATE',
    write: (dest) => fsp.writeFile(dest, data),
  });
  return { name: stored.name, bytes: data.length };
}

export async function readClickstreamBlob(name: string): Promise<Buffer> {
  const file = vpsPrivatePath(name);
  if (!file) throw new Error(`Not a stored clickstream file: ${name}`);
  return fsp.readFile(file);
}

/** A link that opens the file for ten minutes. */
export const clickstreamBlobLink = (name: string) => signedVpsPrivateUrl(name);

/** Every clickstream file in the private store with its age — for the orphan sweep. */
export async function listClickstreamBlobs(): Promise<{ name: string; modified: Date; bytes: number }[]> {
  const root = vpsPrivateRoot();
  const names = await fsp.readdir(root).catch(() => [] as string[]);
  const ours = names.filter((name) => name.slice(37).startsWith(BLOB_MARK));
  const stats = await Promise.all(ours.map(async (name) => ({ name, stat: await fsp.stat(path.join(root, name)).catch(() => null) })));
  return stats.flatMap(({ name, stat }) => (stat?.isFile() ? [{ name, modified: stat.mtime, bytes: stat.size }] : []));
}

/** Missing is success, so a cleanup that runs twice never fails the second time. */
export const deleteClickstreamBlob = (name: string): Promise<void> => deleteVpsPrivateFile(name);
