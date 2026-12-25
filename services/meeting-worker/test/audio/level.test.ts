import { appendFile, open, rm, writeFile } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';
import { levelMeter } from '../../src/audio/level.ts';
import { segmentPath } from '../../src/audio/segments.ts';
import { tempDir } from '../helpers/meet.ts';

vi.mock('node:fs/promises', async (original) => {
  const actual = await original<typeof import('node:fs/promises')>();
  return { ...actual, open: vi.fn(actual.open) };
});

const HEADER = Buffer.alloc(44);
/** 16 kHz mono 16-bit: `seconds` of samples at this loudness, alternating in sign. */
function sound(seconds: number, amplitude: number): Buffer {
  const bytes = Buffer.alloc(Math.round(seconds * 32_000));
  for (let at = 0; at < bytes.length; at += 2) bytes.writeInt16LE((at / 2) % 2 === 0 ? amplitude : -amplitude, at);
  return bytes;
}
const silence = (seconds: number): Buffer => sound(seconds, 0);
const voice = (seconds: number): Buffer => sound(seconds, 3_000);

describe('levelMeter', () => {
  it('hears nothing before anything is recorded', async () => {
    const listen = levelMeter(await tempDir());
    expect(await listen()).toEqual({ seconds: 0, quietSeconds: 0, loud: false });
  });

  it('reads only what was added since the last look', async () => {
    const dir = await tempDir();
    await writeFile(segmentPath(dir, 0), Buffer.concat([HEADER, silence(2)]));
    const listen = levelMeter(dir);
    expect(await listen()).toEqual({ seconds: 2, quietSeconds: 2, loud: false });
    await appendFile(segmentPath(dir, 0), voice(1));
    expect(await listen()).toEqual({ seconds: 1, quietSeconds: 0, loud: true });
    await appendFile(segmentPath(dir, 0), silence(3));
    expect(await listen()).toEqual({ seconds: 3, quietSeconds: 3, loud: false });
    expect(await listen()).toEqual({ seconds: 0, quietSeconds: 0, loud: false });
  });

  it('measures the quiet after the last sound of a stretch', async () => {
    const dir = await tempDir();
    await writeFile(segmentPath(dir, 0), Buffer.concat([HEADER, silence(1), voice(1), silence(4)]));
    expect(await levelMeter(dir)()).toEqual({ seconds: 6, quietSeconds: 4, loud: true });
  });

  it('takes the faint hiss of an empty call as silence', async () => {
    const dir = await tempDir();
    await writeFile(segmentPath(dir, 0), Buffer.concat([HEADER, sound(2, 20)]));
    expect((await levelMeter(dir)()).loud).toBe(false);
  });

  it('leaves a half-written window for the next look, and follows into the next segment', async () => {
    const dir = await tempDir();
    await writeFile(segmentPath(dir, 0), Buffer.concat([HEADER, silence(1), voice(0.05)]));
    const listen = levelMeter(dir);
    expect(await listen()).toEqual({ seconds: 1, quietSeconds: 1, loud: false });
    // The next segment starts: the rest of the first is read to its end.
    await writeFile(segmentPath(dir, 1), Buffer.concat([HEADER, silence(1)]));
    expect(await listen()).toEqual({ seconds: 1.05, quietSeconds: 1, loud: true });
  });

  it('goes on when a collected segment was deleted before it was read to the end', async () => {
    const dir = await tempDir();
    await writeFile(segmentPath(dir, 0), Buffer.concat([HEADER, silence(1)]));
    const listen = levelMeter(dir);
    await listen();
    await rm(segmentPath(dir, 0));
    await writeFile(segmentPath(dir, 1), Buffer.concat([HEADER, voice(1)]));
    expect(await listen()).toEqual({ seconds: 1, quietSeconds: 0, loud: true });
  });

  it('skips a segment the server deleted between listing it and opening it', async () => {
    const dir = await tempDir();
    await writeFile(segmentPath(dir, 0), Buffer.concat([HEADER, voice(1)]));
    vi.mocked(open).mockRejectedValueOnce(Object.assign(new Error('gone'), { code: 'ENOENT' }));
    expect(await levelMeter(dir)()).toEqual({ seconds: 0, quietSeconds: 0, loud: false });
  });

  it('waits for a segment that has only its header so far', async () => {
    const dir = await tempDir();
    await writeFile(segmentPath(dir, 0), HEADER.subarray(0, 20));
    expect(await levelMeter(dir)()).toEqual({ seconds: 0, quietSeconds: 0, loud: false });
  });
});
