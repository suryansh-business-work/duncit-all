import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ffmpeg, frameName } from '../src/frames.js';

interface Call {
  command: string;
  args: string[];
  options: { cwd?: string; signal?: AbortSignal };
}

const asked = vi.hoisted(() => ({ calls: [] as Call[], fails: null as Error | null, real: false }));

vi.mock('node:child_process', async (load) => {
  const real = await load<typeof import('node:child_process')>();
  const { promisify } = await import('node:util');
  const fake = Object.assign(() => undefined, {
    [promisify.custom]: async (command: string, args: string[], options: Call['options']) => {
      asked.calls.push({ command, args, options });
      if (asked.real) return promisify(real.execFile)(command, args, options);
      if (asked.fails) throw asked.fails;
      return { stdout: '', stderr: '' };
    },
  });
  return { ...real, execFile: fake };
});

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), 'bridge-ffmpeg-'));
  asked.calls = [];
  asked.fails = null;
  asked.real = false;
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

const { signal } = new AbortController();

function installed(): boolean {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

describe('ffmpeg', () => {
  it('is there when it answers, and not when it does not', async () => {
    await expect(ffmpeg.available()).resolves.toBe(true);
    expect(asked.calls[0]).toMatchObject({ command: 'ffmpeg', args: ['-version'] });
    asked.fails = new Error('spawn ffmpeg ENOENT');
    await expect(ffmpeg.available()).resolves.toBe(false);
  });

  it('makes a clip every player plays of the frames in one folder, at their own speed', async () => {
    await ffmpeg.encode(dir, 24, path.join(dir, 'clip.mp4'), signal);
    const call = asked.calls[0];
    expect(call?.options).toMatchObject({ cwd: dir, signal });
    expect(call?.args.join(' ')).toContain('-framerate 24 -i %05d.png');
    expect(call?.args).toEqual(expect.arrayContaining(['libx264', 'yuv420p', '+faststart']));
    expect(call?.args.at(-1)).toBe(path.join(dir, 'clip.mp4'));
  });

  it('says why it could not', async () => {
    asked.fails = new Error('Invalid data found');
    await expect(ffmpeg.encode(dir, 24, path.join(dir, 'clip.mp4'), signal)).rejects.toThrow('Invalid data found');
  });

  it.runIf(installed())('really makes one, as long as its frames', async () => {
    asked.real = true;
    for (let index = 0; index < 8; index += 1) {
      const colour = `color=c=${index % 2 === 0 ? 'red' : 'blue'}:s=64x96`;
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', colour, '-frames:v', '1', path.join(dir, frameName(index))]);
    }
    writeFileSync(path.join(dir, 'not-a-frame.txt'), 'x');
    const clip = path.join(dir, 'clip.mp4');
    await ffmpeg.encode(dir, 8, clip, signal);
    const probe = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,pix_fmt,width,height,nb_frames', '-of', 'csv=p=0', clip]).toString().trim();
    expect(probe).toBe('h264,64,96,yuv420p,8');
  });
});
