/**
 * A touch from its start to its end, named: a tap, a long press, a swipe or a
 * drag (with its direction), and a double tap when two taps land close in
 * time and place. Coordinates are normalized to the viewport (0–1). Pure.
 */

export type GestureKind = 'tap' | 'double_tap' | 'long_press' | 'swipe' | 'drag';
export type GestureDirection = 'up' | 'down' | 'left' | 'right';

export interface TouchPoint {
  x: number;
  y: number;
  at: number;
}

export interface Gesture {
  kind: GestureKind;
  x: number;
  y: number;
  direction: GestureDirection | null;
  duration_ms: number;
  /** Normalized distance travelled. */
  distance: number;
}

const MOVE_THRESHOLD = 0.03;
const LONG_PRESS_MS = 500;
const SWIPE_MAX_MS = 300;
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_RADIUS = 0.05;

function directionOf(dx: number, dy: number): GestureDirection {
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}

/** One touch, from where it began to where it ended. */
export function classifyTouch(start: TouchPoint, end: TouchPoint): Gesture {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const distance = Math.hypot(dx, dy);
  const duration = Math.max(0, end.at - start.at);
  if (distance < MOVE_THRESHOLD) {
    return { kind: duration >= LONG_PRESS_MS ? 'long_press' : 'tap', x: start.x, y: start.y, direction: null, duration_ms: duration, distance };
  }
  return { kind: duration <= SWIPE_MAX_MS ? 'swipe' : 'drag', x: start.x, y: start.y, direction: directionOf(dx, dy), duration_ms: duration, distance };
}

/** Turns consecutive taps into a double tap when the second follows the first closely. */
export function createDoubleTapDetector() {
  let last: Gesture & { at: number } | null = null;
  return (gesture: Gesture, at: number): Gesture => {
    if (gesture.kind !== 'tap') {
      last = null;
      return gesture;
    }
    const double = last !== null && at - last.at <= DOUBLE_TAP_MS && Math.hypot(gesture.x - last.x, gesture.y - last.y) <= DOUBLE_TAP_RADIUS;
    last = double ? null : { ...gesture, at };
    return double ? { ...gesture, kind: 'double_tap' } : gesture;
  };
}
