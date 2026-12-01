import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { recordingSpecSchema } from '../../src/recording/recorder.ts';
import { RECORDING, about, recorderOf, type Subject } from '../helpers/recording.ts';

/** Lets the recording's clock run. */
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

describe('recordingSpecSchema', () => {
  it.each([
    ['a size of odd pixels', { width: 1081 }],
    ['a size that is too small', { height: 318 }],
    ['a rate nobody plays', { fps: 25 }],
    ['a length under five seconds', { max_ms: 4_999 }],
    ['an id that could be a path', { id: '../x' }],
  ])('refuses %s', async (_what, changes) => {
    it_ = await recorderOf();
    expect(recordingSpecSchema.safeParse({ ...RECORDING, ...changes }).success).toBe(false);
  });
});

describe('starting', () => {
  it('opens the first stretch and says so', async () => {
    const { session, tools, recorder, workDir } = await started();
    expect(tools.segment).toHaveBeenCalledExactlyOnceWith(path.join(workDir, 'recordings', RECORDING.id, 'segment-001.mp4'), RECORDING);
    expect(recorder.info()).toEqual({
      id: RECORDING.id,
      state: 'RECORDING',
      duration_ms: 0,
      segments: 1,
      pause_reason: '',
      code: '',
      message: '',
      facts: null,
      checksum: '',
      markers: [],
      interactions: [],
      idle: [],
    });
    expect(session.told).toMatchObject([{ type: 'STARTED', actor: 'HUMAN', data: { recording: RECORDING.id, width: 1080, height: 1920, fps: 30 } }]);
  });

  it('is refused while the privacy guard does not answer', async () => {
    it_ = await recorderOf();
    it_.session.guard(false);
    await expect(it_.recorder.start()).rejects.toMatchObject({ code: 'PRIVACY_GUARD', status: 409 });
    expect(it_.tools.segment).not.toHaveBeenCalled();
  });

  it('is refused before anything was painted', async () => {
    it_ = await recorderOf();
    it_.session.capture.latest = null;
    await expect(it_.recorder.start()).rejects.toMatchObject({ code: 'PRIVACY_GUARD' });
  });
});

describe('recording', () => {
  it('writes the newest frame at a steady rate, whether or not it changed', async () => {
    const { page, tools, recorder } = await started();
    run(500);
    page.paint('two');
    run(500);
    const { frames } = tools.at(0);
    expect(frames).toHaveLength(29);
    expect(frames.slice(0, 14)).toEqual(Array.from({ length: 14 }, () => 'one'));
    expect(frames.slice(15)).toEqual(Array.from({ length: 14 }, () => 'two'));
    expect(recorder.info().duration_ms).toBe(967);
  });

  it('catches up the frames a slow moment owed', async () => {
    const { tools } = await started();
    vi.setSystemTime(Date.now() + 1_000);
    run(34);
    expect(tools.at(0).frames).toHaveLength(30);
  });

  it('writes nothing more while ffmpeg is too far behind, then goes on', async () => {
    const { tools, recorder } = await started();
    run(500);
    const written = tools.at(0).frames.length;
    tools.at(0).pending = 64 * 1024 * 1024;
    run(1_000);
    expect(tools.at(0).frames).toHaveLength(written);
    expect(recorder.info().state).toBe('RECORDING');
    tools.at(0).pending = 0;
    run(100);
    expect(tools.at(0).frames.length).toBeGreaterThan(written + 30);
  });

  it('keeps what was done, when and where, and by whom', async () => {
    const { session, recorder } = await started();
    run(1_000);
    session.events.add('INTERACTION', 'CLICK', 'HUMAN', { x: 0.5, y: 0.25, role: 'button', name: 'Join pod' });
    run(1_000);
    session.events.add('INTERACTION', 'CHANGE', 'AI', { x: 0.1, y: 0.2 });
    expect(recorder.info().interactions).toEqual([
      { at_ms: about(1_000), type: 'CLICK', actor: 'HUMAN', x: 0.5, y: 0.25, label: 'button Join pod' },
      { at_ms: about(2_000), type: 'CHANGE', actor: 'AI', x: 0.1, y: 0.2, label: '' },
    ]);
  });

  it('keeps no interaction without a place, none while paused, and nothing that is not one', async () => {
    const { session, recorder } = await started();
    session.events.add('INTERACTION', 'CLICK', 'HUMAN', { x: 0.5 });
    session.events.add('INTERACTION', 'CLICK', 'HUMAN', { y: 0.5 });
    session.events.add('CONSOLE', 'LOG', 'HUMAN', { x: 0.5, y: 0.5 });
    await recorder.pause();
    session.events.add('INTERACTION', 'CLICK', 'HUMAN', { x: 0.5, y: 0.5 });
    expect(recorder.info().interactions).toEqual([]);
  });

  it('keeps at most 2000 interactions', async () => {
    const { session, recorder } = await started();
    for (let index = 0; index < 2_001; index += 1) session.events.add('INTERACTION', 'CLICK', 'HUMAN', { x: 0.5, y: 0.5 });
    expect(recorder.info().interactions).toHaveLength(2_000);
  });

  it('marks moments in its own time, running or paused', async () => {
    const { session, recorder } = await started();
    run(1_000);
    expect(recorder.marker('Opens the pod')).toEqual({ at_ms: about(1_000), label: 'Opens the pod' });
    await recorder.pause();
    run(5_000);
    expect(recorder.marker('Paused here')).toEqual({ at_ms: about(1_000), label: 'Paused here' });
    expect(recorder.info().markers).toHaveLength(2);
    expect(session.told.filter((event) => event.type === 'MARKER')[0]?.data).toMatchObject({ at_ms: about(1_000), label: 'Opens the pod' });
    await recorder.stop();
    expect(() => recorder.marker('Too late')).toThrow(expect.objectContaining({ code: 'NOT_RECORDING' }));
  });
});

describe('idle time', () => {
  it('is kept as spans of the recording’s own time, from when the picture last changed', async () => {
    const { page, recorder } = await started();
    run(500);
    page.paint('two');
    run(3_000);
    expect(recorder.info().idle).toEqual([]);
    page.paint('three');
    run(100);
    expect(recorder.info().idle).toEqual([{ start_ms: about(500), end_ms: about(3_500) }]);
  });

  it('is not a moment shorter than two seconds', async () => {
    const { page, recorder } = await started();
    run(1_900);
    page.paint('two');
    run(1_900);
    page.paint('three');
    run(100);
    expect(recorder.info().idle).toEqual([]);
  });

  it('ends with the stretch it is in', async () => {
    const { page, recorder } = await started();
    run(500);
    page.paint('two');
    run(2_500);
    await recorder.pause();
    expect(recorder.info().idle).toEqual([{ start_ms: about(500), end_ms: about(3_000) }]);
  });

  it('never reaches back over a pause into what was recorded before it', async () => {
    const { page, recorder } = await started();
    for (let second = 0; second < 5; second += 1) {
      run(1_000);
      page.paint(`frame ${second}`);
    }
    await recorder.pause();
    run(60_000);
    recorder.resume();
    run(1_000);
    await recorder.stop();
    expect(recorder.info().idle).toEqual([{ start_ms: about(5_000), end_ms: about(6_000) }]);
  });

  it('never begins before the recording did', async () => {
    it_ = await recorderOf();
    run(10_000);
    await it_.recorder.start();
    run(500);
    await it_.recorder.stop();
    expect(it_.recorder.info().idle).toEqual([{ start_ms: 0, end_ms: about(500) }]);
  });
});

describe('pausing', () => {
  it('ends the stretch and starts another, so the pause is not in the video', async () => {
    const { session, tools, recorder } = await started();
    run(1_000);
    await recorder.pause();
    expect(recorder.info()).toMatchObject({ state: 'PAUSED', pause_reason: 'REQUESTED', duration_ms: about(1_000) });
    run(60_000);
    recorder.resume();
    run(500);
    expect(recorder.info()).toMatchObject({ state: 'RECORDING', pause_reason: '', duration_ms: about(1_450), segments: 2 });
    expect(tools.at(0).ended).toBe(1);
    expect(tools.at(1).file).toMatch(/segment-002\.mp4$/);
    expect(tools.at(1).frames).toHaveLength(14);
    expect(session.told.map((event) => event.type)).toEqual(['STARTED', 'PAUSED', 'RESUMED']);
  });

  it('is refused twice, and so is resuming what runs', async () => {
    const { recorder } = await started();
    expect(() => recorder.resume()).toThrow(expect.objectContaining({ code: 'NOT_PAUSED', status: 409 }));
    await recorder.pause();
    await expect(recorder.pause()).rejects.toMatchObject({ code: 'NOT_RECORDING', status: 409 });
  });

  it('cannot be undone while the privacy guard does not answer', async () => {
    const { session, recorder } = await started();
    await recorder.pause();
    session.guard(false);
    expect(() => recorder.resume()).toThrow(expect.objectContaining({ code: 'PRIVACY_GUARD' }));
    expect(recorder.info().state).toBe('PAUSED');
  });

  it('stays paused when the next stretch cannot be opened', async () => {
    const { tools, recorder } = await started();
    await recorder.pause();
    tools.segment.mockImplementationOnce(() => {
      throw new Error('spawn ENOMEM');
    });
    expect(() => recorder.resume()).toThrow('spawn ENOMEM');
    expect(recorder.info().state).toBe('PAUSED');
    recorder.resume();
    expect(recorder.info().state).toBe('RECORDING');
  });
});

describe('discarding', () => {
  it('ends ffmpeg, removes the files, and hears nothing more', async () => {
    const { session, tools, recorder, workDir } = await started();
    run(500);
    await recorder.discard();
    expect(tools.at(0).ended).toBe(1);
    expect(existsSync(path.join(workDir, 'recordings', RECORDING.id))).toBe(false);
    expect(session.guardListeners.size).toBe(0);
    const written = tools.at(0).frames.length;
    run(1_000);
    session.events.add('INTERACTION', 'CLICK', 'HUMAN', { x: 0.5, y: 0.5 });
    expect(tools.at(0).frames).toHaveLength(written);
    expect(recorder.info().interactions).toEqual([]);
  });

  it('removes a finished video too', async () => {
    const { recorder } = await started();
    run(500);
    await recorder.stop();
    expect(await readFile(recorder.file, 'utf8')).toContain('one');
    await recorder.discard();
    expect(existsSync(recorder.file)).toBe(false);
  });
});
