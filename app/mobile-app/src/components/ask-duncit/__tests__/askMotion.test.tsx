import { Animated } from 'react-native';
import { renderHook } from '@testing-library/react-native';

import {
  DOT_BEAT_MS,
  DOT_HOP_MS,
  RISE_MS,
  useDotHop,
  useRiseIn,
} from '@/components/ask-duncit/askMotion';
import { useReduceMotion } from '@/hooks/useReduceMotion';

jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: jest.fn(() => false) }));

const reduceMotion = jest.mocked(useReduceMotion);

/** An animated value as the screen would draw it now. */
const now = (value: unknown) => Number(JSON.stringify(value));
/** How far above its place a view is drawn now. */
const lift = (style: { transform: { translateY: unknown }[] }) =>
  now(style.transform[0]?.translateY);

/**
 * The native driver runs these animations off the JS thread, so a test cannot
 * watch the frames. It watches what the hooks ask Animated to run instead, and
 * a timing "runs" by jumping its value to the end.
 */
function watchAnimated() {
  const start = jest.fn();
  const stop = jest.fn();
  const timing = jest.spyOn(Animated, 'timing').mockImplementation((value, config) => {
    const run = {
      start: () => {
        start();
        (value as Animated.Value).setValue(config.toValue as number);
      },
      stop,
      reset: jest.fn(),
    };
    return run;
  });
  const delay = jest.spyOn(Animated, 'delay');
  const loop = jest
    .spyOn(Animated, 'loop')
    .mockImplementation(() => ({ start, stop, reset: jest.fn() }));
  return { start, stop, timing, delay, loop };
}

describe('Ask Duncit motion', () => {
  beforeEach(() => reduceMotion.mockReturnValue(false));
  afterEach(() => jest.restoreAllMocks());

  it('rises a bubble in from below, faded, to its place, once, on the native driver', () => {
    const watch = watchAnimated();
    const { result, unmount } = renderHook(() => useRiseIn());
    expect(watch.timing).toHaveBeenCalledTimes(1);
    expect(watch.timing.mock.calls[0]?.[1]).toMatchObject({
      toValue: 1,
      duration: RISE_MS,
      useNativeDriver: true,
    });
    expect(now(result.current.opacity)).toBe(1);
    expect(lift(result.current)).toBe(0);
    unmount();
    expect(watch.stop).toHaveBeenCalled();
  });

  it('starts a bubble faded and below its place', () => {
    jest
      .spyOn(Animated, 'timing')
      .mockReturnValue({ start: jest.fn(), stop: jest.fn(), reset: jest.fn() });
    const { result } = renderHook(() => useRiseIn());
    expect(now(result.current.opacity)).toBe(0);
    expect(lift(result.current)).toBe(12);
  });

  it('shows a bubble in place at once, with nothing animated, for someone who asked for less motion', () => {
    reduceMotion.mockReturnValue(true);
    const watch = watchAnimated();
    const { result } = renderHook(() => useRiseIn());
    expect(watch.timing).not.toHaveBeenCalled();
    expect(now(result.current.opacity)).toBe(1);
    expect(lift(result.current)).toBe(0);
  });

  it('loops a dot up and back down, waiting its turn so the three take turns', () => {
    const watch = watchAnimated();
    const { result } = renderHook(() => useDotHop(2));
    expect(watch.loop).toHaveBeenCalledTimes(1);
    expect(watch.start).toHaveBeenCalled();
    const hops = watch.timing.mock.calls.map(([, config]) => config);
    expect(hops.map((config) => config.toValue)).toEqual([1, 0]);
    expect(
      hops.every((config) => config.useNativeDriver && config.duration === DOT_HOP_MS / 4),
    ).toBe(true);
    // Waits two beats before its hop, and the rest of the round after it.
    const waits = watch.delay.mock.calls.map(([ms]) => ms);
    expect(waits).toEqual([2 * DOT_BEAT_MS, DOT_HOP_MS / 2 - 2 * DOT_BEAT_MS]);
    expect(waits.reduce((sum, ms) => sum + ms, 2 * (DOT_HOP_MS / 4))).toBe(DOT_HOP_MS);
    expect(now(result.current.opacity)).toBeCloseTo(0.4);
    expect(lift(result.current)).toBe(0);
  });

  it('stops a dot and settles it when it goes away', () => {
    const watch = watchAnimated();
    const { result, unmount } = renderHook(() => useDotHop(0));
    const opacity = result.current.opacity;
    unmount();
    expect(watch.stop).toHaveBeenCalled();
    expect(now(opacity)).toBeCloseTo(0.4);
  });

  it('keeps dots still and fully visible for someone who asked for less motion', () => {
    reduceMotion.mockReturnValue(true);
    const watch = watchAnimated();
    const { result } = renderHook(() => useDotHop(1));
    expect(watch.loop).not.toHaveBeenCalled();
    expect(now(result.current.opacity)).toBe(1);
  });
});
