import { spawn as nodeSpawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { WorkerError } from '../errors.ts';

/**
 * Everything the worker asks ffmpeg and ffprobe for. Arguments are always an
 * array handed to a process directly — no shell, so no value in one can become
 * a command.
 */

export interface VideoShape {
  width: number;
  height: number;
  fps: number;
  crf: number;
}

export interface MediaFacts {
  duration_ms: number;
  width: number;
  height: number;
  fps: number;
  codec: string;
  size_bytes: number;
  has_audio: boolean;
}

export interface SegmentWriter {
  write: (frame: Buffer) => void;
  /** Bytes ffmpeg has not read yet. */
  backlog: () => number;
  /** Closes the file; the process's exit code. */
  end: () => Promise<number>;
}

export interface MediaTools {
  segment: (file: string, shape: VideoShape) => SegmentWriter;
  concat: (files: readonly string[], listFile: string, out: string) => Promise<void>;
  probe: (file: string) => Promise<MediaFacts>;
  still: (file: string, atMs: number, out: string, width: number) => Promise<void>;
  loudness: (file: string, out: string) => Promise<void>;
  sha256: (file: string) => Promise<string>;
}

type Spawn = typeof nodeSpawn;

const quiet = ['-y', '-nostdin', '-hide_banner', '-loglevel', 'error'];
/** Screen content at these rates stays sharp and keeps 15 minutes inside the store's 300 MB ceiling. */
const MAX_RATE = '2400k';

/** Letterboxes whatever the browser paints into the recording's own size, so a rotation mid-recording is safe. */
function fitFilter({ width, height }: VideoShape): string {
  const size = `${width}:${height}`;
  return `scale=${size}:force_original_aspect_ratio=decrease:flags=lanczos,pad=${size}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1`;
}

export function segmentArgs(file: string, shape: VideoShape): string[] {
  return [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(shape.fps), '-i', '-',
    '-vf', fitFilter(shape),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(shape.crf),
    '-maxrate', MAX_RATE, '-bufsize', '4800k',
    '-pix_fmt', 'yuv420p', '-r', String(shape.fps), '-g', String(shape.fps * 2),
    '-movflags', '+faststart', file,
  ];
}

interface ProbeStream {
  codec_type?: string;
  codec_name?: string;
  width?: number;
  height?: number;
  avg_frame_rate?: string;
}

function rateOf(value: string | undefined): number {
  const [top, bottom] = (value ?? '').split('/').map(Number);
  return top && bottom ? Math.round((top / bottom) * 100) / 100 : 0;
}

/** ffprobe's answer as facts, or a refusal: a file that cannot be read is not a recording. */
export function factsOf(json: string): MediaFacts {
  const parsed = JSON.parse(json) as { streams?: ProbeStream[]; format?: { duration?: string; size?: string } };
  const streams = parsed.streams ?? [];
  const video = streams.find((stream) => stream.codec_type === 'video');
  const duration = Math.round(Number(parsed.format?.duration) * 1000);
  if (!video?.width || !video.height || !(duration > 0)) throw new WorkerError('INVALID_MEDIA', 'The file is not a playable video', 422);
  return {
    duration_ms: duration,
    width: video.width,
    height: video.height,
    fps: rateOf(video.avg_frame_rate),
    codec: String(video.codec_name),
    size_bytes: Number(parsed.format?.size),
    has_audio: streams.some((stream) => stream.codec_type === 'audio'),
  };
}

export function mediaTools(binaries: { ffmpeg: string; ffprobe: string }, spawn: Spawn = nodeSpawn): MediaTools {
  const run = (binary: string, args: readonly string[]): Promise<string> =>
    new Promise((resolve, reject) => {
      const child = spawn(binary, args, { stdio: ['ignore', 'pipe', 'pipe'] });
      let out = '';
      let err = '';
      child.stdout.on('data', (chunk: Buffer) => {
        out += chunk.toString();
      });
      child.stderr.on('data', (chunk: Buffer) => {
        err = (err + chunk.toString()).slice(-2_000);
      });
      child.once('error', (error) => reject(new WorkerError('MEDIA_TOOL_MISSING', error.message, 500)));
      child.once('close', (code) => {
        if (code === 0) resolve(out);
        else reject(new WorkerError('MEDIA_FAILED', `${binary} exited with ${code}: ${err.slice(0, 200)}`, 500));
      });
    });

  return {
    segment(file, shape) {
      const child = spawn(binaries.ffmpeg, segmentArgs(file, shape), { stdio: ['pipe', 'ignore', 'ignore'] });
      const closed = new Promise<number>((resolve) => {
        child.once('error', () => resolve(-1));
        child.once('close', (code) => resolve(code ?? -1));
      });
      // ffmpeg going away mid-write is seen in its exit code, not as a crash of this process.
      child.stdin.on('error', () => undefined);
      return {
        write: (frame) => {
          if (child.stdin.writable) child.stdin.write(frame);
        },
        backlog: () => child.stdin.writableLength,
        end: () => {
          child.stdin.end();
          return closed;
        },
      };
    },

    async concat(files, listFile, out) {
      await writeFile(listFile, files.map((file) => `file '${file.replaceAll('\\', '/')}'\n`).join(''));
      await run(binaries.ffmpeg, [...quiet, '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', '-movflags', '+faststart', out]);
    },

    async probe(file) {
      return factsOf(await run(binaries.ffprobe, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]));
    },

    async still(file, atMs, out, width) {
      await run(binaries.ffmpeg, [...quiet, '-ss', String(atMs / 1000), '-i', file, '-frames:v', '1', '-vf', `scale=${width}:-2`, '-q:v', '3', out]);
    },

    /** Brings speech and music to the loudness the social networks expect, without touching the picture. */
    async loudness(file, out) {
      await run(binaries.ffmpeg, [...quiet, '-i', file, '-c:v', 'copy', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out]);
    },

    async sha256(file) {
      const hash = createHash('sha256');
      await pipeline(createReadStream(file), hash);
      return hash.digest('hex');
    },
  };
}
