import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * The few things every directory of files the server keeps on the VPS disk has
 * to get right: a stored name nothing the caller sent can steer, a path that
 * cannot leave its directory, and a write that never fills the volume.
 *
 * The disk is shared with the database — it filled once and took Mongo down —
 * so a store asks `hasRoomIn` before it admits a file, and keeps
 * max(5 GiB, 10% of the volume) free whatever it is asked to hold.
 */

/** Always left free on the volume after a write lands: whichever is larger. */
export const MIN_FREE_BYTES = 5 * 1024 * 1024 * 1024;
export const MIN_FREE_SHARE = 0.1;

/**
 * A new stored name: a random UUID, then the readable basename of what was
 * sent (extension kept, so the file is served with its real type). Only the
 * basename survives, so nothing in it can reach outside the directory.
 */
export function safeStoredName(fileName: string, fallback = 'file'): string {
  const base = path
    .basename(fileName || '')
    .replace(/[^\w.-]/g, '_')
    .replace(/^\.+/, '')
    .slice(-120);
  return `${randomUUID()}-${base || fallback}`;
}

/** Absolute path of `name` inside `root`, or null when it would escape it. */
export function pathInside(root: string, name: string): string | null {
  if (!name) return null;
  const base = path.resolve(root);
  const resolved = path.resolve(base, name);
  return resolved.startsWith(base + path.sep) ? resolved : null;
}

/** Create the directory if it is not there yet. Safe to call repeatedly. */
export async function ensureDir(dir: string): Promise<void> {
  await fs.promises.mkdir(dir, { recursive: true });
}

/** The size of a stored file, or null when it is not there (or not a file). */
export async function storedFileSize(root: string, name: string): Promise<number | null> {
  const target = pathInside(root, name);
  if (!target) return null;
  const stat = await fs.promises.stat(target).catch(() => null);
  return stat?.isFile() ? stat.size : null;
}

/** Remove a stored file. Missing is success: a record must never be stuck on a file already gone. */
export async function deleteStoredFile(root: string, name: string): Promise<void> {
  const target = pathInside(root, name);
  if (!target) return;
  await fs.promises.unlink(target).catch(() => undefined);
}

export interface DiskUsage {
  total_bytes: number;
  free_bytes: number;
  /** What every store keeps free: max(5 GiB, 10% of the volume). */
  reserve_bytes: number;
}

/** The volume `dir` lives on, or null when it cannot be measured. */
export async function diskUsage(dir: string): Promise<DiskUsage | null> {
  const stats = await fs.promises.statfs(dir).catch(() => null);
  if (!stats) return null;
  const total = stats.blocks * stats.bsize;
  return {
    total_bytes: total,
    free_bytes: stats.bavail * stats.bsize,
    reserve_bytes: Math.max(MIN_FREE_BYTES, total * MIN_FREE_SHARE),
  };
}

/**
 * Whether the volume `dir` lives on can take `bytes` more and still keep its
 * floor free. A volume that cannot be measured is let through: the upload's own
 * size cap still applies, and refusing every file over a failed statfs would be
 * worse.
 */
export async function hasRoomIn(dir: string, bytes: number): Promise<boolean> {
  await ensureDir(dir);
  const usage = await diskUsage(dir);
  if (!usage) return true;
  return usage.free_bytes - bytes >= usage.reserve_bytes;
}
