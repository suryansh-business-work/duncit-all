import { readdir, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { clearProfileLocks } from '../src/meet/profile.ts';
import { tempDir } from './helpers/meet.ts';
import { operations } from './helpers/quiet.ts';

describe('clearProfileLocks', () => {
  it('removes the lock a previous container left, and nothing else', async () => {
    const dir = await tempDir();
    for (const name of ['SingletonLock', 'SingletonCookie', 'SingletonSocket', 'Local State']) await writeFile(path.join(dir, name), 'x');
    await clearProfileLocks(dir);
    expect(await readdir(dir)).toEqual(['Local State']);
    expect(operations()).toContain('profile.locks_cleared');
  });

  // Chromium writes SingletonLock as a link to "<host>-<pid>", which points nowhere in a new container.
  it.skipIf(process.platform === 'win32')('removes a lock that is a dangling link', async () => {
    const dir = await tempDir();
    await symlink('old-container-12', path.join(dir, 'SingletonLock'));
    await clearProfileLocks(dir);
    expect(await readdir(dir)).toEqual([]);
  });

  it('says nothing about a clean profile, or one that does not exist yet', async () => {
    await clearProfileLocks(await tempDir());
    await clearProfileLocks(path.join(await tempDir(), 'missing'));
    expect(operations()).toEqual([]);
  });
});
