import { execFileSync } from 'node:child_process';
import { chmod, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { tempDir } from './helpers/meet.ts';

const SCRIPT = path.resolve(import.meta.dirname, '../docker-login.sh');

/** A stand-in program that writes down how it was called. */
async function stub(bin: string, name: string, body = ''): Promise<void> {
  const file = path.join(bin, name);
  await writeFile(file, `#!/bin/sh\necho "$@" >> "$CALLS/${name}"\n${body}\n`);
  await chmod(file, 0o755);
}

// The script runs in the Linux image; CI runs this on Linux.
describe.skipIf(process.platform === 'win32')('meeting-worker-login', () => {
  it('serves a password-protected VNC over the saved profile, with the sandbox on, and cleans up', async () => {
    const root = await tempDir();
    const [bin, calls, profile] = ['bin', 'calls', 'profile'].map((name) => path.join(root, name)) as [string, string, string];
    for (const dir of [bin, calls, profile]) await mkdir(dir);
    await writeFile(path.join(profile, 'SingletonLock'), 'stale');
    // -storepasswd writes the file it is given; the server call only records itself.
    await stub(bin, 'x11vnc', '[ "$1" = "-storepasswd" ] && echo hashed > "$2"; exit 0');
    await stub(bin, 'chromium');
    execFileSync('sh', [SCRIPT], {
      env: { PATH: `${bin}:${process.env.PATH}`, CALLS: calls, PROFILE_DIR: profile, CHROMIUM_PATH: 'chromium', DISPLAY: ':99', TMPDIR: root },
    });
    const vnc = await readFile(path.join(calls, 'x11vnc'), 'utf8');
    expect(vnc).toMatch(/^-storepasswd \S+$/m);
    expect(vnc).toMatch(/-rfbauth \S+/);
    expect(vnc).not.toContain('-nopw');
    const browser = await readFile(path.join(calls, 'chromium'), 'utf8');
    expect(browser).toContain(`--user-data-dir=${profile}`);
    expect(browser).toContain('--password-store=basic');
    expect(browser).toContain('https://accounts.google.com/');
    expect(browser).not.toContain('--no-sandbox');
    // Neither the stale lock nor the password file is left behind.
    expect(await readdir(profile)).toEqual([]);
    expect((await readdir(root)).sort()).toEqual(['bin', 'calls', 'profile']);
  });
});
