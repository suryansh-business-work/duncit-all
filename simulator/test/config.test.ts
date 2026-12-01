import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { readConfig } from '../src/config.ts';

const SECRET = 's'.repeat(32);

describe('readConfig', () => {
  it('falls back to a browser worker on its own port, folders and tools', () => {
    expect(readConfig({ SIMULATOR_SECRET: SECRET })).toEqual({
      role: 'browser',
      port: 2060,
      secret: SECRET,
      workDir: path.resolve('/work'),
      maxSessions: 2,
      ffmpeg: 'ffmpeg',
      ffprobe: 'ffprobe',
      allowPrivateNetwork: false,
      chromiumChannel: '',
      chromiumSandbox: true,
      compositionDir: path.resolve('/app/composition'),
      renderBrowser: '',
    });
  });

  it('reads every value it is given', () => {
    const config = readConfig({
      SIMULATOR_SECRET: `  ${SECRET}  `,
      SIMULATOR_ROLE: 'render',
      PORT: '3000',
      SIMULATOR_WORK_DIR: '/data/work',
      SIMULATOR_MAX_SESSIONS: '5',
      FFMPEG_PATH: '/opt/ffmpeg',
      FFPROBE_PATH: '/opt/ffprobe',
      SIMULATOR_ALLOW_PRIVATE_NETWORK: 'true',
      SIMULATOR_CHROMIUM_CHANNEL: 'msedge',
      SIMULATOR_CHROMIUM_SANDBOX: 'false',
      SIMULATOR_COMPOSITION_DIR: '/data/composition',
      SIMULATOR_RENDER_BROWSER: '/opt/headless-shell',
    });
    expect(config).toEqual({
      role: 'render',
      port: 3000,
      secret: SECRET,
      workDir: path.resolve('/data/work'),
      maxSessions: 5,
      ffmpeg: '/opt/ffmpeg',
      ffprobe: '/opt/ffprobe',
      allowPrivateNetwork: true,
      chromiumChannel: 'msedge',
      chromiumSandbox: false,
      compositionDir: path.resolve('/data/composition'),
      renderBrowser: '/opt/headless-shell',
    });
  });

  it.each([undefined, '', ' '.repeat(40), 's'.repeat(31)])('refuses to start with a missing or short secret (%j)', (secret) => {
    expect(() => readConfig({ SIMULATOR_SECRET: secret })).toThrow('SIMULATOR_SECRET must be at least 32 characters');
  });

  it('never puts the secret it refused in the message', () => {
    expect(() => readConfig({ SIMULATOR_SECRET: 'too-short-secret' })).not.toThrow(/too-short-secret/);
  });

  it.each(['0', '-3', '2.5', 'many', ''])('ignores a session limit that is not a positive whole number (%j)', (raw) => {
    expect(readConfig({ SIMULATOR_SECRET: SECRET, SIMULATOR_MAX_SESSIONS: raw }).maxSessions).toBe(2);
  });

  it('opens the private network only on the exact word', () => {
    expect(readConfig({ SIMULATOR_SECRET: SECRET, SIMULATOR_ALLOW_PRIVATE_NETWORK: '1' }).allowPrivateNetwork).toBe(false);
    expect(readConfig({ SIMULATOR_SECRET: SECRET, SIMULATOR_ALLOW_PRIVATE_NETWORK: 'TRUE' }).allowPrivateNetwork).toBe(false);
  });

  it('treats an unknown role as a browser worker', () => {
    expect(readConfig({ SIMULATOR_SECRET: SECRET, SIMULATOR_ROLE: 'admin' }).role).toBe('browser');
  });
});
