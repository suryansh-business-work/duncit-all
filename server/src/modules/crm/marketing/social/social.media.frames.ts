import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { logs } from '@observability/log';
import { FFMPEG_BINARY } from '@utils/ffmpeg';
import { inSequence } from '@utils/in-sequence';
import { downloadMediaToFile } from './social.media.download';

/**
 * Stills from a published video, spread evenly across it, with FFmpeg.
 *
 * The video is downloaded (Meta CDN only, capped) into its own temporary
 * folder, which is removed when the job ends whatever happened; folders a
 * crash left behind are swept after an hour. FFmpeg is spawned with an
 * argument list (no shell), may only open local files (`-protocol_whitelist
 * file`, so a crafted playlist cannot make it fetch anything), and each run is
 * timed out. Two jobs run at once on the server and a few wait; more are
 * turned away rather than queued without end.
 */

export const MAX_FRAMES = 10;
const MAX_RUNNING = 2;
const MAX_WAITING = 4;
const PROBE_TIMEOUT_MS = 15_000;
const FRAME_TIMEOUT_MS = 20_000;
/** A 4K frame as PNG is about 25 MB. */
const MAX_FRAME_BYTES = 40 * 1024 * 1024;
const STDERR_LIMIT = 64 * 1024;
const TEMP_PREFIX = 'duncit-social-frames-';
const STALE_MS = 60 * 60_000;
const SWEEP_EVERY_MS = 10 * 60_000;

export type VideoFrameCode = 'VIDEO_FRAMES_BUSY' | 'VIDEO_UNREADABLE' | 'VIDEO_FRAMES_FAILED';

export class VideoFrameError extends Error {
  constructor(
    readonly code: VideoFrameCode,
    message: string
  ) {
    super(message);
    this.name = 'VideoFrameError';
  }
}

/** `count` moments, each in the middle of its equal slice of the video (never the black first frame), to the millisecond. */
export function frameTimestamps(durationSeconds: number, count: number): number[] {
  return Array.from({ length: count }, (_, index) => Math.round((((index + 0.5) * durationSeconds) / count) * 1000) / 1000);
}

const DURATION = /Duration:\s*(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/;

/** The length FFmpeg prints for its input (`Duration: 00:00:30.04`), in seconds; null when it printed none. */
export function parseDuration(stderr: string): number | null {
  const match = DURATION.exec(stderr);
  if (!match) return null;
  const seconds = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
  return seconds > 0 ? seconds : null;
}

interface FfmpegRun {
  code: number | null;
  stdout: Buffer;
  stderr: string;
}

export function runFfmpeg(args: readonly string[], timeoutMs: number): Promise<FfmpegRun> {
  return new Promise((resolve, reject) => {
    const child = spawn(FFMPEG_BINARY, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    const chunks: Buffer[] = [];
    let size = 0;
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new VideoFrameError('VIDEO_FRAMES_FAILED', 'FFmpeg took too long reading the video.'));
    }, timeoutMs);
    child.stdout.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_FRAME_BYTES) child.kill('SIGKILL');
      else chunks.push(chunk);
    });
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < STDERR_LIMIT) stderr += chunk.toString('utf8');
    });
    child.on('error', (error) => {
      clearTimeout(timer);
      logs.server.error('social-media', 'ffmpegSpawn', { error, binary: path.basename(FFMPEG_BINARY) });
      reject(new VideoFrameError('VIDEO_FRAMES_FAILED', 'FFmpeg could not be started on the server.'));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout: Buffer.concat(chunks), stderr });
    });
  });
}

const INPUT = (file: string) => ['-protocol_whitelist', 'file', '-i', file];

/** The video's length from its own header. FFmpeg exits 1 here (no output named), which is expected. */
export async function probeDuration(file: string): Promise<number | null> {
  const run = await runFfmpeg(['-hide_banner', '-nostdin', ...INPUT(file)], PROBE_TIMEOUT_MS);
  return parseDuration(run.stderr);
}

/** One still at `seconds`, as PNG (lossless; the caller encodes it for sending). */
export async function extractFrame(file: string, seconds: number): Promise<Buffer> {
  const run = await runFfmpeg(
    ['-hide_banner', '-nostdin', '-loglevel', 'error', '-ss', seconds.toFixed(3), ...INPUT(file), '-frames:v', '1', '-an', '-f', 'image2pipe', '-vcodec', 'png', 'pipe:1'],
    FRAME_TIMEOUT_MS
  );
  if (run.code !== 0 || run.stdout.length === 0) {
    logs.server.warn('social-media', 'extractFrame', { code: run.code, seconds, stderr: run.stderr.slice(0, 500) });
    throw new VideoFrameError('VIDEO_FRAMES_FAILED', `FFmpeg could not read a frame at ${seconds.toFixed(2)} s.`);
  }
  return run.stdout;
}

export interface VideoFrame {
  index: number;
  seconds: number;
  png: Buffer;
}

/** `count` evenly spread stills. `knownDuration` (Facebook reports it) is used when the file's header says nothing. */
export async function videoFrames(file: string, count: number, knownDuration: number | null = null): Promise<{ duration: number; frames: VideoFrame[] }> {
  const duration = (await probeDuration(file)) ?? knownDuration;
  if (!duration || duration <= 0) throw new VideoFrameError('VIDEO_UNREADABLE', 'The length of the video could not be read.');
  const frames = await inSequence(frameTimestamps(duration, count), async (seconds, index) => ({ index, seconds, png: await extractFrame(file, seconds) }));
  return { duration, frames };
}

let running = 0;
const waiting: Array<() => void> = [];

async function acquire(): Promise<void> {
  if (running < MAX_RUNNING) {
    running += 1;
    return;
  }
  if (waiting.length >= MAX_WAITING) {
    throw new VideoFrameError('VIDEO_FRAMES_BUSY', 'The server is reading other videos right now. Try again in a minute.');
  }
  // The slot is handed over by release(), so nobody can slip in between.
  await new Promise<void>((resolve) => waiting.push(resolve));
}

function release(): void {
  const next = waiting.shift();
  if (next) next();
  else running -= 1;
}

let lastSweep = 0;

/** Folders an interrupted job left in the temp directory, older than an hour. */
async function sweepStale(now = Date.now()): Promise<void> {
  if (now - lastSweep < SWEEP_EVERY_MS) return;
  lastSweep = now;
  const root = os.tmpdir();
  const names = await fs.promises.readdir(root).catch(() => []);
  for (const name of names.filter((entry) => entry.startsWith(TEMP_PREFIX))) {
    const dir = path.join(root, name);
    const stat = await fs.promises.stat(dir).catch(() => null);
    if (stat && now - stat.mtimeMs > STALE_MS) {
      await fs.promises.rm(dir, { recursive: true, force: true }).catch((error: unknown) => {
        logs.server.warn('social-media', 'sweepFrames', { error, dir, msg: 'could not remove a stale frames folder' });
      });
    }
  }
}

/** Download the video into a folder of its own, run `work` on the file, then remove the folder. */
export async function withDownloadedVideo<T>(url: string, work: (file: string) => Promise<T>): Promise<T> {
  await acquire();
  let dir: string | null = null;
  try {
    await sweepStale();
    dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), TEMP_PREFIX));
    const file = path.join(dir, 'video.mp4');
    await downloadMediaToFile(url, 'VIDEO', file);
    return await work(file);
  } finally {
    if (dir) {
      const folder = dir;
      await fs.promises.rm(folder, { recursive: true, force: true }).catch((error: unknown) => {
        logs.server.warn('social-media', 'cleanupFrames', { error, dir: folder, msg: 'could not remove the frames folder; the sweep will' });
      });
    }
    release();
  }
}

/** Whether FFmpeg answers on this server (the MCP self-test asks). */
export async function ffmpegAvailable(): Promise<boolean> {
  try {
    const run = await runFfmpeg(['-hide_banner', '-version'], PROBE_TIMEOUT_MS);
    return run.code === 0;
  } catch {
    return false;
  }
}
