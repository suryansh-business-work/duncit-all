import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GraphQLError } from 'graphql';
import type { IUploadSetting } from '@modules/platform/uploadSetting/uploadSetting.model';
import { getUploadSettingsSafe } from './mediaProcessing';
import { uploadFileToImagekit } from './upload.service';
import { vpsPathFromUrl } from './vpsMediaStore';
import type { UploadRecordMeta } from '@modules/platform/uploadedFile/uploadedFile.origin';
import { FFMPEG_BINARY } from '@utils/ffmpeg';
import { parseDuration, progressSeconds } from '@utils/ffmpeg-progress';
import { videoSourceUrl } from '@utils/url';

export interface VideoCompressionJob {
  job_id: string;
  status: 'PROCESSING' | 'DONE' | 'FAILED';
  pct: number;
  url: string | null;
  error: string | null;
  created_at: number;
}

// In-memory job registry — jobs are short-lived (one compression) and polled by
// the uploading client; a server restart simply fails the poll and the client
// keeps the uncompressed (already uploaded) URL.
const jobs = new Map<string, VideoCompressionJob>();
const JOB_TTL_MS = 60 * 60 * 1000;

function pruneJobs() {
  const cutoff = Date.now() - JOB_TTL_MS;
  for (const [id, job] of jobs) {
    if (job.created_at < cutoff) jobs.delete(id);
  }
}

const clampPct = (value: number) => Math.min(99, Math.max(0, Math.round(value)));

/**
 * Only videos already in OUR media store may be pulled back for compression:
 * on the ImageKit CDN, or — over ImageKit's 20 MiB ceiling — on the VPS media
 * store this server serves (read straight from its disk, never over HTTP).
 */
function assertCompressibleUrl(remoteUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(remoteUrl);
  } catch {
    throw new GraphQLError('Invalid video URL', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  const onImagekit = parsed.protocol === 'https:' && /(^|\.)imagekit\.io$/i.test(parsed.hostname);
  if (!onImagekit && !vpsPathFromUrl(remoteUrl)) {
    throw new GraphQLError('Only ImageKit-hosted videos can be compressed', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  return parsed;
}

export interface VideoTrim {
  /** Seconds into the source to start from (>= 0). */
  start: number;
  /** Seconds to keep from `start` (e.g. 15 for a story). */
  duration: number;
}

/** Longest trim window a client may request (stories use 15s). */
const MAX_TRIM_DURATION_SECONDS = 60;

function resolveTrim(start?: number | null, duration?: number | null): VideoTrim | null {
  if (start == null && duration == null) return null;
  const s = start ?? 0;
  const d = duration ?? 0;
  const valid =
    Number.isFinite(s) && Number.isFinite(d) && s >= 0 && d > 0 && d <= MAX_TRIM_DURATION_SECONDS;
  if (!valid) {
    throw new GraphQLError('Invalid trim window', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  return { start: s, duration: d };
}

/** The encode, as FFmpeg's argument list (spawned without a shell). */
export function compressionArgs(inPath: string, outPath: string, setting: Pick<IUploadSetting, 'video_crf' | 'video_max_height'>, trim: VideoTrim | null): string[] {
  return [
    '-hide_banner',
    '-nostdin',
    '-y',
    // Input-side seek (fast) + output duration — re-encode keeps frames exact.
    ...(trim ? ['-ss', String(trim.start)] : []),
    '-i',
    inPath,
    ...(trim ? ['-t', String(trim.duration)] : []),
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    String(setting.video_crf),
    '-movflags',
    '+faststart',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    // Harmless on an audio-only source (a recorded audio call): FFmpeg selects
    // no video stream, so the codec and this filter are simply never applied.
    '-vf',
    `scale=-2:'min(ih,${setting.video_max_height})'`,
    '-progress',
    'pipe:1',
    '-nostats',
    outPath,
  ];
}

/** The tail of FFmpeg's log kept for the failure message, so a long run never grows it without end. */
const STDERR_TAIL = 4000;

function runFfmpeg(job: VideoCompressionJob, inPath: string, outPath: string, setting: IUploadSetting, trim: VideoTrim | null) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(FFMPEG_BINARY, compressionArgs(inPath, outPath, setting, trim), { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let stderr = '';
    let total = trim?.duration ?? null;
    let pending = '';
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString('utf8')).slice(-STDERR_TAIL);
      total ??= parseDuration(stderr);
    });
    child.stdout.on('data', (chunk: Buffer) => {
      const lines = (pending + chunk.toString('utf8')).split('\n');
      pending = lines.pop() ?? '';
      for (const line of lines) {
        const done = progressSeconds(line);
        if (done !== null && total) job.pct = clampPct((done / total) * 100);
      }
    });
    child.on('error', (err) => reject(err));
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code}: ${stderr.trim().split('\n').pop() ?? ''}`));
    });
  });
}

/**
 * Put the source video at `inPath`. A VPS media store file is copied from this
 * server's own disk; an ImageKit one is downloaded as its ORIGINAL, not
 * ImageKit's metered re-encode of it: once that allowance is spent the plain
 * URL answers 403 and nothing downloads, so a trimmed story could not publish.
 */
async function fetchSource(remoteUrl: string, inPath: string): Promise<void> {
  const local = vpsPathFromUrl(remoteUrl);
  if (local) {
    await fs.promises.copyFile(local, inPath);
    return;
  }
  const res = await fetch(videoSourceUrl(remoteUrl));
  if (!res.ok) throw new Error(`Could not download video (${res.status})`);
  await fs.promises.writeFile(inPath, Buffer.from(await res.arrayBuffer()));
}

interface JobTarget {
  folder?: string;
  meta?: UploadRecordMeta;
}

async function runJob(
  job: VideoCompressionJob,
  remoteUrl: string,
  target: JobTarget,
  setting: IUploadSetting,
  trim: VideoTrim | null
) {
  const stamp = `${Date.now()}-${job.job_id}`;
  const inPath = path.join(os.tmpdir(), `duncit-vc-in-${stamp}.mp4`);
  const outPath = path.join(os.tmpdir(), `duncit-vc-out-${stamp}.mp4`);
  try {
    await fetchSource(remoteUrl, inPath);

    await runFfmpeg(job, inPath, outPath, setting, trim);

    // Streamed from disk through the store router: a result still over
    // ImageKit's ceiling lands on the VPS media store instead of failing.
    const uploaded = await uploadFileToImagekit({
      filePath: outPath,
      fileName: `compressed-${job.job_id}.mp4`,
      folder: target.folder,
      meta: target.meta,
    });
    job.url = uploaded.url;
    job.pct = 100;
    job.status = 'DONE';
  } finally {
    await fs.promises.unlink(inPath).catch(() => undefined);
    await fs.promises.unlink(outPath).catch(() => undefined);
  }
}

/**
 * Start compressing an (already direct-uploaded) ImageKit video with FFmpeg,
 * re-uploading the result to ImageKit. Returns immediately with a job the
 * client polls via videoCompressionJob for a real percentage loader. When
 * video compression is disabled for the surface, the job completes instantly
 * with the original URL — unless a trim window is requested, which always
 * re-encodes (a story video longer than the cap must never publish untrimmed).
 */
export async function startVideoCompression(opts: {
  remoteUrl: string;
  folder?: string;
  surface?: string;
  trimStartSeconds?: number | null;
  trimDurationSeconds?: number | null;
  forceTranscode?: boolean | null;
  /** Attribution for the compressed file's media_files record. */
  meta?: UploadRecordMeta;
}): Promise<VideoCompressionJob> {
  assertCompressibleUrl(opts.remoteUrl);
  const trim = resolveTrim(opts.trimStartSeconds, opts.trimDurationSeconds);
  // Trim and a forced transcode both mean the FFmpeg pass must run whatever the
  // surface's compression switch says — a trimmed story must not publish at full
  // length, and a caller that asked for mp4 must not be handed back the webm it
  // uploaded.
  const mustEncode = Boolean(trim) || Boolean(opts.forceTranscode);
  pruneJobs();
  const job: VideoCompressionJob = {
    job_id: crypto.randomBytes(8).toString('hex'),
    status: 'PROCESSING',
    pct: 0,
    url: null,
    error: null,
    created_at: Date.now(),
  };
  jobs.set(job.job_id, job);

  const setting = await getUploadSettingsSafe(opts.surface);
  if (!setting) {
    if (mustEncode) {
      job.status = 'FAILED';
      job.error = 'Upload settings unavailable — could not convert the video';
      return job;
    }
    job.status = 'DONE';
    job.pct = 100;
    job.url = opts.remoteUrl;
    return job;
  }
  if (!setting.video_compression_enabled && !mustEncode) {
    job.status = 'DONE';
    job.pct = 100;
    job.url = opts.remoteUrl;
    return job;
  }

  runJob(job, opts.remoteUrl, { folder: opts.folder, meta: opts.meta }, setting, trim).catch((err: unknown) => {
    job.status = 'FAILED';
    job.error = err instanceof Error ? err.message : 'Video compression failed';
  });
  return job;
}

export function getVideoCompressionJob(jobId: string): VideoCompressionJob {
  const job = jobs.get(jobId);
  if (!job) {
    throw new GraphQLError('Compression job not found', { extensions: { code: 'NOT_FOUND' } });
  }
  return job;
}
