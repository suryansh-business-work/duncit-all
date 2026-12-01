import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { about, recorderOf, type Subject } from '../helpers/recording.ts';

const run = (ms: number): void => {
  vi.advanceTimersByTime(ms);
};

let it_: Subject;

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date('2026-12-01T10:00:00Z') });
  it_ = await recorderOf();
  await it_.recorder.start();
  run(1_000);
});

afterEach(async () => {
  await it_.recorder.discard();
  vi.useRealTimers();
});

const state = () => it_.recorder.info().state;
/** The recording paused itself, and has finished doing so. */
const paused = (): Promise<void> => vi.waitFor(() => expect(it_.session.told.map((event) => event.type)).toContain('PAUSED'));

describe('losing the privacy guard', () => {
  it('freezes the last safe frame while it is short', () => {
    const { session, page, tools, recorder } = it_;
    session.guard(false);
    page.paint('a password on screen');
    run(2_500);
    expect(state()).toBe('RECORDING');
    session.guard(true);
    page.paint('masked');
    run(500);
    const { frames } = tools.at(0);
    expect(new Set(frames)).toEqual(new Set(['one', 'masked']));
    expect(recorder.info()).toMatchObject({ state: 'RECORDING', segments: 1, duration_ms: about(3_950) });
  });

  it('counts from when it was lost, not from each time it was asked again', () => {
    const { session } = it_;
    session.guard(false);
    run(2_000);
    session.guard(false);
    run(1_100);
    expect(state()).toBe('PAUSED');
  });

  it('starts counting again once it has answered', () => {
    const { session } = it_;
    session.guard(false);
    run(2_500);
    session.guard(true);
    run(100);
    session.guard(false);
    run(2_500);
    expect(state()).toBe('RECORDING');
  });

  it('pauses the recording when it is long, and the video holds none of it', async () => {
    const { session, tools } = it_;
    session.guard(false);
    run(3_100);
    await paused();
    expect(it_.recorder.info()).toMatchObject({ state: 'PAUSED', pause_reason: 'PRIVACY_GUARD' });
    const written = tools.at(0).frames.length;
    run(10_000);
    expect(tools.at(0).frames).toHaveLength(written);
    expect(tools.segments).toHaveLength(1);
  });

  it('resumes by itself when the guard is back, once', async () => {
    const { session, page, tools } = it_;
    session.guard(false);
    run(3_100);
    await paused();
    session.guard(false);
    expect(state()).toBe('PAUSED');
    session.guard(true);
    expect(state()).toBe('RECORDING');
    page.paint('masked');
    run(500);
    expect(tools.segments).toHaveLength(2);
    expect(new Set(tools.at(1).frames.slice(2))).toEqual(new Set(['masked']));
    session.guard(true);
    expect(tools.segments).toHaveLength(2);
  });

  it('resumes when the guard came back while the stretch was still being closed', async () => {
    const { session, tools } = it_;
    const ffmpeg = Promise.withResolvers<void>();
    tools.at(0).closing = ffmpeg.promise;
    session.guard(false);
    run(3_100);
    expect(state()).toBe('PAUSED');
    session.guard(true);
    ffmpeg.resolve();
    await vi.waitFor(() => expect(state()).toBe('RECORDING'));
    expect(tools.segments).toHaveLength(2);
  });

  it('leaves it to whoever resumed it first', async () => {
    const { session, recorder, tools } = it_;
    session.guard(false);
    run(3_100);
    await paused();
    session.guarded = true;
    recorder.resume();
    expect(state()).toBe('RECORDING');
    session.guard(true);
    expect(tools.segments).toHaveLength(2);
  });

  it('leaves paused what was paused again by hand', async () => {
    const { session, recorder } = it_;
    session.guard(false);
    run(3_100);
    await paused();
    session.guarded = true;
    recorder.resume();
    await recorder.pause('REQUESTED');
    session.guard(true);
    expect(recorder.info()).toMatchObject({ state: 'PAUSED', pause_reason: 'REQUESTED' });
  });

  it('does not bring back a recording that was stopped meanwhile', async () => {
    const { session, recorder } = it_;
    session.guard(false);
    run(3_100);
    await paused();
    expect(await recorder.stop()).toMatchObject({ state: 'READY' });
    session.guard(true);
    expect(state()).toBe('READY');
    expect(session.guardListeners.size).toBe(0);
  });

  it('stays paused, without taking the worker down, when the next stretch cannot be opened', async () => {
    const { session, tools } = it_;
    const ffmpeg = Promise.withResolvers<void>();
    tools.at(0).closing = ffmpeg.promise;
    tools.segment.mockImplementationOnce(() => {
      throw new Error('spawn ENOMEM');
    });
    session.guard(false);
    run(3_100);
    session.guard(true);
    ffmpeg.resolve();
    await paused();
    await vi.waitFor(() => expect(tools.segment).toHaveBeenCalledTimes(2));
    expect(it_.recorder.info()).toMatchObject({ state: 'PAUSED', pause_reason: 'PRIVACY_GUARD' });
  });
});
