import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { listSegments, secondsOf, segmentPath } from '../../src/audio/segments.ts';
import { tempDir, wavBytes } from '../helpers/meet.ts';

describe('secondsOf', () => {
  it('reads the length from the size of a 16 kHz mono 16-bit file', () => {
    expect(secondsOf(44 + 32_000 * 60)).toBe(60);
    expect(secondsOf(44 + 16_000)).toBe(0.5);
    expect(secondsOf(10)).toBe(0);
  });
});

describe('listSegments', () => {
  it('lists the segments in order; only the newest is unfinished while recording', async () => {
    const dir = await tempDir();
    await writeFile(segmentPath(dir, 1), wavBytes(2));
    await writeFile(segmentPath(dir, 0), wavBytes(3));
    await writeFile(segmentPath(dir, 10), wavBytes(1));
    await writeFile(path.join(dir, 'notes.txt'), 'not a segment');
    expect(await listSegments(dir, false)).toEqual([
      { index: 0, seconds: 3, bytes: 44 + 96_000, ready: true },
      { index: 1, seconds: 2, bytes: 44 + 64_000, ready: true },
      { index: 10, seconds: 1, bytes: 44 + 32_000, ready: false },
    ]);
    expect((await listSegments(dir, true)).map((segment) => segment.ready)).toEqual([true, true, true]);
  });

  it('is empty for a folder that does not exist', async () => {
    expect(await listSegments(path.join(await tempDir(), 'missing'), true)).toEqual([]);
  });

  it('names files with four digits', () => {
    expect(path.basename(segmentPath('/d', 7))).toBe('seg0007.wav');
  });
});
