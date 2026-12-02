jest.mock('ffmpeg-static', () => '/mock/ffmpeg');

import { compressionArgs, getVideoCompressionJob, startVideoCompression } from '../../videoCompression';

describe('compressionArgs', () => {
  const setting = { video_crf: 28, video_max_height: 1080 };

  it('re-encodes to H.264/AAC, capped in height, with progress on stdout', () => {
    expect(compressionArgs('/tmp/in.mp4', '/tmp/out.mp4', setting, null)).toEqual([
      '-hide_banner', '-nostdin', '-y',
      '-i', '/tmp/in.mp4',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28',
      '-movflags', '+faststart', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '128k',
      '-vf', "scale=-2:'min(ih,1080)'",
      '-progress', 'pipe:1', '-nostats',
      '/tmp/out.mp4',
    ]);
  });

  it('seeks before the input and caps the output length for a trim', () => {
    const args = compressionArgs('/tmp/in.mp4', '/tmp/out.mp4', { video_crf: 23, video_max_height: 720 }, { start: 2.5, duration: 15 });
    expect(args.slice(0, 8)).toEqual(['-hide_banner', '-nostdin', '-y', '-ss', '2.5', '-i', '/tmp/in.mp4', '-t']);
    expect(args[8]).toBe('15');
    expect(args).toContain("scale=-2:'min(ih,720)'");
    expect(args[args.indexOf('-crf') + 1]).toBe('23');
    expect(args.at(-1)).toBe('/tmp/out.mp4');
  });
});

describe('videoCompression unit', () => {
  it('rejects malformed and non-ImageKit URLs', async () => {
    await expect(startVideoCompression({ remoteUrl: 'not a url' })).rejects.toThrow(
      'Invalid video URL',
    );
    await expect(
      startVideoCompression({ remoteUrl: 'https://evil.example.com/v.mp4' }),
    ).rejects.toThrow('Only ImageKit-hosted videos can be compressed');
    await expect(
      startVideoCompression({ remoteUrl: 'http://ik.imagekit.io/x/v.mp4' }),
    ).rejects.toThrow('Only ImageKit-hosted videos can be compressed');
  });

  it('completes instantly with the original URL when settings are unavailable (compression off)', async () => {
    // Unit context has no DB connection → getUploadSettingsSafe returns null →
    // the job passes the already-uploaded URL through untouched.
    const job = await startVideoCompression({
      remoteUrl: 'https://ik.imagekit.io/x/reel.mp4',
      folder: '/pods/reels',
    });
    expect(job.status).toBe('DONE');
    expect(job.pct).toBe(100);
    expect(job.url).toBe('https://ik.imagekit.io/x/reel.mp4');
    // And the job is pollable by id.
    expect(getVideoCompressionJob(job.job_id).job_id).toBe(job.job_id);
  });

  it('throws NOT_FOUND for an unknown job id', () => {
    expect(() => getVideoCompressionJob('nope')).toThrow('Compression job not found');
  });

  it('rejects an invalid trim window', async () => {
    const remoteUrl = 'https://ik.imagekit.io/x/story.mp4';
    await expect(
      startVideoCompression({ remoteUrl, trimStartSeconds: -1, trimDurationSeconds: 15 }),
    ).rejects.toThrow('Invalid trim window');
    await expect(
      startVideoCompression({ remoteUrl, trimStartSeconds: 0, trimDurationSeconds: 0 }),
    ).rejects.toThrow('Invalid trim window');
    await expect(
      startVideoCompression({ remoteUrl, trimStartSeconds: 0, trimDurationSeconds: 999 }),
    ).rejects.toThrow('Invalid trim window');
  });

  it('fails a trim job (never passes the untrimmed URL through) when settings are unavailable', async () => {
    // Unit context has no DB connection → settings are null. A plain compression
    // falls back to the original URL, but a trim must never silently skip.
    const job = await startVideoCompression({
      remoteUrl: 'https://ik.imagekit.io/x/story.mp4',
      folder: '/posts',
      trimStartSeconds: 2,
      trimDurationSeconds: 15,
    });
    expect(job.status).toBe('FAILED');
    expect(job.url).toBeNull();
    // One message covers every job that MUST encode, trim included.
    expect(job.error).toMatch(/upload settings unavailable/i);
  });
});
