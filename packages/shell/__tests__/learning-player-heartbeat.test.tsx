/**
 * The watch-time beat: about one every 5 s while a video plays, one on pause,
 * end, speed change and seek, one when the player goes away; a failed beat never
 * touches playback, and the beats stop after five in a row fail.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useLearningHeartbeat, type LearningHeartbeatOptions } from '../src/learning-player/useLearningHeartbeat';
import type { ScriptedAnswer, SentOperation } from './helpers/learningApollo';
import { apolloWrapper, asVideo, dispatch, fakeVideo, quietLogs, type FakeVideo } from './helpers/learningHooks';

const RESULT = { __typename: 'LearningHeartbeatResult', completed: false, watched_pct: 10, position_sec: 5 };
const ANSWERS = {
  ok: { reportLearningHeartbeat: RESULT },
  done: { reportLearningHeartbeat: { ...RESULT, completed: true } },
};

let sent: SentOperation[];

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
/** Every beat the server was sent, in order. */
const beats = () =>
  sent
    .filter((operation) => operation.name === 'ReportLearningHeartbeat')
    .map((operation) => operation.variables.input)
    .filter(isRecord);

interface Setup {
  answer?: ScriptedAnswer;
  video?: FakeVideo;
  props?: Partial<LearningHeartbeatOptions>;
}

const mount = ({ answer = ANSWERS.ok, video = fakeVideo(), props = {} }: Setup = {}) => {
  const initial: LearningHeartbeatOptions = { videoRef: { current: asVideo(video) }, tutorialId: 'l1', language: 'en', ...props };
  const view = renderHook((options: LearningHeartbeatOptions) => useLearningHeartbeat(options), {
    initialProps: initial,
    wrapper: apolloWrapper({ ReportLearningHeartbeat: answer }, sent),
  });
  return { video, initial, ...view };
};

/** Lets `ms` of fake time pass, and every request that starts in it finish. */
const settle = (ms = 0) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

const emit = (target: EventTarget, name: string) =>
  act(async () => {
    dispatch(target, name);
    await vi.advanceTimersByTimeAsync(0);
  });

const startPlaying = (video: FakeVideo) => {
  video.paused = false;
  return emit(video, 'play');
};

const setHidden = (hidden: boolean) => Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });

beforeEach(() => {
  sent = [];
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, 'hidden');
});

describe('useLearningHeartbeat — while it plays', () => {
  it('sends a beat about every 5 s, numbered in order, all under one session', async () => {
    const { video } = mount();
    await startPlaying(video);

    video.currentTime = 5;
    await settle(5000);
    video.currentTime = 10;
    await settle(5000);

    const [first, second] = beats();
    expect(first).toMatchObject({ tutorial_id: 'l1', seq: 1, position_sec: 5, played_sec: 5, wall_sec: 5, speed: 1, muted: false, tab_hidden: false, language: 'en' });
    expect(second).toMatchObject({ tutorial_id: 'l1', seq: 2, position_sec: 10, played_sec: 5, wall_sec: 5 });
    expect(first?.session_id).toEqual(expect.any(String));
    expect(second?.session_id).toBe(first?.session_id);
  });

  it('starts counting at once for a video that is already playing when it mounts', async () => {
    const video = fakeVideo();
    video.paused = false;
    mount({ video });

    video.currentTime = 5;
    await settle(5000);

    expect(beats()).toHaveLength(1);
    expect(beats()[0]).toMatchObject({ played_sec: 5 });
  });

  it('beats at the interval it is given, and leaves the language out when there is none', async () => {
    const { video } = mount({ props: { intervalMs: 1000, language: undefined } });
    await startPlaying(video);

    for (const second of [1, 2, 3]) {
      video.currentTime = second;
      await settle(1000);
    }

    expect(beats()).toHaveLength(3);
    expect(beats()[0]).toMatchObject({ played_sec: 1, wall_sec: 1 });
    expect(beats()[0]).not.toHaveProperty('language');
  });

  it('tells the speed, and a muted or silent video as muted', async () => {
    const { video } = mount();
    await startPlaying(video);
    video.playbackRate = 1.5;
    video.volume = 0;
    video.currentTime = 5;
    await settle(5000);
    video.volume = 1;
    video.muted = true;
    video.currentTime = 10;
    await settle(5000);

    expect(beats()[0]).toMatchObject({ speed: 1.5, muted: true });
    expect(beats()[1]).toMatchObject({ speed: 1.5, muted: true });
  });

  it('says so when the tab was hidden for most of the window, and not after it is shown again', async () => {
    const { video } = mount();
    await startPlaying(video);
    setHidden(true);
    await emit(document, 'visibilitychange');
    video.currentTime = 5;
    await settle(5000);
    setHidden(false);
    await emit(document, 'visibilitychange');
    video.currentTime = 10;
    await settle(5000);

    expect(beats()[0]).toMatchObject({ tab_hidden: true });
    expect(beats()[1]).toMatchObject({ tab_hidden: false });
  });

  it('counts from the moment it mounted in a hidden tab, and a second hide changes nothing', async () => {
    setHidden(true);
    const { video } = mount();
    await startPlaying(video);
    await emit(document, 'visibilitychange');

    video.currentTime = 5;
    await settle(5000);

    expect(beats()[0]).toMatchObject({ tab_hidden: true, wall_sec: 5 });
  });
});

describe('useLearningHeartbeat — pause, end, speed and seek', () => {
  it('sends a beat on pause and stops the clock', async () => {
    const { video } = mount();
    await startPlaying(video);
    video.currentTime = 3;
    video.paused = true;
    await emit(video, 'pause');

    expect(beats()).toHaveLength(1);
    expect(beats()[0]).toMatchObject({ seq: 1, position_sec: 3, played_sec: 3 });

    await settle(20_000);
    await emit(video, 'pause');
    expect(beats()).toHaveLength(1);
  });

  it('sends a beat marked ended at the end, and no more after it', async () => {
    const { video } = mount();
    await startPlaying(video);
    video.currentTime = 12;
    await emit(video, 'ended');

    expect(beats()).toHaveLength(1);
    expect(beats()[0]).toMatchObject({ ended: true, position_sec: 12, played_sec: 12 });

    await settle(15_000);
    expect(beats()).toHaveLength(1);
  });

  it('sends a beat when the speed changes, with the new speed', async () => {
    const { video } = mount();
    await startPlaying(video);
    video.currentTime = 4;
    video.playbackRate = 2;
    await emit(video, 'ratechange');

    expect(beats()).toHaveLength(1);
    expect(beats()[0]).toMatchObject({ speed: 2, position_sec: 4, played_sec: 4 });
  });

  it('closes the window before a seek and carries the seek on the next beat, once', async () => {
    const { video } = mount();
    await startPlaying(video);
    video.currentTime = 5;
    await settle(5000);
    video.currentTime = 7;
    await emit(video, 'timeupdate');
    video.currentTime = 60;
    await emit(video, 'seeking');

    expect(beats()[1]).toMatchObject({ seq: 2, position_sec: 7, played_sec: 2 });
    expect(beats()[1]).not.toHaveProperty('seek_from_sec');

    video.currentTime = 65;
    await settle(5000);
    video.currentTime = 70;
    await settle(5000);

    expect(beats()[2]).toMatchObject({ seq: 3, position_sec: 65, played_sec: 5, seek_from_sec: 7, seek_to_sec: 60 });
    expect(beats()[3]).toMatchObject({ seq: 4, played_sec: 5 });
    expect(beats()[3]).not.toHaveProperty('seek_from_sec');
  });

  it('keeps a seek made while paused and tells it when the player goes away', async () => {
    const { video, unmount } = mount();
    video.currentTime = 30;
    await emit(video, 'seeking');
    await emit(video, 'timeupdate');
    expect(beats()).toHaveLength(0);

    await act(async () => {
      unmount();
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(beats()).toHaveLength(1);
    expect(beats()[0]).toMatchObject({ seq: 1, position_sec: 30, played_sec: 0, seek_from_sec: 0, seek_to_sec: 30 });
  });
});

describe('useLearningHeartbeat — leaving, switching and switching off', () => {
  it('flushes the last window when the player goes away, by the last playhead the video told', async () => {
    const { video, unmount } = mount();
    await startPlaying(video);
    video.currentTime = 3;
    await emit(video, 'timeupdate');
    video.currentTime = 99; // a new source already

    await act(async () => {
      unmount();
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(beats()).toHaveLength(1);
    expect(beats()[0]).toMatchObject({ position_sec: 3, played_sec: 3 });
  });

  it('ignores the answer to the last beat once the player is gone', async () => {
    const onCompleted = vi.fn();
    const { video, unmount } = mount({ answer: ANSWERS.done, props: { onCompleted } });
    await startPlaying(video);
    video.currentTime = 3;
    await emit(video, 'timeupdate');

    await act(async () => {
      unmount();
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(beats()).toHaveLength(1);
    expect(onCompleted).not.toHaveBeenCalled();
  });

  it('sends nothing on leaving a video that is not playing, and stops listening', async () => {
    const { video, unmount } = mount();
    unmount();
    video.paused = false;
    await emit(video, 'play');
    video.currentTime = 5;
    await settle(20_000);

    expect(beats()).toHaveLength(0);
  });

  it('flushes the old video under its own id when the video changes, then carries on under the new one', async () => {
    const { video, initial, rerender } = mount();
    await startPlaying(video);
    video.currentTime = 4;
    await emit(video, 'timeupdate');

    await act(async () => {
      rerender({ ...initial, tutorialId: 'l2' });
      await vi.advanceTimersByTimeAsync(0);
    });
    video.currentTime = 9;
    await settle(5000);

    expect(beats()).toHaveLength(2);
    expect(beats()[0]).toMatchObject({ tutorial_id: 'l1', seq: 1, played_sec: 4 });
    expect(beats()[1]).toMatchObject({ tutorial_id: 'l2', seq: 2, played_sec: 5 });
    expect(beats()[1]?.session_id).toBe(beats()[0]?.session_id);
  });

  it('sends nothing when it is off, and flushes once when it is switched off while playing', async () => {
    const off = mount({ props: { enabled: false } });
    await startPlaying(off.video);
    off.video.currentTime = 5;
    await settle(10_000);
    expect(beats()).toHaveLength(0);
    expect(off.result.current.completed).toBe(false);
    off.unmount();

    const { video, initial, rerender } = mount();
    await startPlaying(video);
    video.currentTime = 4;
    await emit(video, 'timeupdate');
    await act(async () => {
      rerender({ ...initial, enabled: false });
      await vi.advanceTimersByTimeAsync(0);
    });
    await settle(20_000);

    expect(beats()).toHaveLength(1);
  });

  it('does nothing before a <video> is on the page', async () => {
    const { result } = renderHook(() => useLearningHeartbeat({ videoRef: { current: null }, tutorialId: 'l1' }), {
      wrapper: apolloWrapper({ ReportLearningHeartbeat: ANSWERS.ok }, sent),
    });
    await settle(10_000);

    expect(result.current.completed).toBe(false);
    expect(beats()).toHaveLength(0);
  });
});

describe('useLearningHeartbeat — what the server answers', () => {
  it('turns completed when the server says the video is done, and tells the page once; another video starts uncompleted', async () => {
    const onCompleted = vi.fn();
    const { video, result, initial, rerender } = mount({ answer: ANSWERS.done, props: { onCompleted } });
    expect(result.current.completed).toBe(false);
    await startPlaying(video);
    video.currentTime = 5;

    await settle(5000);

    expect(result.current.completed).toBe(true);
    expect(onCompleted).toHaveBeenCalledTimes(1);
    expect(onCompleted).toHaveBeenCalledWith('l1');

    await act(async () => {
      rerender({ ...initial, tutorialId: 'l2' });
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.completed).toBe(false);
  });

  it('keeps the video open as not completed while the server says it is not', async () => {
    const onCompleted = vi.fn();
    const { video, result } = mount({ props: { onCompleted } });
    await startPlaying(video);
    video.currentTime = 5;

    await settle(5000);

    expect(result.current.completed).toBe(false);
    expect(onCompleted).not.toHaveBeenCalled();
  });

  it('shows a video finished before this visit as completed at once, and not once the page stops saying so', () => {
    const { result, initial, rerender } = mount({ props: { alreadyCompleted: true } });
    expect(result.current.completed).toBe(true);

    rerender({ ...initial, alreadyCompleted: false });

    expect(result.current.completed).toBe(false);
  });

  it('logs a failed beat and carries on, and stops sending after five in a row', async () => {
    const { warn } = quietLogs();
    const { video } = mount({ answer: new Error('Server down') });
    await startPlaying(video);

    for (const second of [5, 10, 15, 20, 25, 30, 35]) {
      video.currentTime = second;
      await settle(5000);
    }

    expect(beats()).toHaveLength(5);
    expect(warn).toHaveBeenCalledTimes(5);
    expect(warn).toHaveBeenLastCalledWith('LearningPage', 'heartbeat', { message: expect.stringContaining('Server down'), failures: 5 });
  });

  it('counts only failures in a row: one success starts the count again', async () => {
    quietLogs();
    let calls = 0;
    const { video } = mount({ answer: () => (++calls % 5 === 0 ? ANSWERS.ok : new Error('Flaky')) });
    await startPlaying(video);

    for (let second = 5; second <= 50; second += 5) {
      video.currentTime = second;
      await settle(5000);
    }

    expect(beats()).toHaveLength(10);
  });
});

describe('useLearningHeartbeat — a video already announced', () => {
  it('tells the page once even when every later beat answers completed again', async () => {
    const onCompleted = vi.fn();
    const { video } = mount({ answer: ANSWERS.done, props: { onCompleted } });
    await startPlaying(video);
    video.currentTime = 5;
    await settle(5000);
    video.currentTime = 10;
    await settle(5000);

    expect(beats().length).toBeGreaterThanOrEqual(2);
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });
});
