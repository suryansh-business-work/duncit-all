import {
  CLICKSTREAM_EVENTS,
  createVisibilityTracker,
  type ClickstreamMicro,
  type ProductTracker,
} from '@duncit/user-core';

import type { WireBox } from './replay';

/**
 * Exposure of the components a screen marks (TrackedView): presented when it
 * mounts, an impression at half in view, viewed after a second there, hidden
 * with how long it was seen — the shared visibility rules, fed from layout
 * measurements on native (mWeb uses IntersectionObserver). Measuring happens
 * on layout and on scroll, throttled to one pass per 120 ms; nothing runs per
 * frame. A component counts only on the screen it mounted on, so a screen
 * left underneath the stack stops counting as seen.
 */

export interface Measurable {
  measureInWindow(callback: (x: number, y: number, width: number, height: number) => void): void;
}

export interface TrackedEntry {
  node: Measurable;
  /** entity_type / entity_id / list_position. */
  entity: ClickstreamMicro;
  /** A business event sent beside element_presented (pod_presented). */
  presentedEvent?: string;
  /** A business event sent beside element_viewed (pod_viewed). */
  viewedEvent?: string;
}

interface ExposureOptions {
  track: ProductTracker['track'];
  screen: () => string;
  window: () => { width: number; height: number };
  /** The measured boxes (normalized), for the UI-state replay. */
  onLayout?: (boxes: WireBox[]) => void;
  setTimer?: (run: () => void, ms: number) => unknown;
}

const MEASURE_EVERY_MS = 120;
const round = (value: number) => Math.round(value * 10_000) / 10_000;
const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** How much of a box is inside the window, 0–100. */
export function visiblePct(
  x: number,
  y: number,
  w: number,
  h: number,
  view: { width: number; height: number },
): number {
  if (w <= 0 || h <= 0) return 0;
  const visibleW = Math.max(0, Math.min(x + w, view.width) - Math.max(x, 0));
  const visibleH = Math.max(0, Math.min(y + h, view.height) - Math.max(y, 0));
  return Math.round(((visibleW * visibleH) / (w * h)) * 100);
}

export function createExposure(options: ExposureOptions) {
  const setTimer = options.setTimer ?? ((run: () => void, ms: number) => setTimeout(run, ms));
  const tracked = new Map<string, TrackedEntry & { screen: string; box: WireBox | null }>();
  let scheduled = false;

  const visibility = createVisibilityTracker({
    emit: ({ name, id, visibility_pct, exposure_ms }) => {
      const entry = tracked.get(id);
      const box = entry?.box;
      const micro: ClickstreamMicro = {
        visibility_pct,
        ...entry?.entity,
        ...(box
          ? { component_x: box.x, component_y: box.y, component_w: box.w, component_h: box.h }
          : {}),
      };
      options.track(name, { element: { id, type: 'view' }, micro, durationMs: exposure_ms });
      if (name === CLICKSTREAM_EVENTS.viewed && entry?.viewedEvent) {
        options.track(entry.viewedEvent, { element: { id }, micro: entry.entity });
      }
    },
  });

  const measureAll = () => {
    scheduled = false;
    const view = options.window();
    const screen = options.screen();
    const boxes: WireBox[] = [];
    let pending = 0;
    for (const [id, entry] of tracked) {
      if (entry.screen !== screen) {
        visibility.update(id, 0);
        continue;
      }
      pending += 1;
      entry.node.measureInWindow((x, y, w, h) => {
        entry.box = {
          id,
          x: round(clamp(x / view.width)),
          y: round(clamp(y / view.height)),
          w: round(clamp(w / view.width)),
          h: round(clamp(h / view.height)),
        };
        const pct = visiblePct(x, y, w, h, view);
        if (pct > 0) boxes.push(entry.box);
        // Unregistered while measuring: its hidden was already sent.
        if (tracked.has(id)) visibility.update(id, pct);
        pending -= 1;
        if (pending === 0) options.onLayout?.(boxes);
      });
    }
  };

  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    setTimer(measureAll, MEASURE_EVERY_MS);
  };

  return {
    register(id: string, entry: TrackedEntry): void {
      if (tracked.has(id)) return;
      tracked.set(id, { ...entry, screen: options.screen(), box: null });
      options.track(CLICKSTREAM_EVENTS.presented, {
        element: { id, type: 'view' },
        micro: entry.entity,
      });
      if (entry.presentedEvent)
        options.track(entry.presentedEvent, { element: { id }, micro: entry.entity });
      schedule();
    },
    unregister(id: string): void {
      if (!tracked.has(id)) return;
      visibility.update(id, 0);
      tracked.delete(id);
    },
    /** Layout or scroll moved something: measure again soon. */
    schedule,
    /** The screen changed or the app went to the background: nothing is in view now. */
    hideAll(): void {
      visibility.hideAll();
    },
  };
}

export type Exposure = ReturnType<typeof createExposure>;
