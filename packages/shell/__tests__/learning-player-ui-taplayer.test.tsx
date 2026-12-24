/**
 * Everything a click or a finger does on the picture: play / pause, the double
 * click and double tap, skipping ten seconds from the edges, and the brief mark.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import LearningTapLayer from '../src/learning-player/LearningTapLayer';
import { FLASH_MS, TAP_SLOP_PX, TAP_WINDOW_MS } from '../src/learning-player/learningTap';

const LEFT = 30;
const MIDDLE = 150;
const RIGHT = 270;
const WIDTH = 300;

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const wait = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

function mount(over: { playing?: boolean } = {}) {
  const handlers = { onToggle: vi.fn(), onSeekBy: vi.fn(), onFullscreen: vi.fn(), onWake: vi.fn() };
  const view = render(<LearningTapLayer playing={over.playing ?? false} {...handlers} />);
  const layer = screen.getByTestId('learning-tap-layer');
  // jsdom has no layout: the picture is 300 px wide, so the thirds are 0-100, 100-200 and 200-300.
  layer.getBoundingClientRect = () => ({ left: 0, top: 0, right: WIDTH, bottom: 200, width: WIDTH, height: 200, x: 0, y: 0, toJSON: () => ({}) });
  return { ...view, ...handlers, layer };
}

/** A finger down and up at one point; false when the tap's own click was suppressed. */
const tap = (layer: HTMLElement, x: number, y = 20) => {
  fireEvent.touchStart(layer, { touches: [{ clientX: x, clientY: y }] });
  return fireEvent.touchEnd(layer, { changedTouches: [{ clientX: x, clientY: y }] });
};

const flash = () => screen.queryByTestId('learning-tap-flash');

describe('LearningTapLayer - a mouse', () => {
  it('plays or pauses on a click, wakes the controls and flashes what happened', () => {
    const { layer, onToggle, onWake } = mount({ playing: false });
    fireEvent.click(layer, { detail: 1 });
    expect(onWake).toHaveBeenCalledTimes(1);
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(flash()).toHaveAttribute('data-kind', 'play');
  });

  it('flashes the pause mark when the video was playing', () => {
    const { layer, onToggle } = mount({ playing: true });
    fireEvent.click(layer, { detail: 1 });
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(flash()).toHaveAttribute('data-kind', 'pause');
  });

  it('goes full screen on a double click, after putting the first click\'s toggle back', () => {
    const { layer, onToggle, onFullscreen, onWake } = mount();
    fireEvent.click(layer, { detail: 1 });
    fireEvent.click(layer, { detail: 2 });
    expect(onToggle).toHaveBeenCalledTimes(2);
    expect(onFullscreen).toHaveBeenCalledTimes(1);
    expect(onWake).toHaveBeenCalledTimes(2);
    expect(flash()).toHaveAttribute('data-kind', 'fullscreen');
  });

  it('only wakes the controls for a third click in a row', () => {
    const { layer, onToggle, onFullscreen, onWake } = mount();
    fireEvent.click(layer, { detail: 3 });
    expect(onWake).toHaveBeenCalledTimes(1);
    expect(onToggle).not.toHaveBeenCalled();
    expect(onFullscreen).not.toHaveBeenCalled();
    expect(flash()).not.toBeInTheDocument();
  });

  it('takes the mark away after a moment', () => {
    const { layer } = mount();
    fireEvent.click(layer, { detail: 1 });
    wait(FLASH_MS - 1);
    expect(flash()).toBeInTheDocument();
    wait(1);
    expect(flash()).not.toBeInTheDocument();
  });

  it('restarts the mark, as a fresh one, when another click comes while it shows', () => {
    const { layer } = mount();
    fireEvent.click(layer, { detail: 1 });
    const first = flash();
    wait(400);

    fireEvent.click(layer, { detail: 1 });
    const second = flash();
    expect(second).not.toBe(first);
    expect(vi.getTimerCount()).toBe(1);

    wait(400);
    expect(flash()).toBeInTheDocument();
    wait(FLASH_MS - 400);
    expect(flash()).not.toBeInTheDocument();
  });
});

describe('LearningTapLayer - a finger', () => {
  it('waits out the double-tap window before a single tap plays or pauses', () => {
    const { layer, onToggle, onWake } = mount();
    const unsuppressed = tap(layer, MIDDLE);
    expect(onWake).toHaveBeenCalledTimes(1);
    // The browser's own click after the tap is suppressed.
    expect(unsuppressed).toBe(false);
    wait(TAP_WINDOW_MS - 1);
    expect(onToggle).not.toHaveBeenCalled();

    wait(1);
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(flash()).toHaveAttribute('data-kind', 'play');
  });

  it('flashes pause for a tap on a video that is playing', () => {
    const { layer, onToggle } = mount({ playing: true });
    tap(layer, MIDDLE);
    wait(TAP_WINDOW_MS);
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(flash()).toHaveAttribute('data-kind', 'pause');
  });

  it('goes back ten seconds on a double tap on the left third, without toggling', () => {
    const { layer, onSeekBy, onToggle, onWake } = mount();
    tap(layer, LEFT);
    wait(100);
    tap(layer, LEFT);
    expect(onSeekBy).toHaveBeenCalledTimes(1);
    expect(onSeekBy).toHaveBeenCalledWith(-10);
    expect(flash()).toHaveAttribute('data-kind', 'back');
    expect(onWake).toHaveBeenCalledTimes(2);

    wait(1000);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('goes forward ten seconds on a double tap on the right third', () => {
    const { layer, onSeekBy, onToggle } = mount();
    tap(layer, RIGHT);
    wait(100);
    tap(layer, RIGHT);
    expect(onSeekBy).toHaveBeenCalledWith(10);
    expect(flash()).toHaveAttribute('data-kind', 'forward');

    wait(1000);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('goes full screen on a double tap in the middle, and counts the next tap as a first one', () => {
    const { layer, onFullscreen, onSeekBy, onToggle } = mount();
    tap(layer, MIDDLE);
    wait(100);
    tap(layer, MIDDLE);
    expect(onFullscreen).toHaveBeenCalledTimes(1);
    expect(onSeekBy).not.toHaveBeenCalled();
    expect(flash()).toHaveAttribute('data-kind', 'fullscreen');

    wait(100);
    tap(layer, MIDDLE);
    expect(onFullscreen).toHaveBeenCalledTimes(1);
    wait(TAP_WINDOW_MS);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('keeps skipping on every further tap in a row', () => {
    const { layer, onSeekBy, onToggle } = mount();
    tap(layer, LEFT);
    wait(100);
    tap(layer, LEFT);
    wait(100);
    tap(layer, LEFT);
    expect(onSeekBy.mock.calls).toEqual([[-10], [-10]]);

    wait(1000);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('counts a tap in another third as a tap of its own, and lets the earlier one count', () => {
    const { layer, onToggle, onSeekBy } = mount();
    tap(layer, LEFT);
    wait(100);
    tap(layer, RIGHT);
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onSeekBy).not.toHaveBeenCalled();

    wait(TAP_WINDOW_MS);
    expect(onToggle).toHaveBeenCalledTimes(2);
    expect(onSeekBy).not.toHaveBeenCalled();
  });

  it('counts a second tap that comes after the window as a new first tap', () => {
    const { layer, onToggle, onSeekBy, onFullscreen } = mount();
    tap(layer, MIDDLE);
    wait(TAP_WINDOW_MS);
    expect(onToggle).toHaveBeenCalledTimes(1);

    wait(50);
    tap(layer, MIDDLE);
    wait(TAP_WINDOW_MS);
    expect(onToggle).toHaveBeenCalledTimes(2);
    expect(onSeekBy).not.toHaveBeenCalled();
    expect(onFullscreen).not.toHaveBeenCalled();
  });

  it('takes the mark away after a moment', () => {
    const { layer } = mount();
    tap(layer, LEFT);
    wait(100);
    tap(layer, LEFT);
    expect(flash()).toBeInTheDocument();
    wait(FLASH_MS);
    expect(flash()).not.toBeInTheDocument();
  });
});

describe('LearningTapLayer - a finger that is scrolling', () => {
  const swipe = (layer: HTMLElement, from: { x: number; y: number }, to: { x: number; y: number }) => {
    fireEvent.touchStart(layer, { touches: [{ clientX: from.x, clientY: from.y }] });
    return fireEvent.touchEnd(layer, { changedTouches: [{ clientX: to.x, clientY: to.y }] });
  };

  it('is not a tap: nothing wakes, plays or is held back', () => {
    const { layer, onWake, onToggle } = mount();
    const unsuppressed = swipe(layer, { x: 10, y: 10 }, { x: 10, y: 60 });
    expect(unsuppressed).toBe(true);
    expect(onWake).not.toHaveBeenCalled();

    wait(1000);
    expect(onToggle).not.toHaveBeenCalled();
    expect(flash()).not.toBeInTheDocument();
  });

  it('is still a tap when the finger moved no further than the slop', () => {
    const { layer, onWake, onToggle } = mount();
    swipe(layer, { x: 10, y: 10 }, { x: 10 + TAP_SLOP_PX, y: 10 });
    expect(onWake).toHaveBeenCalledTimes(1);
    wait(TAP_WINDOW_MS);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('is a scroll one pixel past the slop', () => {
    const { layer, onWake } = mount();
    swipe(layer, { x: 10, y: 10 }, { x: 11 + TAP_SLOP_PX, y: 10 });
    expect(onWake).not.toHaveBeenCalled();
  });

  it('counts a lift with no recorded touch-down as a tap', () => {
    const { layer, onWake, onToggle } = mount();
    fireEvent.touchStart(layer, { touches: [] });
    fireEvent.touchEnd(layer, { changedTouches: [{ clientX: MIDDLE, clientY: 20 }] });
    expect(onWake).toHaveBeenCalledTimes(1);
    wait(TAP_WINDOW_MS);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('ignores a lift that carries no touch at all', () => {
    const { layer, onWake } = mount();
    const unsuppressed = fireEvent.touchEnd(layer, { changedTouches: [] });
    expect(unsuppressed).toBe(true);
    expect(onWake).not.toHaveBeenCalled();
  });
});

describe('LearningTapLayer - going away', () => {
  it('clears its timers, so nothing plays or flashes after it is gone', () => {
    const { layer, unmount, onToggle } = mount();
    fireEvent.click(layer, { detail: 1 });
    tap(layer, LEFT);
    expect(vi.getTimerCount()).toBe(2);

    unmount();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(5000);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
