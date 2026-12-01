import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Where the bridge keeps what it must remember: who it is, and the clip it is
 * in the middle of. In the person's own profile, readable by them alone.
 */

export function stateDir(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform, home = os.homedir()): string {
  if (env.DUNCIT_BRIDGE_HOME) return path.resolve(env.DUNCIT_BRIDGE_HOME);
  if (platform === 'win32') return path.join(env.LOCALAPPDATA ?? path.join(home, 'AppData', 'Local'), 'DuncitGpuBridge');
  if (platform === 'darwin') return path.join(home, 'Library', 'Application Support', 'DuncitGpuBridge');
  return path.join(env.XDG_STATE_HOME ?? path.join(home, '.local', 'state'), 'duncit-gpu-bridge');
}

export function ensureDir(dir: string): void {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
}

const RENAMES = 5;

/**
 * Written beside the real file and moved over it, so a power cut leaves the old
 * contents or the new, never half of either. On Windows an antivirus can hold
 * the target for a moment; the move is tried again rather than lost.
 */
export function writeJson(file: string, value: unknown): void {
  ensureDir(path.dirname(file));
  const draft = `${file}.${randomBytes(4).toString('hex')}.tmp`;
  writeFileSync(draft, JSON.stringify(value), { mode: 0o600, flush: true });
  for (let attempt = 1; ; attempt += 1) {
    try {
      renameSync(draft, file);
      return;
    } catch (error) {
      if (attempt < RENAMES) continue;
      rmSync(draft, { force: true });
      throw error;
    }
  }
}

/** A file's contents, or null: missing, or not JSON (a disk that lost power mid-write). */
export function readJson(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as unknown;
  } catch {
    return null;
  }
}

export const removeFile = (file: string): void => rmSync(file, { force: true });
