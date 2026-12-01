import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { t } from './copy.js';
import { readJson, removeFile, writeJson } from './files.js';
import { isLoopback, record, text } from './util.js';

/** Who this bridge is to Duncit: the computer it was paired as, and the secret that proves it. */
export interface Identity {
  server: string;
  device_id: string;
  secret: string;
  /** The name ComfyUI knows this bridge's socket by; kept, so a restart hears its own renders again. */
  client_id: string;
  name: string;
}

const fileIn = (dir: string): string => path.join(dir, 'identity.json');

/** Duncit's API address: https, or loopback for a developer's own server. */
export function serverUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(t('gpuBridge.error.serverAddress', { value }));
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLoopback(url))) throw new Error(t('gpuBridge.error.serverHttps'));
  return url.origin;
}

export function loadIdentity(dir: string): Identity | null {
  const saved = record(readJson(fileIn(dir)));
  const identity: Identity = {
    server: text(saved.server),
    device_id: text(saved.device_id),
    secret: text(saved.secret),
    client_id: text(saved.client_id) || randomUUID(),
    name: text(saved.name),
  };
  return identity.server && identity.device_id && identity.secret ? identity : null;
}

/** Runs a program with its arguments as they are (no shell) and says whether it worked. */
export type Run = (file: string, args: readonly string[]) => Promise<boolean>;

const runQuietly: Run = (file, args) =>
  new Promise((resolve) => {
    execFile(file, args, { windowsHide: true }, (error) => resolve(!error));
  });

/**
 * On Windows a file's mode is not its access list, so this person is granted the
 * file by name and then what it inherited is dropped. Only in that order: a grant
 * that failed must not leave a file nobody can open. Best effort, because the
 * folder it is in is already only theirs.
 */
async function lockDown(file: string, run: Run): Promise<void> {
  const { username } = os.userInfo();
  const granted = await run('icacls', [file, '/grant:r', `${username}:F`]);
  if (granted) await run('icacls', [file, '/inheritance:r']);
}

export async function saveIdentity(dir: string, identity: Identity, platform: NodeJS.Platform = process.platform, run: Run = runQuietly): Promise<void> {
  const file = fileIn(dir);
  writeJson(file, identity);
  if (platform === 'win32') await lockDown(file, run);
}

export const forgetIdentity = (dir: string): void => removeFile(fileIn(dir));
