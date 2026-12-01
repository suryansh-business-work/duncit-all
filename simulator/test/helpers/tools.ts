import { readFile, writeFile } from 'node:fs/promises';
import { vi } from 'vitest';
import type { MediaFacts, SegmentWriter, VideoShape } from '../../src/recording/ffmpeg.ts';

export const FACTS: MediaFacts = { duration_ms: 4_000, width: 1080, height: 1920, fps: 30, codec: 'h264', size_bytes: 12_345, has_audio: false };

/** One stretch of video being written: its frames, and how its ffmpeg ends. */
export class FakeSegment implements SegmentWriter {
  readonly file: string;
  readonly shape: VideoShape;
  readonly frames: string[] = [];
  pending = 0;
  exitCode = 0;
  /** Set by a test that wants ffmpeg to take its time, or to fail. */
  closing: Promise<unknown> = Promise.resolve();
  ended = 0;

  constructor(file: string, shape: VideoShape) {
    this.file = file;
    this.shape = shape;
  }

  write = (frame: Buffer): void => {
    this.frames.push(frame.toString());
  };

  backlog = (): number => this.pending;

  end = async (): Promise<number> => {
    this.ended += 1;
    await this.closing;
    await writeFile(this.file, this.frames.join('|'));
    return this.exitCode;
  };
}

/** The media tools with no ffmpeg behind them: files hold the frames they were made of, as text. */
export class FakeTools {
  readonly segments: FakeSegment[] = [];
  facts: MediaFacts = { ...FACTS };

  readonly segment = vi.fn((file: string, shape: VideoShape): SegmentWriter => {
    const made = new FakeSegment(file, shape);
    this.segments.push(made);
    return made;
  });
  readonly concat = vi.fn(async (files: readonly string[], _listFile: string, out: string) => {
    const parts = await Promise.all(files.map((file) => readFile(file, 'utf8')));
    await writeFile(out, parts.join('+'));
  });
  readonly probe = vi.fn(async (_file: string) => this.facts);
  readonly still = vi.fn(async (_file: string, _atMs: number, out: string, _width: number) => writeFile(out, 'poster'));
  readonly loudness = vi.fn(async (_file: string, out: string) => writeFile(out, 'levelled'));
  readonly sha256 = vi.fn(async (_file: string) => 'c0ffee');

  /** The segment opened `index`-th. */
  at(index: number): FakeSegment {
    const made = this.segments[index];
    if (!made) throw new Error(`No segment ${index} was opened`);
    return made;
  }
}
