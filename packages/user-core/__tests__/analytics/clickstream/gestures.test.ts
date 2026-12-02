import { describe, expect, it } from 'vitest';
import { classifyTouch, createDoubleTapDetector } from '../../../src/analytics/clickstream/gestures';

const point = (x: number, y: number, at: number) => ({ x, y, at });

describe('classifyTouch', () => {
  it('names a short touch that barely moves a tap, and a long one a long press', () => {
    expect(classifyTouch(point(0.5, 0.5, 0), point(0.51, 0.5, 100))).toMatchObject({ kind: 'tap', direction: null, duration_ms: 100 });
    expect(classifyTouch(point(0.5, 0.5, 0), point(0.5, 0.5, 600))).toMatchObject({ kind: 'long_press' });
  });

  it('names a quick move a swipe and a slow one a drag, with the direction it went', () => {
    expect(classifyTouch(point(0.8, 0.5, 0), point(0.2, 0.5, 200))).toMatchObject({ kind: 'swipe', direction: 'left' });
    expect(classifyTouch(point(0.2, 0.5, 0), point(0.8, 0.5, 200))).toMatchObject({ kind: 'swipe', direction: 'right' });
    expect(classifyTouch(point(0.5, 0.8, 0), point(0.5, 0.2, 900))).toMatchObject({ kind: 'drag', direction: 'up' });
    expect(classifyTouch(point(0.5, 0.2, 0), point(0.5, 0.8, 900))).toMatchObject({ kind: 'drag', direction: 'down' });
  });

  it('never reports a negative duration when the clock went backwards', () => {
    expect(classifyTouch(point(0.5, 0.5, 100), point(0.5, 0.5, 50)).duration_ms).toBe(0);
  });
});

describe('createDoubleTapDetector', () => {
  it('turns a second tap close in time and place into a double tap, once', () => {
    const detect = createDoubleTapDetector();
    const tap = classifyTouch(point(0.5, 0.5, 0), point(0.5, 0.5, 50));
    expect(detect(tap, 0).kind).toBe('tap');
    expect(detect(tap, 200).kind).toBe('double_tap');
    expect(detect(tap, 300).kind).toBe('tap');
  });

  it('leaves taps far apart in time or place alone, and resets on any other gesture', () => {
    const detect = createDoubleTapDetector();
    const here = classifyTouch(point(0.1, 0.1, 0), point(0.1, 0.1, 50));
    const there = classifyTouch(point(0.9, 0.9, 0), point(0.9, 0.9, 50));
    detect(here, 0);
    expect(detect(there, 100).kind).toBe('tap');
    expect(detect(there, 1_000).kind).toBe('tap');
    const swipe = classifyTouch(point(0.1, 0.5, 0), point(0.9, 0.5, 100));
    expect(detect(swipe, 1_100).kind).toBe('swipe');
    expect(detect(there, 1_200).kind).toBe('tap');
  });
});
