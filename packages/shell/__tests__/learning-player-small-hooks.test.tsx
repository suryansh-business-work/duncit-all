/**
 * The small hooks behind the Learning player: the A-B loop, the stats overlay's
 * numbers, and the viewer's saved settings.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { DEFAULT_PREFS, LEARNING_PREFS_KEY } from '../src/learning-player/learningPrefs';
import { useLearningAbLoop } from '../src/learning-player/useLearningAbLoop';
import { useLearningPrefs } from '../src/learning-player/useLearningPrefs';
import { readStats, useLearningStats } from '../src/learning-player/useLearningStats';
import { asVideo, quietLogs, timeRanges } from './helpers/learningHooks';

describe('useLearningAbLoop', () => {
  const mount = (position: number) => {
    const seek = vi.fn();
    const view = renderHook((props: { position: number }) => useLearningAbLoop({ position: props.position, seek }), { initialProps: { position } });
    return { seek, ...view };
  };

  it('marks A, then B, and jumps back to A each time the playhead reaches B', () => {
    const { result, rerender, seek } = mount(10);
    expect(result.current.active).toBe(false);

    act(() => result.current.setPoint('a'));
    expect(result.current.loop).toEqual({ a: 10, b: null });
    expect(result.current.active).toBe(false);
    expect(seek).not.toHaveBeenCalled();

    rerender({ position: 18 });
    act(() => result.current.setPoint('b'));
    expect(result.current.loop).toEqual({ a: 10, b: 18 });
    expect(result.current.active).toBe(true);
    expect(seek).toHaveBeenCalledTimes(1);
    expect(seek).toHaveBeenLastCalledWith(10);

    rerender({ position: 12 });
    expect(seek).toHaveBeenCalledTimes(1);

    rerender({ position: 18.5 });
    expect(seek).toHaveBeenCalledTimes(2);
    expect(seek).toHaveBeenLastCalledWith(10);
  });

  it('clears the loop, and the playhead then runs on past B', () => {
    const { result, rerender, seek } = mount(10);
    act(() => result.current.setPoint('a'));
    rerender({ position: 18 });
    act(() => result.current.setPoint('b'));
    seek.mockClear();

    act(() => result.current.clear());
    rerender({ position: 30 });

    expect(result.current.loop).toEqual({ a: null, b: null });
    expect(result.current.active).toBe(false);
    expect(seek).not.toHaveBeenCalled();
  });

  it('starts a new loop at B when B is set too close to A, and drops B when A is set past it', () => {
    const { result, rerender } = mount(10);
    act(() => result.current.setPoint('a'));
    rerender({ position: 10.2 });
    act(() => result.current.setPoint('b'));
    expect(result.current.loop).toEqual({ a: 10.2, b: null });

    rerender({ position: 18 });
    act(() => result.current.setPoint('b'));
    expect(result.current.loop).toEqual({ a: 10.2, b: 18 });

    rerender({ position: 25 });
    act(() => result.current.setPoint('a'));
    expect(result.current.loop).toEqual({ a: 25, b: null });
  });
});

describe('readStats and useLearningStats', () => {
  const picture = (over: object = {}) =>
    asVideo({
      currentTime: 10,
      videoWidth: 1280,
      videoHeight: 720,
      buffered: timeRanges([[0, 30]]),
      getVideoPlaybackQuality: () => ({ droppedVideoFrames: 3, totalVideoFrames: 100 }),
      ...over,
    });

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads the size, the frames and how far ahead the video is loaded', () => {
    expect(readStats(picture())).toEqual({ resolution: '1280 × 720', droppedFrames: 3, totalFrames: 100, bufferAhead: 20 });
  });

  it('rounds the buffer to a tenth of a second', () => {
    expect(readStats(picture({ currentTime: 10.04 })).bufferAhead).toBe(20);
    expect(readStats(picture({ currentTime: 10.06 })).bufferAhead).toBe(19.9);
  });

  it('reads nothing but zeros before there is a picture, a quality report or a loaded stretch', () => {
    const bare = asVideo({ currentTime: 12, videoWidth: 0, videoHeight: 0, buffered: timeRanges([[0, 5]]) });

    expect(readStats(bare)).toEqual({ resolution: '', droppedFrames: 0, totalFrames: 0, bufferAhead: 0 });
  });

  it('shows nothing and runs nothing while the overlay is closed', () => {
    const ref = { current: picture() };
    const { result } = renderHook(() => useLearningStats(ref, false));

    expect(result.current).toEqual({ resolution: '', droppedFrames: 0, totalFrames: 0, bufferAhead: 0 });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('reads at once when the overlay opens, then every second, and stops when it closes', () => {
    const element = picture();
    const ref = { current: element };
    const { result, rerender } = renderHook((props: { open: boolean }) => useLearningStats(ref, props.open), { initialProps: { open: true } });
    expect(result.current.bufferAhead).toBe(20);

    Object.assign(element, { currentTime: 25 });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.bufferAhead).toBe(5);

    rerender({ open: false });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('has nothing to read before a <video> is on the page', () => {
    const ref = { current: null };
    const { result } = renderHook(() => useLearningStats(ref, true));

    expect(result.current.resolution).toBe('');
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('useLearningPrefs', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts from the defaults and writes nothing until something changes', () => {
    const { result } = renderHook(() => useLearningPrefs());

    expect(result.current.prefs).toEqual(DEFAULT_PREFS);
    expect(localStorage.getItem(LEARNING_PREFS_KEY)).toBeNull();
  });

  it('reads what the viewer saved, and falls back to the default for anything wrong', () => {
    localStorage.setItem(
      LEARNING_PREFS_KEY,
      JSON.stringify({ volume: 2, rate: 1.5, muted: true, quality: '720p', language: 'hi', captions: 'off', theater: true, autoplayNext: 'yes' }),
    );

    const { result } = renderHook(() => useLearningPrefs());

    expect(result.current.prefs).toMatchObject({ volume: 2, rate: 1.5, muted: true, quality: '720p', language: 'hi', captions: 'off', theater: true });
    expect(result.current.prefs.autoplayNext).toBe(DEFAULT_PREFS.autoplayNext);
  });

  it('merges each change into the settings and saves the whole set', () => {
    const { result } = renderHook(() => useLearningPrefs());

    act(() => result.current.update({ rate: 2 }));
    act(() => result.current.update({ muted: true }));

    expect(result.current.prefs).toEqual({ ...DEFAULT_PREFS, rate: 2, muted: true });
    expect(JSON.parse(localStorage.getItem(LEARNING_PREFS_KEY) ?? '{}')).toMatchObject({ rate: 2, muted: true, volume: 1, quality: 'auto' });
  });

  it('keeps the settings of this visit when the browser will not store them, and logs it', () => {
    const { debug } = quietLogs();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Storage is full');
    });
    const { result } = renderHook(() => useLearningPrefs());

    act(() => result.current.update({ volume: 0.5 }));

    expect(result.current.prefs.volume).toBe(0.5);
    expect(debug).toHaveBeenCalledWith('LearningPage', 'prefsWrite', { message: 'Storage is full' });
  });

  it('starts from the defaults, and logs it, when what was saved cannot be read', () => {
    const { debug } = quietLogs();
    localStorage.setItem(LEARNING_PREFS_KEY, '{not json');

    const { result } = renderHook(() => useLearningPrefs());

    expect(result.current.prefs).toEqual(DEFAULT_PREFS);
    expect(debug).toHaveBeenCalledWith('LearningPage', 'prefsRead', { message: expect.any(String) });
  });
});
