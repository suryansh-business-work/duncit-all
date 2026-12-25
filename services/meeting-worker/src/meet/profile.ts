import { readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { log } from '../log.ts';

/**
 * Chromium marks a profile as in use with Singleton* files naming the machine
 * and process. A replaced container leaves them behind, and the new one would
 * refuse to start on its own saved profile. Only call this while no browser is
 * running: at startup.
 */
export async function clearProfileLocks(dir: string): Promise<void> {
  const names = (await readdir(dir).catch(() => [] as string[])).filter((name) => name.startsWith('Singleton'));
  if (names.length === 0) return;
  await Promise.all(names.map((name) => rm(path.join(dir, name), { force: true })));
  log.info('profile.locks_cleared', { count: names.length });
}
