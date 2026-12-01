import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkerError } from '../../src/errors.ts';
import type { RecordingInfo } from '../../src/recording/recorder.ts';
import { RECORDING, recorderOf, type Subject } from '../helpers/recording.ts';

const run = (ms: number): void => {
  vi.advanceTimersByTime(ms);
};

let it_: Subject;

const started = async (changes: Parameters<typeof recorderOf>[0] = {}): Promise<Subject> => {
  it_ = await recorderOf(changes);
  await it_.recorder.start();
  return it_;
};

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-01T10:00:00Z') });
});

afterEach(async () => {
  await it_.recorder.discard();
  vi.useRealTimers();
});

/** The recording has ended by itself. */
const over = async (recorder: Subject['recorder']): Promise<RecordingInfo> => {
  await vi.waitFor(() => expect(['READY', 'FAILED']).toContain(recorder.info().state));
  return recorder.info();
};

describe('stopping', () => {
  it('measures, sums and takes a poster of the file, and only then is ready', async () => {
    const { session, tools, recorder } = await started();
    run(1_000);
    const info = await recorder.stop();
    expect(info).toMatchObject({ state: 'READY', duration_ms: 4_000, facts: tools.facts, checksum: 'c0ffee', code: '' });
    expect(tools.probe).toHaveBeenCalledExactlyOnceWith(recorder.file);
    expect(tools.still).toHaveBeenCalledExactlyOnceWith(recorder.file, 1_000, recorder.poster, 720);
    expect(session.told.at(-1)).toMatchObject({ type: 'READY', data: { duration_ms: 4_000, size_bytes: 12_345 } });
    expect(session.guardListeners.size).toBe(0);
  });

  it('is finalizing meanwhile, and gives the same answer however often it is asked', async () => {
    const { tools, recorder } = await started();
    run(1_000);
    const first = recorder.stop();
    expect(recorder.info().state).toBe('FINALIZING');
    const second = recorder.stop();
    expect(second).toBe(first);
    expect(await second).toEqual(await first);
    expect(await recorder.stop()).toEqual(await first);
    expect(tools.probe).toHaveBeenCalledOnce();
  });

  it('uses the one stretch there is as it is, without joining', async () => {
    const { tools, recorder, workDir } = await started();
    run(134);
    await recorder.stop();
    expect(tools.concat).not.toHaveBeenCalled();
    expect(await readFile(recorder.file, 'utf8')).toBe('one|one|one');
    expect(existsSync(path.join(workDir, 'recordings', RECORDING.id, 'segment-001.mp4'))).toBe(false);
  });

  it('joins two stretches or more, in order', async () => {
    const { page, tools, recorder, workDir } = await started();
    run(70);
    await recorder.pause();
    page.paint('two');
    recorder.resume();
    run(70);
    await recorder.stop();
    const dir = path.join(workDir, 'recordings', RECORDING.id);
    const files = [1, 2].map((number) => path.join(dir, `segment-00${number}.mp4`));
    expect(tools.concat).toHaveBeenCalledExactlyOnceWith(files, path.join(dir, 'segments.txt'), recorder.file);
    expect(await readFile(recorder.file, 'utf8')).toBe('one+two');
  });

  it('keeps the stretch a pause is still closing', async () => {
    const { tools, recorder } = await started();
    run(134);
    const ffmpeg = Promise.withResolvers<void>();
    tools.at(0).closing = ffmpeg.promise;
    const pausing = recorder.pause();
    const stopping = recorder.stop();
    ffmpeg.resolve();
    await pausing;
    expect(await stopping).toMatchObject({ state: 'READY' });
    expect(await readFile(recorder.file, 'utf8')).toBe('one|one|one');
  });

  it('keeps stretches in order when an earlier one takes longer to close', async () => {
    const { page, tools, recorder } = await started();
    run(70);
    const ffmpeg = Promise.withResolvers<void>();
    tools.at(0).closing = ffmpeg.promise;
    const pausing = recorder.pause();
    recorder.resume();
    page.paint('two');
    run(70);
    const stopping = recorder.stop();
    await vi.waitFor(() => expect(tools.at(1).ended).toBe(1));
    ffmpeg.resolve();
    await pausing;
    await stopping;
    expect(await readFile(recorder.file, 'utf8')).toBe('one+two');
  });

  it('takes its poster from the middle of a video shorter than two seconds', async () => {
    const { tools, recorder } = await started();
    tools.facts = { ...tools.facts, duration_ms: 1_200 };
    run(1_000);
    await recorder.stop();
    expect(tools.still.mock.calls[0]?.[1]).toBe(600);
  });
});

describe('a recording that did not work', () => {
  it('is failed when nothing was recorded, never an empty success', async () => {
    const { session, tools, recorder } = await started();
    const info = await recorder.stop();
    expect(info).toMatchObject({ state: 'FAILED', code: 'NOTHING_RECORDED', message: 'No frame was recorded', facts: null, duration_ms: 0 });
    expect(tools.probe).not.toHaveBeenCalled();
    expect(session.told.map((event) => event.type)).toEqual(['STARTED', 'SEGMENT_LOST', 'FAILED']);
    expect(session.told.at(-1)?.data).toMatchObject({ code: 'NOTHING_RECORDED' });
  });

  it('loses a stretch whose ffmpeg failed, says so, and keeps the rest', async () => {
    const { session, tools, recorder } = await started();
    run(1_000);
    tools.at(0).exitCode = 187;
    await recorder.pause();
    expect(recorder.info().duration_ms).toBe(0);
    expect(session.told.find((event) => event.type === 'SEGMENT_LOST')?.data).toMatchObject({ code: 187 });
    recorder.resume();
    run(70);
    expect(await recorder.stop()).toMatchObject({ state: 'READY' });
    expect(tools.concat).not.toHaveBeenCalled();
    expect(await readFile(recorder.file, 'utf8')).toBe('one');
  });

  it('is failed when every stretch was lost', async () => {
    const { tools, recorder } = await started();
    run(1_000);
    tools.at(0).exitCode = -1;
    expect(await recorder.stop()).toMatchObject({ state: 'FAILED', code: 'NOTHING_RECORDED' });
  });

  it('is failed, with the reason, when its file cannot be read', async () => {
    const { tools, recorder } = await started();
    run(1_000);
    tools.probe.mockRejectedValueOnce(new WorkerError('INVALID_MEDIA', 'The file is not a playable video', 422));
    expect(await recorder.stop()).toMatchObject({ state: 'FAILED', code: 'INVALID_MEDIA', message: 'The file is not a playable video', checksum: '' });
  });

  it('is failed under a code of its own for anything else, in one line', async () => {
    const { tools, recorder } = await started();
    run(1_000);
    tools.sha256.mockRejectedValueOnce(new Error('EIO: i/o error\nstack'));
    expect(await recorder.stop()).toMatchObject({ state: 'FAILED', code: 'FINALIZE_FAILED', message: 'EIO: i/o error' });
  });

  it('is failed, and not finalizing for ever, when its ffmpeg cannot be closed', async () => {
    const { tools, recorder } = await started();
    run(1_000);
    tools.at(0).closing = Promise.reject(new Error('write EPIPE'));
    expect(await recorder.stop()).toMatchObject({ state: 'FAILED', code: 'FINALIZE_FAILED', message: 'write EPIPE' });
    tools.at(0).closing = Promise.resolve();
  });
});

describe('stopping by itself', () => {
  it('happens at the length it may have', async () => {
    const { session, recorder } = await started({ max_ms: 5_000 });
    run(4_900);
    expect(recorder.info().state).toBe('RECORDING');
    run(200);
    expect(await over(recorder)).toMatchObject({ state: 'READY' });
    expect(session.told.filter((event) => event.type === 'LIMIT_REACHED')).toHaveLength(1);
    expect(session.told.find((event) => event.type === 'LIMIT_REACHED')?.data).toMatchObject({ at_ms: 5_000 });
  });

  it('counts recorded time, not time spent paused', async () => {
    const { recorder } = await started({ max_ms: 5_000 });
    run(3_000);
    await recorder.pause();
    run(60_000);
    recorder.resume();
    run(1_000);
    expect(recorder.info().state).toBe('RECORDING');
  });

  it('happens when the browser is gone, with what was captured kept', async () => {
    const { session, recorder } = await started();
    run(1_000);
    session.isOpen = false;
    run(70);
    expect(await over(recorder)).toMatchObject({ state: 'READY' });
    expect(await readFile(recorder.file, 'utf8')).toContain('one');
  });

  it('ends failed, without taking the worker down, when its ffmpeg cannot be closed', async () => {
    const { session, tools, recorder } = await started();
    run(1_000);
    tools.at(0).closing = Promise.reject(new Error('write EPIPE'));
    session.isOpen = false;
    run(70);
    expect(await over(recorder)).toMatchObject({ state: 'FAILED', code: 'FINALIZE_FAILED' });
    tools.at(0).closing = Promise.resolve();
  });
});
