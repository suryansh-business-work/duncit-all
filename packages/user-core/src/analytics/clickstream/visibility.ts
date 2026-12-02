/**
 * Exposure of tracked components, with the semantics that must never blur:
 *   impression — half or more of it came into view (once per showing);
 *   viewed     — it stayed half or more in view for a full second;
 *   hidden     — it left the view; carries how long it was in view.
 * The platform says how visible each component is (IntersectionObserver on
 * mWeb, layout measurements in the apps); this decides what to send. Timers
 * are injected so the second is exact in tests.
 */

export interface VisibilityEvent {
  name: 'element_impression' | 'element_viewed' | 'element_hidden';
  id: string;
  visibility_pct: number;
  exposure_ms: number | null;
}

export interface VisibilityOptions {
  emit: (event: VisibilityEvent) => void;
  now?: () => number;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  viewedAfterMs?: number;
  thresholdPct?: number;
}

interface Showing {
  since: number;
  pct: number;
  timer: unknown;
  viewed: boolean;
}

export function createVisibilityTracker(options: VisibilityOptions) {
  const now = options.now ?? Date.now;
  const setTimer = options.setTimer ?? ((run: () => void, ms: number) => setTimeout(run, ms));
  const clearTimer = options.clearTimer ?? ((handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  const viewedAfter = options.viewedAfterMs ?? 1_000;
  const threshold = options.thresholdPct ?? 50;
  const showing = new Map<string, Showing>();

  const hide = (id: string, entry: Showing) => {
    clearTimer(entry.timer);
    showing.delete(id);
    options.emit({ name: 'element_hidden', id, visibility_pct: entry.pct, exposure_ms: Math.max(0, now() - entry.since) });
  };

  return {
    /** How much of a component is in view right now, 0–100. */
    update(id: string, pct: number): void {
      const entry = showing.get(id);
      if (pct >= threshold) {
        if (entry) {
          entry.pct = Math.max(entry.pct, pct);
          return;
        }
        const created: Showing = { since: now(), pct, timer: null, viewed: false };
        created.timer = setTimer(() => {
          created.viewed = true;
          options.emit({ name: 'element_viewed', id, visibility_pct: created.pct, exposure_ms: viewedAfter });
        }, viewedAfter);
        showing.set(id, created);
        options.emit({ name: 'element_impression', id, visibility_pct: pct, exposure_ms: null });
        return;
      }
      if (entry) hide(id, entry);
    },
    /** The screen went away or the app went to the background: everything showing is hidden now. */
    hideAll(): void {
      for (const [id, entry] of [...showing]) hide(id, entry);
    },
    showingCount: () => showing.size,
  };
}
