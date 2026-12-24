/**
 * The player's clocks: the sleep timer, the short message over the video, and
 * the controls that hide while a video plays and wake on any movement.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { CONTROLS_IDLE_MS, useLearningIdleControls } from '../src/learning-player/useLearningIdleControls';
import { useLearningSleepTimer } from '../src/learning-player/useLearningSleepTimer';
import { TOAST_MS, useLearningToast } from '../src/learning-player/useLearningToast';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
});

afterEach(() => {
  vi.useRealTimers();
});

const pass = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

describe('useLearningSleepTimer', () => {
  const mount = () => {
    const onElapsed = vi.fn();
    const view = renderHook((props: { fire: () => void }) => useLearningSleepTimer(props.fire), { initialProps: { fire: onElapsed } });
    return { onElapsed, ...view };
  };

  it('counts a chosen number of minutes down by the second, then fires once and switches off', () => {
    const { result, onElapsed } = mount();
    expect(result.current.mode).toBe('off');

    act(() => result.current.choose(5));
    expect(result.current.mode).toBe(5);
    expect(result.current.remainingSec).toBe(300);

    pass(1000);
    expect(result.current.remainingSec).toBe(299);

    pass(298_000);
    expect(result.current.remainingSec).toBe(1);
    expect(onElapsed).not.toHaveBeenCalled();

    pass(1000);
    expect(onElapsed).toHaveBeenCalledTimes(1);
    expect(result.current.mode).toBe('off');
    expect(result.current.remainingSec).toBe(0);

    pass(600_000);
    expect(onElapsed).toHaveBeenCalledTimes(1);
  });

  it('calls the newest callback it was given when the time is up', () => {
    const { result, rerender, onElapsed } = mount();
    const newer = vi.fn();
    act(() => result.current.choose(5));

    rerender({ fire: newer });
    pass(300_000);

    expect(newer).toHaveBeenCalledTimes(1);
    expect(onElapsed).not.toHaveBeenCalled();
  });

  it('starts the count again when another length is chosen, and stops it when it is switched off', () => {
    const { result, onElapsed } = mount();
    act(() => result.current.choose(5));
    pass(120_000);

    act(() => result.current.choose(10));
    expect(result.current.remainingSec).toBe(600);
    pass(599_000);
    expect(onElapsed).not.toHaveBeenCalled();
    pass(1000);
    expect(onElapsed).toHaveBeenCalledTimes(1);

    act(() => result.current.choose(15));
    act(() => result.current.choose('off'));
    expect(result.current.remainingSec).toBe(0);
    pass(1_200_000);
    expect(onElapsed).toHaveBeenCalledTimes(1);
  });

  it('waits for the end of the video in "end" mode, and is spent when the video ends', () => {
    const { result, onElapsed } = mount();
    act(() => result.current.choose('end'));
    expect(result.current.mode).toBe('end');
    expect(result.current.remainingSec).toBe(0);
    pass(3_600_000);
    expect(onElapsed).not.toHaveBeenCalled();

    let spent = false;
    act(() => {
      spent = result.current.spentAtEnd();
    });
    expect(spent).toBe(true);
    expect(result.current.mode).toBe('off');

    act(() => {
      spent = result.current.spentAtEnd();
    });
    expect(spent).toBe(false);
  });

  it('is not spent by a video that ends while it is off or counting minutes', () => {
    const { result } = mount();
    let spent = true;
    act(() => {
      spent = result.current.spentAtEnd();
    });
    expect(spent).toBe(false);

    act(() => result.current.choose(5));
    act(() => {
      spent = result.current.spentAtEnd();
    });
    expect(spent).toBe(false);
    expect(result.current.mode).toBe(5);
  });
});

describe('useLearningToast', () => {
  it('shows one message and clears it after a few seconds', () => {
    const { result } = renderHook(() => useLearningToast());
    expect(result.current.message).toBeNull();

    act(() => result.current.show('Picture saved.'));
    expect(result.current.message).toEqual({ text: 'Picture saved.' });

    pass(TOAST_MS - 1);
    expect(result.current.message?.text).toBe('Picture saved.');
    pass(1);
    expect(result.current.message).toBeNull();
  });

  it('replaces the message with a newer one and restarts the wait', () => {
    const { result } = renderHook(() => useLearningToast());
    act(() => result.current.show('First'));
    pass(3000);

    act(() => result.current.show('Second'));
    pass(TOAST_MS - 1);
    expect(result.current.message?.text).toBe('Second');
    pass(1);
    expect(result.current.message).toBeNull();
  });

  it('carries one action button', () => {
    const { result } = renderHook(() => useLearningToast());
    const run = vi.fn();

    act(() => result.current.show('Continuing from 0:40', { label: 'Start over', run }));
    act(() => result.current.message?.action?.run());

    expect(result.current.message?.action?.label).toBe('Start over');
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('is cleared at once by dismiss, which also cancels the wait', () => {
    const { result } = renderHook(() => useLearningToast());
    act(() => result.current.show('Gone soon'));

    act(() => result.current.dismiss());

    expect(result.current.message).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('can be dismissed with nothing showing', () => {
    const { result } = renderHook(() => useLearningToast());

    act(() => result.current.dismiss());

    expect(result.current.message).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cancels its wait when it goes away', () => {
    const { result, unmount } = renderHook(() => useLearningToast());
    act(() => result.current.show('Still here'));
    expect(vi.getTimerCount()).toBe(1);

    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('useLearningIdleControls', () => {
  type State = { playing: boolean; pinned: boolean };
  const mount = (initial: State) =>
    renderHook((props: State) => useLearningIdleControls(props.playing, props.pinned), { initialProps: initial });

  it('always shows the controls while the video is paused', () => {
    const { result } = mount({ playing: false, pinned: false });
    pass(CONTROLS_IDLE_MS * 4);

    expect(result.current.visible).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('hides the controls after a quiet moment of playing', () => {
    const { result } = mount({ playing: true, pinned: false });
    expect(result.current.visible).toBe(true);

    pass(CONTROLS_IDLE_MS - 1);
    expect(result.current.visible).toBe(true);
    pass(1);
    expect(result.current.visible).toBe(false);
  });

  it('shows them again on any movement, and waits again before hiding', () => {
    const { result } = mount({ playing: true, pinned: false });
    pass(CONTROLS_IDLE_MS);
    expect(result.current.visible).toBe(false);

    act(() => result.current.wake());
    expect(result.current.visible).toBe(true);

    pass(CONTROLS_IDLE_MS - 1);
    expect(result.current.visible).toBe(true);
    pass(1);
    expect(result.current.visible).toBe(false);
  });

  it('keeps them while a menu is open or a control has focus, and starts the wait when that ends', () => {
    const { result, rerender } = mount({ playing: true, pinned: true });
    pass(CONTROLS_IDLE_MS * 4);
    expect(result.current.visible).toBe(true);
    expect(vi.getTimerCount()).toBe(0);

    rerender({ playing: true, pinned: false });
    pass(CONTROLS_IDLE_MS);

    expect(result.current.visible).toBe(false);
  });

  it('shows them again when the video pauses', () => {
    const { result, rerender } = mount({ playing: true, pinned: false });
    pass(CONTROLS_IDLE_MS);
    expect(result.current.visible).toBe(false);

    rerender({ playing: false, pinned: false });

    expect(result.current.visible).toBe(true);
  });

  it('cancels the hide when it goes away', () => {
    const { unmount } = mount({ playing: true, pinned: false });
    expect(vi.getTimerCount()).toBe(1);

    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });
});
