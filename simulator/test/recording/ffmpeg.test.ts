import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { factsOf, mediaTools, segmentArgs, type MediaTools } from '../../src/recording/ffmpeg.ts';
import { tempDir } from '../helpers/files.ts';
import { fakeSpawn, type FakeSpawn } from '../helpers/process.ts';

const binaries = { ffmpeg: '/opt/ffmpeg', ffprobe: '/opt/ffprobe' };
const shape = { width: 1080, height: 1920, fps: 30, crf: 21 };

const probed = (changes: { video?: object; format?: object; more?: object[] } = {}): string =>
  JSON.stringify({
    streams: [{ codec_type: 'video', codec_name: 'h264', width: 1080, height: 1920, avg_frame_rate: '30/1', ...changes.video }, ...(changes.more ?? [])],
    format: { duration: '4.0016', size: '12345', ...changes.format },
  });

let started: FakeSpawn;
let tools: MediaTools;

/** The command line of the process started last, as [binary, ...arguments]. */
const command = (): string[] => {
  const [binary, args] = started.starts().at(-1) ?? [];
  return [String(binary), ...(args as string[])];
};

/** The value that follows a flag. */
const after = (args: readonly string[], flag: string): string | undefined => args[args.indexOf(flag) + 1];

beforeEach(() => {
  started = fakeSpawn();
  tools = mediaTools(binaries, started.spawn);
});

describe('segmentArgs', () => {
  it('reads JPEGs from its input and writes H.264 a browser can play', () => {
    const args = segmentArgs('/work/a.mp4', shape);
    expect(after(args, '-f')).toBe('image2pipe');
    expect(after(args, '-framerate')).toBe('30');
    expect(after(args, '-i')).toBe('-');
    expect(args).toEqual(expect.arrayContaining(['libx264', 'yuv420p', '+faststart']));
    expect(after(args, '-crf')).toBe('21');
    expect(after(args, '-g')).toBe('60');
    expect(args.at(-1)).toBe('/work/a.mp4');
  });

  it('letterboxes whatever is painted into the size it was asked for', () => {
    expect(after(segmentArgs('a.mp4', { ...shape, width: 720, height: 1280 }), '-vf')).toBe(
      'scale=720:1280:force_original_aspect_ratio=decrease:flags=lanczos,pad=720:1280:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1',
    );
  });
});

describe('factsOf', () => {
  it('reads what a video is', () => {
    expect(factsOf(probed())).toEqual({ duration_ms: 4_002, width: 1080, height: 1920, fps: 30, codec: 'h264', size_bytes: 12_345, has_audio: false });
  });

  it('knows when there is sound', () => {
    expect(factsOf(probed({ more: [{ codec_type: 'audio', codec_name: 'aac' }] })).has_audio).toBe(true);
  });

  it.each([
    ['30000/1001', 29.97],
    ['24/1', 24],
    ['0/0', 0],
    ['30', 0],
    [undefined, 0],
  ])('reads the rate %j as %d', (avg_frame_rate, fps) => {
    expect(factsOf(probed({ video: { avg_frame_rate } })).fps).toBe(fps);
  });

  it.each([
    ['it has no streams', '{}'],
    ['it has sound only', JSON.stringify({ streams: [{ codec_type: 'audio' }], format: { duration: '4' } })],
    ['it has no width', probed({ video: { width: 0 } })],
    ['it has no height', probed({ video: { height: undefined } })],
    ['it has no length', probed({ format: { duration: '0' } })],
    ['its length is not a number', probed({ format: { duration: 'N/A' } })],
    ['nothing is known of its length', JSON.stringify({ streams: [{ codec_type: 'video', width: 2, height: 2 }] })],
  ])('refuses a file when %s', (_why, json) => {
    expect(() => factsOf(json)).toThrow(expect.objectContaining({ code: 'INVALID_MEDIA', status: 422 }));
  });

  it('refuses an answer that is not one', () => {
    expect(() => factsOf('ffprobe: not found')).toThrow(SyntaxError);
  });
});

describe('a segment', () => {
  it('is an ffmpeg fed frames on its input, with no shell in between', () => {
    const segment = tools.segment('/work/a.mp4', shape);
    expect(started.starts()).toEqual([['/opt/ffmpeg', segmentArgs('/work/a.mp4', shape), { stdio: ['pipe', 'ignore', 'ignore'] }]]);
    segment.write(Buffer.from('one'));
    segment.write(Buffer.from('two'));
    expect(started.latest().received).toBe('onetwo');
  });

  it('closes its input when it ends, and answers with how ffmpeg did', async () => {
    const segment = tools.segment('/work/a.mp4', shape);
    const ended = segment.end();
    expect(started.latest().stdin.writableEnded).toBe(true);
    started.latest().emit('close', 0);
    await expect(ended).resolves.toBe(0);
  });

  it.each([
    [1, 1],
    [null, -1],
  ])('answers %j as %i', async (code, answer) => {
    const segment = tools.segment('/work/a.mp4', shape);
    started.latest().emit('close', code);
    await expect(segment.end()).resolves.toBe(answer);
  });

  it('fails, rather than throw, when ffmpeg cannot start', async () => {
    const segment = tools.segment('/work/a.mp4', shape);
    started.latest().emit('error', new Error('ENOENT'));
    await expect(segment.end()).resolves.toBe(-1);
  });

  it('survives ffmpeg going away in the middle of a frame, and drops what comes after', async () => {
    const segment = tools.segment('/work/a.mp4', shape);
    const { stdin } = started.latest();
    stdin.destroy(new Error('EPIPE'));
    await new Promise((resolve) => {
      stdin.once('close', resolve);
    });
    const write = vi.spyOn(stdin, 'write');
    segment.write(Buffer.from('late'));
    expect(write).not.toHaveBeenCalled();
    started.latest().emit('close', 1);
    await expect(segment.end()).resolves.toBe(1);
  });

  it('knows how far behind ffmpeg is', () => {
    const segment = tools.segment('/work/a.mp4', shape);
    expect(segment.backlog()).toBe(0);
    const { stdin } = started.latest();
    stdin.cork();
    segment.write(Buffer.alloc(1_000));
    expect(segment.backlog()).toBe(1_000);
  });
});

describe('a command', () => {
  it('measures a file', async () => {
    const answer = tools.probe('/work/a.mp4');
    expect(command()).toEqual(['/opt/ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', '/work/a.mp4']);
    expect(started.starts()[0]?.[2]).toEqual({ stdio: ['ignore', 'pipe', 'pipe'] });
    await started.latest().end(0, probed());
    await expect(answer).resolves.toMatchObject({ width: 1080, duration_ms: 4_002 });
  });

  it('joins files in their order without re-encoding them', async () => {
    const list = path.join(await tempDir(), 'list.txt');
    const answer = tools.concat(['C:\\work\\1.mp4', '/work/2.mp4'], list, '/work/out.mp4');
    await vi.waitFor(() => expect(started.processes).toHaveLength(1));
    expect(await readFile(list, 'utf8')).toBe("file 'C:/work/1.mp4'\nfile '/work/2.mp4'\n");
    const args = command();
    expect(after(args, '-i')).toBe(list);
    expect(after(args, '-c')).toBe('copy');
    expect(args.at(-1)).toBe('/work/out.mp4');
    await started.latest().end(0);
    await expect(answer).resolves.toBeUndefined();
  });

  it('takes one still at a moment, at a width', async () => {
    const answer = tools.still('/work/a.mp4', 1_500, '/work/poster.jpg', 720);
    const args = command();
    expect(after(args, '-ss')).toBe('1.5');
    expect(after(args, '-vf')).toBe('scale=720:-2');
    expect(after(args, '-frames:v')).toBe('1');
    expect(args.at(-1)).toBe('/work/poster.jpg');
    await started.latest().end(0);
    await expect(answer).resolves.toBeUndefined();
  });

  it('levels the sound and copies the picture', async () => {
    const answer = tools.loudness('/work/raw.mp4', '/work/video.mp4');
    const args = command();
    expect(after(args, '-c:v')).toBe('copy');
    expect(after(args, '-af')).toBe('loudnorm=I=-16:TP=-1.5:LRA=11');
    expect(args.at(-1)).toBe('/work/video.mp4');
    await started.latest().end(0);
    await expect(answer).resolves.toBeUndefined();
  });

  it('fails with the code ffmpeg ended with and the start of what it said', async () => {
    const answer = tools.loudness('/work/raw.mp4', '/work/video.mp4');
    const failed = expect(answer).rejects.toMatchObject({ code: 'MEDIA_FAILED', status: 500, message: `/opt/ffmpeg exited with 1: ${'e'.repeat(200)}` });
    await started.latest().end(1, '', 'e'.repeat(5_000));
    await failed;
  });

  it('fails when its binary is not there', async () => {
    const answer = tools.still('/work/a.mp4', 0, '/work/poster.jpg', 720);
    started.latest().emit('error', new Error('spawn /opt/ffmpeg ENOENT'));
    await expect(answer).rejects.toMatchObject({ code: 'MEDIA_TOOL_MISSING', message: 'spawn /opt/ffmpeg ENOENT' });
  });
});

describe('the real tools', () => {
  it('say so when ffmpeg is not installed', async () => {
    const missing = mediaTools({ ffmpeg: 'no-such-ffmpeg', ffprobe: 'no-such-ffprobe' });
    await expect(missing.probe('a.mp4')).rejects.toMatchObject({ code: 'MEDIA_TOOL_MISSING' });
  });

  it('sum a file', async () => {
    const file = path.join(await tempDir(), 'video.mp4');
    await writeFile(file, 'the video');
    await expect(tools.sha256(file)).resolves.toBe(createHash('sha256').update('the video').digest('hex'));
    await expect(tools.sha256(`${file}.missing`)).rejects.toMatchObject({ code: 'ENOENT' });
  });
});
