import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { motion } from '@duncit/auth-tokens';
import { SPLASH_TIMING } from '@duncit/utils';

import { useSplashGate } from '../useSplashGate';

type Gate = Parameters<typeof useSplashGate>[0];

const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

const gate = (over: Partial<Gate> = {}) => {
  const onDone = vi.fn();
  const initialProps: Gate = { settled: true, isVideo: false, reduceMotion: false, onDone, ...over };
  const view = renderHook((props: Gate) => useSplashGate(props), { initialProps });
  return { ...view, onDone, initialProps };
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('useSplashGate', () => {
  it('holds a picture for its moment, fades, then reports done', () => {
    const { result, onDone } = gate();
    wait(SPLASH_TIMING.imageHold - 1);
    expect(result.current).toBe(false);
    wait(1);
    expect(result.current).toBe(true);
    expect(onDone).not.toHaveBeenCalled();
    wait(motion.slide);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('holds a video longer than a picture', () => {
    const { result } = gate({ isVideo: true });
    wait(SPLASH_TIMING.imageHold);
    expect(result.current).toBe(false);
    wait(SPLASH_TIMING.videoHold - SPLASH_TIMING.imageHold);
    expect(result.current).toBe(true);
  });

  it('leaves at the longest wait when the art never settles', () => {
    const { result, onDone } = gate({ settled: false });
    wait(SPLASH_TIMING.max - 1);
    expect(result.current).toBe(false);
    wait(1);
    expect(result.current).toBe(true);
    wait(motion.slide);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('counts the hold from when the art settles', () => {
    const { result, rerender, initialProps } = gate({ settled: false });
    wait(1000);
    rerender({ ...initialProps, settled: true });
    wait(SPLASH_TIMING.imageHold - 1);
    expect(result.current).toBe(false);
    wait(1);
    expect(result.current).toBe(true);
  });

  it('skips the fade when motion is reduced', () => {
    const { onDone } = gate({ reduceMotion: true });
    wait(SPLASH_TIMING.imageHold);
    wait(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('reports nothing once unmounted', () => {
    const { unmount, onDone } = gate();
    unmount();
    wait(SPLASH_TIMING.max + motion.slide);
    expect(onDone).not.toHaveBeenCalled();
  });
});
