import { afterEach, describe, expect, it, vi } from 'vitest';
import { createScrollTracker, depthOf, type ScrollEvent } from '../../../src/analytics/clickstream/scroll';
import { createVisibilityTracker, type VisibilityEvent } from '../../../src/analytics/clickstream/visibility';

function manualTimers() {
  const pending = new Map<number, () => void>();
  let next = 0;
  return {
    setTimer: (run: () => void) => {
      next += 1;
      pending.set(next, run);
      return next;
    },
    clearTimer: (handle: unknown) => {
      pending.delete(handle as number);
    },
    fireAll: () => {
      const runs = [...pending.values()];
      pending.clear();
      runs.forEach((run) => run());
    },
    count: () => pending.size,
  };
}

describe('createVisibilityTracker', () => {
  it('sends an impression when half of it shows, viewed after a second in view, hidden with the exposure', () => {
    let clock = 0;
    const events: VisibilityEvent[] = [];
    const timers = manualTimers();
    const tracker = createVisibilityTracker({ emit: (event) => events.push(event), now: () => clock, ...timers });
    tracker.update('pod-1', 30);
    expect(events).toEqual([]);
    tracker.update('pod-1', 60);
    tracker.update('pod-1', 90);
    expect(events).toEqual([{ name: 'element_impression', id: 'pod-1', visibility_pct: 60, exposure_ms: null }]);
    timers.fireAll();
    expect(events[1]).toEqual({ name: 'element_viewed', id: 'pod-1', visibility_pct: 90, exposure_ms: 1_000 });
    clock = 2_500;
    tracker.update('pod-1', 10);
    expect(events[2]).toEqual({ name: 'element_hidden', id: 'pod-1', visibility_pct: 90, exposure_ms: 2_500 });
    expect(tracker.showingCount()).toBe(0);
  });

  it('never says viewed for something hidden before its second, and hides everything at once', () => {
    let clock = 0;
    const events: VisibilityEvent[] = [];
    const timers = manualTimers();
    const tracker = createVisibilityTracker({ emit: (event) => events.push(event), now: () => clock, ...timers });
    tracker.update('a', 100);
    tracker.update('b', 100);
    clock = 400;
    tracker.update('a', 0);
    expect(timers.count()).toBe(1);
    tracker.hideAll();
    expect(events.map((event) => `${event.name}:${event.id}`)).toEqual(['element_impression:a', 'element_impression:b', 'element_hidden:a', 'element_hidden:b']);
    tracker.update('c', 20);
    expect(events).toHaveLength(4);
  });

  it('uses real timers and clock by default', () => {
    vi.useFakeTimers();
    const events: VisibilityEvent[] = [];
    const tracker = createVisibilityTracker({ emit: (event) => events.push(event) });
    tracker.update('x', 100);
    vi.advanceTimersByTime(1_000);
    tracker.hideAll();
    expect(events.map((event) => event.name)).toEqual(['element_impression', 'element_viewed', 'element_hidden']);
    vi.useRealTimers();
  });
});

describe('depthOf', () => {
  it('is the share of content above the bottom of the view, clamped', () => {
    expect(depthOf(0, 800, 0)).toBe(0);
    expect(depthOf(0, 800, 600)).toBe(100);
    expect(depthOf(0, 800, 3_200)).toBe(25);
    expect(depthOf(2_400, 800, 3_200)).toBe(100);
    expect(depthOf(-500, 800, 3_200)).toBe(9);
    expect(depthOf(-2_000, 800, 3_200)).toBe(0);
  });
});

describe('createScrollTracker', () => {
  afterEach(() => vi.useRealTimers());

  it('sends one start and one end per scroll, with depth, maximum, speed and direction', () => {
    let clock = 0;
    const events: ScrollEvent[] = [];
    const timers = manualTimers();
    const tracker = createScrollTracker({ container: 'feed', emit: (event) => events.push(event), now: () => clock, ...timers });
    tracker.position(0, 800, 3_200);
    expect(events).toEqual([]);
    clock = 100;
    tracker.position(800, 800, 3_200);
    clock = 200;
    tracker.position(1_600, 800, 3_200);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ name: 'scroll_started', container: 'feed', scroll_direction: 'down', scroll_velocity: null });
    clock = 500;
    timers.fireAll();
    expect(events[1]).toMatchObject({ name: 'scroll_ended', scroll_y: 1_600, scroll_depth: 75, max_scroll_depth: 75, scroll_direction: 'down', scroll_velocity: 4_000 });
    clock = 600;
    tracker.position(800, 800, 3_200);
    clock = 700;
    timers.fireAll();
    expect(events[2]).toMatchObject({ name: 'scroll_started', scroll_direction: 'up' });
    expect(events[3]).toMatchObject({ name: 'scroll_ended', scroll_direction: 'up', max_scroll_depth: 75 });
    expect(tracker.maxDepth()).toBe(75);
  });

  it('marks a section once, and stops its timer', () => {
    const events: ScrollEvent[] = [];
    const timers = manualTimers();
    const tracker = createScrollTracker({ container: 'page', emit: (event) => events.push(event), now: () => 0, ...timers });
    tracker.section('reviews');
    tracker.section('reviews');
    expect(events.filter((event) => event.name === 'section_reached')).toHaveLength(1);
    expect(events[0].section).toBe('reviews');
    tracker.position(100, 800, 3_200);
    expect(timers.count()).toBe(1);
    tracker.stop();
    expect(timers.count()).toBe(0);
    tracker.stop();
  });

  it('uses real timers and clock by default', () => {
    vi.useFakeTimers();
    const events: ScrollEvent[] = [];
    const tracker = createScrollTracker({ container: 'page', emit: (event) => events.push(event) });
    tracker.position(400, 800, 3_200);
    vi.advanceTimersByTime(200);
    // Still moving inside the idle window: the pending end is replaced, so it stays one scroll.
    tracker.position(800, 800, 3_200);
    vi.advanceTimersByTime(200);
    expect(events.map((event) => event.name)).toEqual(['scroll_started']);
    vi.advanceTimersByTime(100);
    expect(events.map((event) => event.name)).toEqual(['scroll_started', 'scroll_ended']);
    expect(events[1].scroll_y).toBe(800);
    // stop() cancels an end that is still pending.
    tracker.position(1_200, 800, 3_200);
    tracker.stop();
    vi.advanceTimersByTime(1_000);
    expect(events.map((event) => event.name)).toEqual(['scroll_started', 'scroll_ended', 'scroll_started']);
  });
});
