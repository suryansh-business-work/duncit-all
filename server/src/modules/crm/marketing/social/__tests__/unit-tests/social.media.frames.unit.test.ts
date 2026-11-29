/**
 * Stills from a published video with FFmpeg: evenly spread moments, the
 * length read from FFmpeg's own header line, an argument list that may only
 * open local files, timeouts, a cap on running jobs, and a temporary folder
 * that is removed whatever happens. FFmpeg itself (spawn) and the download
 * are faked; the folders are real.
 */
jest.mock('node:child_process', () => ({ spawn: jest.fn() }));
jest.mock('@utils/ffmpeg', () => ({ FFMPEG_BINARY: '/usr/bin/ffmpeg' }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn(), info: jest.fn() } } }));
jest.mock('../../social.media.download', () => ({ downloadMediaToFile: jest.fn() }));

import { EventEmitter } from 'node:events';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { logs } from '@observability/log';
import { downloadMediaToFile } from '../../social.media.download';
import {
  extractFrame,
  ffmpegAvailable,
  frameTimestamps,
  parseDuration,
  probeDuration,
  runFfmpeg,
  VideoFrameError,
  videoFrames,
  withDownloadedVideo,
} from '../../social.media.frames';

const mockSpawn = spawn as jest.Mock;
const download = downloadMediaToFile as jest.Mock;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
const HEADER = 'Input #0, mov,mp4,m4a,3gp,3g2,mj2, from video.mp4:\n  Duration: 00:00:30.04, start: 0.000000, bitrate: 2400 kb/s\n';

interface FakeRun {
  stdout?: Buffer;
  stderr?: string;
  code?: number | null;
  /** Never closes (for the timeout). */
  hang?: boolean;
  error?: Error;
}

/** One fake FFmpeg process per call, answering on the next tick. */
function ffmpegAnswers(...runs: FakeRun[]) {
  const queue = [...runs];
  mockSpawn.mockImplementation(() => {
    const run = queue.shift() ?? {};
    const child = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), kill: jest.fn() });
    setImmediate(() => {
      if (run.error) {
        child.emit('error', run.error);
      } else if (!run.hang) {
        if (run.stdout) child.stdout.emit('data', run.stdout);
        if (run.stderr) child.stderr.emit('data', Buffer.from(run.stderr));
        child.emit('close', run.code ?? 0);
      }
    });
    return child;
  });
}

const argsOf = (call: number) => mockSpawn.mock.calls[call][1] as string[];

beforeEach(() => {
  mockSpawn.mockReset();
  download.mockReset().mockResolvedValue({ bytes: 1024, contentType: 'video/mp4' });
  for (const fn of [logs.server.warn, logs.server.error]) (fn as jest.Mock).mockClear();
});

describe('frameTimestamps', () => {
  it('puts each still in the middle of its equal slice, never at 0 s or the very end', () => {
    expect(frameTimestamps(30, 5)).toEqual([3, 9, 15, 21, 27]);
    expect(frameTimestamps(10, 1)).toEqual([5]);
  });

  it('rounds to the millisecond', () => {
    expect(frameTimestamps(10, 3)).toEqual([1.667, 5, 8.333]);
  });
});

describe('parseDuration', () => {
  it('reads hours, minutes and fractional seconds', () => {
    expect(parseDuration(HEADER)).toBe(30.04);
    expect(parseDuration('Duration: 01:02:03.5,')).toBe(3723.5);
  });

  it.each(['', 'Duration: N/A, bitrate: N/A', 'Duration: 00:00:00.00,'])('says nothing for %p', (text) => expect(parseDuration(text)).toBeNull());
});

describe('runFfmpeg', () => {
  it('runs the binary with the argument list (no shell) and collects what it printed', async () => {
    ffmpegAnswers({ stdout: PNG, stderr: 'warn', code: 0 });
    await expect(runFfmpeg(['-version'], 1000)).resolves.toEqual({ code: 0, stdout: PNG, stderr: 'warn' });
    expect(mockSpawn).toHaveBeenCalledWith('/usr/bin/ffmpeg', ['-version'], expect.objectContaining({ stdio: ['ignore', 'pipe', 'pipe'] }));
    expect(mockSpawn.mock.calls[0][2]).not.toHaveProperty('shell');
  });

  it('kills a run that takes too long', async () => {
    ffmpegAnswers({ hang: true });
    await expect(runFfmpeg(['-i', 'x'], 20)).rejects.toEqual(new VideoFrameError('VIDEO_FRAMES_FAILED', 'FFmpeg took too long reading the video.'));
    expect(mockSpawn.mock.results[0].value.kill).toHaveBeenCalledWith('SIGKILL');
  });

  it('says plainly when FFmpeg cannot be started, logging the cause', async () => {
    ffmpegAnswers({ error: Object.assign(new Error('spawn ENOENT'), { code: 'ENOENT' }) });
    await expect(runFfmpeg(['-version'], 1000)).rejects.toMatchObject({ code: 'VIDEO_FRAMES_FAILED', message: 'FFmpeg could not be started on the server.' });
    expect(logs.server.error).toHaveBeenCalledWith('social-media', 'ffmpegSpawn', expect.objectContaining({ binary: 'ffmpeg' }));
  });
});

describe('probeDuration / extractFrame / videoFrames', () => {
  it('probes the length with local files only allowed (FFmpeg exits 1 here, as expected)', async () => {
    ffmpegAnswers({ stderr: HEADER, code: 1 });
    await expect(probeDuration('/tmp/v.mp4')).resolves.toBe(30.04);
    expect(argsOf(0)).toEqual(['-hide_banner', '-nostdin', '-protocol_whitelist', 'file', '-i', '/tmp/v.mp4']);
  });

  it('extracts one PNG still at the moment asked, seeking before the input', async () => {
    ffmpegAnswers({ stdout: PNG });
    await expect(extractFrame('/tmp/v.mp4', 9)).resolves.toEqual(PNG);
    const args = argsOf(0);
    expect(args.slice(args.indexOf('-ss'), args.indexOf('-ss') + 2)).toEqual(['-ss', '9.000']);
    expect(args.indexOf('-ss')).toBeLessThan(args.indexOf('-i'));
    expect(args.slice(args.indexOf('-protocol_whitelist'), args.indexOf('-protocol_whitelist') + 2)).toEqual(['-protocol_whitelist', 'file']);
    expect(args.slice(-8)).toEqual(['-frames:v', '1', '-an', '-f', 'image2pipe', '-vcodec', 'png', 'pipe:1']);
  });

  it('refuses a still FFmpeg could not read, logging what it said', async () => {
    ffmpegAnswers({ code: 1, stderr: 'Invalid data found when processing input' });
    await expect(extractFrame('/tmp/v.mp4', 2.5)).rejects.toMatchObject({ code: 'VIDEO_FRAMES_FAILED', message: 'FFmpeg could not read a frame at 2.50 s.' });
    expect(logs.server.warn).toHaveBeenCalledWith('social-media', 'extractFrame', expect.objectContaining({ code: 1, seconds: 2.5 }));
  });

  it('extracts the stills in order at the evenly spread moments', async () => {
    ffmpegAnswers({ stderr: HEADER, code: 1 }, { stdout: PNG }, { stdout: PNG }, { stdout: PNG });
    const result = await videoFrames('/tmp/v.mp4', 3);
    expect(result.duration).toBe(30.04);
    expect(result.frames.map((frame) => [frame.index, frame.seconds])).toEqual([
      [0, 5.007],
      [1, 15.02],
      [2, 25.033],
    ]);
    expect([argsOf(1), argsOf(2), argsOf(3)].map((args) => args[args.indexOf('-ss') + 1])).toEqual(['5.007', '15.020', '25.033']);
  });

  it("uses the network's own length when the file's header says none, and refuses when neither does", async () => {
    ffmpegAnswers({ stderr: 'no duration here', code: 1 }, { stdout: PNG });
    expect((await videoFrames('/tmp/v.mp4', 1, 12)).frames[0].seconds).toBe(6);
    ffmpegAnswers({ stderr: 'no duration here', code: 1 });
    await expect(videoFrames('/tmp/v.mp4', 1, null)).rejects.toMatchObject({ code: 'VIDEO_UNREADABLE' });
  });
});

describe('withDownloadedVideo', () => {
  it('downloads into a folder of its own, hands over the file, then removes the folder', async () => {
    let seen = '';
    const answer = await withDownloadedVideo('https://video.xx.fbcdn.net/v.mp4', async (file) => {
      seen = file;
      expect(fs.existsSync(path.dirname(file))).toBe(true);
      return 'done';
    });
    expect(answer).toBe('done');
    expect(download).toHaveBeenCalledWith('https://video.xx.fbcdn.net/v.mp4', 'VIDEO', seen);
    expect(seen).toMatch(/duncit-social-frames-[^/\\]+[/\\]video\.mp4$/);
    expect(fs.existsSync(path.dirname(seen))).toBe(false);
  });

  it('removes the folder when the download or the work fails, and passes the failure on', async () => {
    let folder = '';
    download.mockImplementationOnce(async (_url: string, _type: string, file: string) => {
      folder = path.dirname(file);
      throw new Error('expired');
    });
    await expect(withDownloadedVideo('https://video.xx.fbcdn.net/v.mp4', async () => 'never')).rejects.toThrow('expired');
    expect(fs.existsSync(folder)).toBe(false);
  });

  it('runs two jobs at once, lets four wait, and turns the next away', async () => {
    const releases: Array<() => void> = [];
    const work = () => new Promise<string>((resolve) => releases.push(() => resolve('ok')));
    const until = async (check: () => boolean) => {
      for (let tries = 0; tries < 400 && !check(); tries += 1) await new Promise((resolve) => setTimeout(resolve, 5));
    };
    const jobs = Array.from({ length: 6 }, () => withDownloadedVideo('https://video.xx.fbcdn.net/v.mp4', work));
    await until(() => releases.length === 2);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(releases).toHaveLength(2);
    await expect(withDownloadedVideo('https://video.xx.fbcdn.net/v.mp4', work)).rejects.toMatchObject({ code: 'VIDEO_FRAMES_BUSY' });
    for (let finished = 0; finished < jobs.length; finished += 1) {
      await until(() => releases.length > 0);
      releases.shift()?.();
    }
    await expect(Promise.all(jobs)).resolves.toEqual(Array(6).fill('ok'));
  });
});

describe('ffmpegAvailable', () => {
  it('is true when ffmpeg -version exits 0, false when it fails or cannot start', async () => {
    ffmpegAnswers({ code: 0, stdout: Buffer.from('ffmpeg version 7') });
    await expect(ffmpegAvailable()).resolves.toBe(true);
    ffmpegAnswers({ code: 1 });
    await expect(ffmpegAvailable()).resolves.toBe(false);
    ffmpegAnswers({ error: new Error('spawn ENOENT') });
    await expect(ffmpegAvailable()).resolves.toBe(false);
  });
});
