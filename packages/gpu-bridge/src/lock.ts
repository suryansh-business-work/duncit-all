import { closeSync, openSync, readFileSync, rmSync, writeSync } from 'node:fs';
import path from 'node:path';
import { ensureDir } from './files.js';

/** One bridge per computer: two would answer for the same job. */

const alive = (pid: number): boolean => {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: it is there, and it is not ours to signal.
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
};

function holder(file: string): number {
  try {
    return Number(readFileSync(file, 'utf8'));
  } catch {
    return 0;
  }
}

function take(file: string): boolean {
  try {
    const handle = openSync(file, 'wx', 0o600);
    writeSync(handle, String(process.pid));
    closeSync(handle);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw error;
  }
}

/** The lock, as a function that lets go of it; null when another bridge is running. A lock its bridge died holding is taken over. */
export function lock(dir: string): (() => void) | null {
  ensureDir(dir);
  const file = path.join(dir, 'bridge.lock');
  if (!take(file)) {
    if (alive(holder(file))) return null;
    rmSync(file, { force: true });
    if (!take(file)) return null;
  }
  return () => rmSync(file, { force: true });
}
