import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { GraphQLError } from 'graphql';
import { inSequence } from '@utils/in-sequence';
import { ensureDir, hasRoomIn, pathInside } from '@modules/platform/upload/diskStore';
import { vpsPrivateRoot } from '@modules/platform/upload/vpsMediaStore';

/**
 * A chunked upload's parts, on the private volume: never served, and still
 * there after a restart. One directory per session, one file per part, each
 * written beside its place and renamed into it, so a part is either whole or
 * absent and sending it again simply replaces it.
 */

const PARTS_DIR = '.parts';

const partsRoot = (): string => path.join(vpsPrivateRoot(), PARTS_DIR);

/** Where one session's parts are. The id is a database id, but it is still never trusted as a path. */
function sessionDir(sessionId: string): string {
  const dir = pathInside(partsRoot(), sessionId);
  if (!dir) throw new GraphQLError('That upload does not exist.', { extensions: { code: 'NOT_FOUND' } });
  return dir;
}

const partPath = (sessionId: string, index: number): string => path.join(sessionDir(sessionId), String(index));

/** Write one part; resolves how many bytes the session grew by (0 or less when it replaced one). */
export async function writePart(sessionId: string, index: number, bytes: Buffer): Promise<number> {
  const dir = sessionDir(sessionId);
  await ensureDir(dir);
  if (!(await hasRoomIn(dir, bytes.length))) {
    throw new GraphQLError('The server is low on storage, so this part was not kept.', { extensions: { code: 'STORAGE_FULL' } });
  }
  const target = partPath(sessionId, index);
  const before = (await fsp.stat(target).catch(() => null))?.size ?? 0;
  const writing = `${target}.${randomUUID()}`;
  try {
    await fsp.writeFile(writing, bytes);
    await fsp.rename(writing, target);
  } catch (error) {
    await fsp.unlink(writing).catch(() => undefined);
    throw error;
  }
  return bytes.length - before;
}

/** Join parts 0..total-1 into one file; resolves its path. The caller removes the session's parts after. */
export async function joinParts(sessionId: string, total: number): Promise<string> {
  const joined = path.join(sessionDir(sessionId), `joined-${randomUUID()}`);
  const indexes = Array.from({ length: total }, (_unused, index) => index);
  await fsp.writeFile(joined, '');
  await inSequence(indexes, (index) =>
    pipeline(fs.createReadStream(partPath(sessionId, index)), fs.createWriteStream(joined, { flags: 'a' }))
  );
  return joined;
}

/** Remove everything a session left on disk. Missing is success. */
export const removeParts = (sessionId: string): Promise<void> => fsp.rm(sessionDir(sessionId), { recursive: true, force: true });

/** Every session directory not written to since `before` — left behind by a session that never finished. */
export async function stalePartDirs(before: Date): Promise<string[]> {
  const names = await fsp.readdir(partsRoot()).catch((): string[] => []);
  const checked = await Promise.all(
    names.map(async (name) => {
      const stat = await fsp.stat(path.join(partsRoot(), name)).catch(() => null);
      return stat?.isDirectory() && stat.mtime < before ? name : null;
    })
  );
  return checked.filter((name): name is string => name !== null);
}
