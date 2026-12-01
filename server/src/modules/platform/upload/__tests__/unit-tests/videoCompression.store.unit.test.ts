/**
 * The compression pass reads its source from the store that holds it — a VPS
 * media file straight from this server's disk, an ImageKit one over HTTP — and
 * hands the result to the store router, so a result still past ImageKit's
 * ceiling lands on the VPS instead of failing. FFmpeg itself is faked: it copies
 * its input to its output.
 */
jest.mock('ffmpeg-static', () => '/mock/ffmpeg');
jest.mock('fluent-ffmpeg', () => {
  const nodeFs = jest.requireActual<typeof import('node:fs')>('node:fs');
  const command = (inPath: string) => {
    const handlers: Record<string, (arg?: unknown) => void> = {};
    const chain = {
      seekInput: () => chain,
      duration: () => chain,
      videoCodec: () => chain,
      outputOptions: () => chain,
      audioCodec: () => chain,
      audioBitrate: () => chain,
      videoFilters: () => chain,
      on: (event: string, handler: (arg?: unknown) => void) => {
        handlers[event] = handler;
        return chain;
      },
      save: (outPath: string) => {
        handlers.progress?.({ percent: 42 });
        nodeFs.copyFileSync(inPath, outPath);
        handlers.end?.();
        return chain;
      },
    };
    return chain;
  };
  // Plain functions, so restoring spies between tests never strips them.
  return Object.assign((inPath: string) => command(inPath), { setFfmpegPath: () => undefined });
});
jest.mock('../../mediaProcessing', () => ({ getUploadSettingsSafe: jest.fn() }));
jest.mock('../../upload.service', () => ({ uploadFileToImagekit: jest.fn() }));

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { forgetOwnMediaOrigins, rememberOwnMediaOrigin } from '@utils/url';
import { getUploadSettingsSafe } from '../../mediaProcessing';
import { uploadFileToImagekit } from '../../upload.service';
import { getVideoCompressionJob, startVideoCompression, type VideoCompressionJob } from '../../videoCompression';

const settings = getUploadSettingsSafe as jest.Mock;
const upload = uploadFileToImagekit as jest.Mock;
const vpsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-store-'));
const previousDir = process.env.VPS_MEDIA_DIR;
const META = { userId: 'u1', surface: 'MOBILE', origin: 'MOBILE app', source: 'UPLOAD' as const };

const finished = async (job: VideoCompressionJob): Promise<VideoCompressionJob> => {
  for (let i = 0; i < 100; i += 1) {
    const now = getVideoCompressionJob(job.job_id);
    if (now.status !== 'PROCESSING') return now;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('the job never finished');
};

/** The job says DONE before it clears up after itself, so its temp file may outlive that by a moment. */
const cleared = async (file: string): Promise<boolean> => {
  for (let i = 0; i < 100 && fs.existsSync(file); i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return !fs.existsSync(file);
};

beforeAll(() => {
  process.env.VPS_MEDIA_DIR = vpsDir;
});
beforeEach(() => {
  rememberOwnMediaOrigin('https://api.test');
  settings.mockResolvedValue({ video_compression_enabled: true, video_crf: 28, video_max_height: 1080 });
  upload.mockResolvedValue({ url: 'https://api.test/media/compressed.mp4', fileId: 'vps:compressed.mp4' });
});
afterEach(() => {
  forgetOwnMediaOrigins();
  jest.restoreAllMocks();
});
afterAll(() => {
  if (previousDir === undefined) delete process.env.VPS_MEDIA_DIR;
  else process.env.VPS_MEDIA_DIR = previousDir;
  fs.rmSync(vpsDir, { recursive: true, force: true });
});

describe('videoCompression across stores', () => {
  it('compresses a VPS media video read from disk and stores the result through the router', async () => {
    fs.writeFileSync(path.join(vpsDir, 'big.mp4'), 'source-bytes');
    const fetchSpy = jest.spyOn(global, 'fetch');
    const job = await finished(await startVideoCompression({ remoteUrl: 'https://api.test/media/big.mp4', folder: '/production/pods/p1/reels', meta: META }));

    expect(job).toMatchObject({ status: 'DONE', pct: 100, url: 'https://api.test/media/compressed.mp4' });
    expect(fetchSpy).not.toHaveBeenCalled();
    const sent = upload.mock.calls[0][0];
    expect(sent).toMatchObject({ fileName: `compressed-${job.job_id}.mp4`, folder: '/production/pods/p1/reels', meta: META });
    // The output was streamed from its temp file, which is gone afterwards.
    expect(await cleared(sent.filePath)).toBe(true);
  });

  it('still downloads an ImageKit video as its original', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue(new Response('ik-bytes', { status: 200 }));
    const job = await finished(await startVideoCompression({ remoteUrl: 'https://ik.imagekit.io/acme/v.mp4' }));
    expect(job.status).toBe('DONE');
    expect(String(fetchSpy.mock.calls[0][0])).toBe('https://ik.imagekit.io/acme/v.mp4?tr=orig-true');
  });

  it('fails the job with the reason when the source cannot be read', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response('no', { status: 403 }));
    const job = await finished(await startVideoCompression({ remoteUrl: 'https://ik.imagekit.io/acme/gone.mp4' }));
    expect(job).toMatchObject({ status: 'FAILED', error: 'Could not download video (403)', url: null });

    const missing = await finished(await startVideoCompression({ remoteUrl: 'https://api.test/media/not-there.mp4' }));
    expect(missing.status).toBe('FAILED');
    expect(upload).not.toHaveBeenCalled();
  });

  it('refuses a /media/ link on a host that is not this server', async () => {
    await expect(startVideoCompression({ remoteUrl: 'https://evil.test/media/big.mp4' })).rejects.toThrow(
      'Only ImageKit-hosted videos can be compressed'
    );
  });
});
