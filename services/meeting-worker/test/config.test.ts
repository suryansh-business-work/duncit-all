import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { readConfig } from '../src/config.ts';

const SECRET = 'x'.repeat(32);

describe('readConfig', () => {
  it('uses the documented defaults when only the secret is set', () => {
    expect(readConfig({ MEETING_WORKER_SECRET: SECRET })).toEqual({
      port: 2070,
      secret: SECRET,
      workDir: path.resolve('/work'),
      maxSessions: 1,
      minFreeMb: 2048,
      sessionTtlHours: 6,
      chromium: '/usr/bin/chromium',
      chromiumSandbox: true,
      ffmpeg: 'ffmpeg',
      pactl: 'pactl',
      profileDir: path.resolve('/profile'),
    });
  });

  it('reads every setting from the environment', () => {
    const config = readConfig({
      MEETING_WORKER_SECRET: ` ${SECRET}y `,
      PORT: '3000',
      WORK_DIR: '/data/work',
      MAX_SESSIONS: '3',
      MIN_FREE_MB: '512',
      SESSION_TTL_HOURS: '1.5',
      CHROMIUM_PATH: '/opt/chromium',
      CHROMIUM_SANDBOX: 'false',
      FFMPEG_PATH: '/opt/ffmpeg',
      PACTL_PATH: '/opt/pactl',
      PROFILE_DIR: '/data/profile',
    });
    expect(config).toEqual({
      port: 3000,
      secret: `${SECRET}y`,
      workDir: path.resolve('/data/work'),
      // One saved profile, one browser: asking for more changes nothing.
      maxSessions: 1,
      minFreeMb: 512,
      sessionTtlHours: 1.5,
      chromium: '/opt/chromium',
      chromiumSandbox: false,
      ffmpeg: '/opt/ffmpeg',
      pactl: '/opt/pactl',
      profileDir: path.resolve('/data/profile'),
    });
  });

  it('treats blank values as unset', () => {
    expect(readConfig({ MEETING_WORKER_SECRET: SECRET, PORT: '', MAX_SESSIONS: '  ' })).toMatchObject({ port: 2070, maxSessions: 1 });
  });

  it.each([
    ['no secret', {}],
    ['a short secret', { MEETING_WORKER_SECRET: 'short-secret' }],
    ['a secret of spaces around too little', { MEETING_WORKER_SECRET: `   ${'y'.repeat(31)}   ` }],
  ])('refuses to start with %s', (_what, env) => {
    expect(() => readConfig(env)).toThrow(/MEETING_WORKER_SECRET: must be at least 32 characters/);
  });

  it.each([
    ['PORT', 'abc'],
    ['PORT', '70000'],
    ['MAX_SESSIONS', '0'],
    ['MIN_FREE_MB', '-1'],
    ['SESSION_TTL_HOURS', '0'],
    ['CHROMIUM_SANDBOX', 'yes'],
  ])('refuses %s=%s, naming the setting but never a value', (key, value) => {
    const run = (): unknown => readConfig({ MEETING_WORKER_SECRET: SECRET, [key]: value });
    expect(run).toThrow(new RegExp(`^Invalid configuration: ${key}:`));
    expect(run).not.toThrow(new RegExp(SECRET));
  });
});
