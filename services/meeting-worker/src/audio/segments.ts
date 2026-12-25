import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';

/** One recorded WAV file of a session. */
export interface SegmentInfo {
  index: number;
  seconds: number;
  bytes: number;
  /** Complete: a later segment exists, or the recording stopped. */
  ready: boolean;
}

const SEGMENT_FILE = /^seg(\d{4,})\.wav$/;
export const WAV_HEADER_BYTES = 44;
/** 16 000 samples a second, one channel, two bytes a sample. */
export const BYTES_PER_SECOND = 32_000;

export const segmentPath = (dir: string, index: number): string => path.join(dir, `seg${String(index).padStart(4, '0')}.wav`);

export const secondsOf = (bytes: number): number => Math.round((Math.max(0, bytes - WAV_HEADER_BYTES) / BYTES_PER_SECOND) * 10) / 10;

/** The numbers of the segment files on disk, oldest first. */
export async function segmentIndexes(dir: string): Promise<number[]> {
  const names = await readdir(dir).catch(() => [] as string[]);
  return names
    .map((name) => SEGMENT_FILE.exec(name)?.[1])
    .filter((digits): digits is string => digits !== undefined)
    .map(Number)
    .sort((a, b) => a - b);
}

/** The segments on disk, oldest first. The newest is still being written until the recording stops. */
export async function listSegments(dir: string, stopped: boolean): Promise<SegmentInfo[]> {
  const indexes = await segmentIndexes(dir);
  const newest = indexes.at(-1);
  const found = await Promise.all(
    indexes.map(async (index) => {
      // A file the server deleted between the two reads is simply not listed.
      const info = await stat(segmentPath(dir, index)).catch(() => null);
      return info ? { index, seconds: secondsOf(info.size), bytes: info.size, ready: stopped || index !== newest } : null;
    }),
  );
  return found.filter((segment): segment is SegmentInfo => segment !== null);
}
