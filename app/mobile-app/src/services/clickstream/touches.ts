import {
  CLICKSTREAM_EVENTS,
  classifyTouch,
  createDoubleTapDetector,
  createFrustrationDetector,
  type ClickstreamGate,
  type ClickstreamMicro,
  type ProductTracker,
  type GestureKind,
} from '@duncit/user-core';

/**
 * Every touch on the app, as the heatmaps need it, captured at the root
 * without taking it from the control under the finger. A press on one of the
 * app's shared controls is already an `element_click` (DuncitButton →
 * trackPress), which borrows this touch's position; any other tap becomes an
 * `element_tap` — never both, so a heatmap counts each press once (mWeb's
 * rule). Long presses, swipes, drags and double taps follow the Gesture
 * switch; rage clicks come from the shared frustration detector.
 *
 * Positions are 0–1 of the window. On native `y` is screen-relative
 * (pageY / window height), not page-relative as on mWeb: a touch seen at the
 * root carries no scroll offset of the list under it.
 */

export interface TouchSample {
  pageX: number;
  pageY: number;
}

export type Point = Required<Pick<ClickstreamMicro, 'x' | 'y'>>;

interface TouchCaptureOptions {
  gate: ClickstreamGate;
  track: ProductTracker['track'];
  window: () => { width: number; height: number };
  /** A tap landed (for the UI-state replay's touch marks). */
  onTap?: (point: Point) => void;
  now?: () => number;
  setTimer?: (run: () => void, ms: number) => unknown;
}

const GESTURE_EVENT: Readonly<Record<GestureKind, string>> = {
  tap: CLICKSTREAM_EVENTS.tap,
  double_tap: CLICKSTREAM_EVENTS.doubleTap,
  long_press: CLICKSTREAM_EVENTS.longPress,
  swipe: CLICKSTREAM_EVENTS.swipe,
  drag: CLICKSTREAM_EVENTS.drag,
};

/** A shared control's press arrives within this long of its touch; the tap waits for it. */
const PRESS_SETTLE_MS = 60;
/** A press borrows the position of a touch at most this old. */
const TOUCH_FRESH_MS = 1_000;

const round = (value: number) => Math.round(value * 10_000) / 10_000;
const clamp = (value: number) => Math.min(1, Math.max(0, value));

export function normalizedPoint(
  sample: TouchSample,
  view: { width: number; height: number },
): Point {
  return {
    x: round(clamp(sample.pageX / Math.max(1, view.width))),
    y: round(clamp(sample.pageY / Math.max(1, view.height))),
  };
}

export function createTouchCapture(options: TouchCaptureOptions) {
  const now = options.now ?? Date.now;
  const setTimer = options.setTimer ?? ((run: () => void, ms: number) => setTimeout(run, ms));
  const doubleTap = createDoubleTapDetector();
  const frustration = createFrustrationDetector({ now });
  let start: (Point & { at: number }) | null = null;
  let lastTouch: (Point & { at: number }) | null = null;
  let pressedAt = -Infinity;

  const emitTap = (point: Point, at: number) => {
    // A shared control already sent this press as an element_click.
    if (pressedAt >= at) return;
    if (options.gate.feature('heatmap_collection'))
      options.track(CLICKSTREAM_EVENTS.tap, { micro: point });
  };

  return {
    start(sample: TouchSample): void {
      const at = now();
      start = { ...normalizedPoint(sample, options.window()), at };
      lastTouch = start;
    },
    end(sample: TouchSample): void {
      if (!start) return;
      const at = now();
      const end = { ...normalizedPoint(sample, options.window()), at };
      const gesture = doubleTap(classifyTouch(start, end), at);
      const touchedAt = start.at;
      start = null;
      const point = { x: gesture.x, y: gesture.y };
      if (gesture.kind === 'tap' || gesture.kind === 'double_tap') {
        options.onTap?.(point);
        // The gate drops the signal while Rage Click Detection is off.
        const signal = frustration.press(point.x, point.y);
        if (signal) options.track(signal, { micro: point });
      }
      if (gesture.kind === 'tap') {
        setTimer(() => emitTap(point, touchedAt), PRESS_SETTLE_MS);
        return;
      }
      if (!options.gate.feature('gesture')) return;
      options.track(GESTURE_EVENT[gesture.kind], {
        micro: point,
        durationMs: gesture.duration_ms,
        properties: gesture.direction ? { direction: gesture.direction } : undefined,
      });
    },
    cancel(): void {
      start = null;
    },
    /** A shared control was pressed: where, when the touch is fresh; its tap is then not sent. */
    pressPoint(): Point | null {
      const at = now();
      if (!lastTouch || at - lastTouch.at > TOUCH_FRESH_MS) return null;
      pressedAt = lastTouch.at;
      if (!options.gate.feature('heatmap_collection')) return null;
      return { x: lastTouch.x, y: lastTouch.y };
    },
  };
}

export type TouchCapture = ReturnType<typeof createTouchCapture>;
