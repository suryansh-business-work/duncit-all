import { writeFile } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';
import { listSegments, segmentPath } from '../../src/audio/segments.ts';
import { tempDir, wavBytes } from '../helpers/meet.ts';

/** The server deletes a segment between the worker listing the folder and reading the file's size. */
vi.mock('node:fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs/promises')>();
  return {
    ...real,
    stat: vi.fn(async (file: string) => {
      if (String(file).endsWith('seg0001.wav')) throw Object.assign(new Error('gone'), { code: 'ENOENT' });
      return real.stat(file);
    }),
  };
});

describe('listSegments while the server deletes', () => {
  it('leaves out a file that disappeared between the two reads', async () => {
    const dir = await tempDir();
    await writeFile(segmentPath(dir, 0), wavBytes(1));
    await writeFile(segmentPath(dir, 1), wavBytes(1));
    expect((await listSegments(dir, true)).map((segment) => segment.index)).toEqual([0]);
  });
});
