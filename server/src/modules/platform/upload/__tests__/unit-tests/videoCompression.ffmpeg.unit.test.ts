/**
 * The FFmpeg run behind a compression job: the percentage comes from FFmpeg's
 * own -progress lines against the input's length (or the trim's), a non-zero
 * exit fails the job with FFmpeg's last log line, and a binary that cannot
 * start fails it too — never a job stuck in PROCESSING.
 */
jest.mock('ffmpeg-static', () => '/mock/ffmpeg');
jest.mock('node:child_process', () => ({ spawn: jest.fn() }));
jest.mock('../../mediaProcessing', () => ({ getUploadSettingsSafe: jest.fn() }));
jest.mock('../../upload.service', () => ({ uploadFileToImagekit: jest.fn() }));

import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { forgetOwnMediaOrigins, rememberOwnMediaOrigin } from '@utils/url';
import { getUploadSettingsSafe } from '../../mediaProcessing';
import { uploadFileToImagekit } from '../../upload.service';
import { getVideoCompressionJob, startVideoCompression, type VideoCompressionJob } from '../../videoCompression';

type FakeChild = EventEmitter & { stdout: PassThrough; stderr: PassThrough; args: string[] };

const spawnMock = spawn as unknown as jest.Mock;
const vpsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-ffmpeg-'));
const previousDir = process.env.VPS_MEDIA_DIR;
let child: FakeChild | null = null;

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));
async function started(): Promise<FakeChild> {
  for (let i = 0; i < 200 && !child; i += 1) await tick();
  if (!child) throw new Error('FFmpeg was never spawned');
  return child;
}
async function settled(job: VideoCompressionJob): Promise<VideoCompressionJob> {
  for (let i = 0; i < 200; i += 1) {
    const now = getVideoCompressionJob(job.job_id);
    if (now.status !== 'PROCESSING') return now;
    await tick();
  }
  throw new Error('the job never finished');
}
const write = async (stream: PassThrough, text: string) => {
  stream.write(text);
  await tick();
};

beforeAll(() => {
  process.env.VPS_MEDIA_DIR = vpsDir;
  fs.writeFileSync(path.join(vpsDir, 'clip.mp4'), 'source');
});
beforeEach(() => {
  jest.clearAllMocks();
  child = null;
  rememberOwnMediaOrigin('https://api.test');
  (getUploadSettingsSafe as jest.Mock).mockResolvedValue({ video_compression_enabled: true, video_crf: 28, video_max_height: 1080 });
  (uploadFileToImagekit as jest.Mock).mockResolvedValue({ url: 'https://api.test/media/out.mp4', fileId: 'vps:out.mp4' });
  spawnMock.mockImplementation((_binary: string, args: string[]) => {
    child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), args });
    return child;
  });
});
afterEach(() => forgetOwnMediaOrigins());
afterAll(() => {
  if (previousDir === undefined) delete process.env.VPS_MEDIA_DIR;
  else process.env.VPS_MEDIA_DIR = previousDir;
  fs.rmSync(vpsDir, { recursive: true, force: true });
});

describe('videoCompression — the FFmpeg run', () => {
  it('spawns the configured binary and reports progress against the input length', async () => {
    const job = await startVideoCompression({ remoteUrl: 'https://api.test/media/clip.mp4' });
    const run = await started();
    expect(spawnMock.mock.calls[0][0]).toBe('/mock/ffmpeg');

    await write(run.stderr, 'Input #0, mov,mp4\n  Duration: 00:00:10.00, start: 0.000000\n');
    // A progress block split across two chunks is still read whole.
    await write(run.stdout, 'frame=10\nout_time_us=25');
    await write(run.stdout, '00000\nprogress=continue\n');
    expect(getVideoCompressionJob(job.job_id).pct).toBe(25);
    await write(run.stdout, 'out_time_ms=9990000\n');
    // Never 100 before the upload is done.
    expect(getVideoCompressionJob(job.job_id).pct).toBe(99);

    fs.writeFileSync(run.args.at(-1) as string, 'encoded');
    run.emit('close', 0);
    expect(await settled(job)).toMatchObject({ status: 'DONE', pct: 100, url: 'https://api.test/media/out.mp4' });
  });

  it('measures a trim against the trim length, not the whole video', async () => {
    const job = await startVideoCompression({ remoteUrl: 'https://api.test/media/clip.mp4', trimStartSeconds: 30, trimDurationSeconds: 15 });
    const run = await started();
    await write(run.stderr, 'Duration: 00:10:00.00,\n');
    await write(run.stdout, 'out_time_us=3000000\n');
    expect(getVideoCompressionJob(job.job_id).pct).toBe(20);
    run.emit('close', 1);
    await settled(job);
  });

  it('keeps 0% while FFmpeg has not said how long the input is', async () => {
    const job = await startVideoCompression({ remoteUrl: 'https://api.test/media/clip.mp4' });
    const run = await started();
    await write(run.stdout, 'out_time_us=4000000\n');
    expect(getVideoCompressionJob(job.job_id).pct).toBe(0);
    run.emit('close', 1);
    await settled(job);
  });

  it('fails the job with FFmpeg’s last log line on a non-zero exit, and uploads nothing', async () => {
    const job = await startVideoCompression({ remoteUrl: 'https://api.test/media/clip.mp4' });
    const run = await started();
    await write(run.stderr, 'Duration: 00:00:10.00,\n[mov,mp4] moov atom not found\nclip.mp4: Invalid data found when processing input\n');
    run.emit('close', 183);
    expect(await settled(job)).toMatchObject({
      status: 'FAILED',
      url: null,
      error: 'ffmpeg exited with code 183: clip.mp4: Invalid data found when processing input',
    });
    expect(uploadFileToImagekit).not.toHaveBeenCalled();
  });

  it('fails the job when the binary cannot be started', async () => {
    const job = await startVideoCompression({ remoteUrl: 'https://api.test/media/clip.mp4' });
    const run = await started();
    run.emit('error', new Error('spawn /mock/ffmpeg ENOENT'));
    expect(await settled(job)).toMatchObject({ status: 'FAILED', error: 'spawn /mock/ffmpeg ENOENT' });
  });

  it('keeps only the tail of a long FFmpeg log for the message', async () => {
    const job = await startVideoCompression({ remoteUrl: 'https://api.test/media/clip.mp4' });
    const run = await started();
    await write(run.stderr, `${'x'.repeat(10_000)}\nlast words\n`);
    run.emit('close', 1);
    expect((await settled(job)).error).toBe('ffmpeg exited with code 1: last words');
  });
});
