/**
 * Scrolling, as a few meaningful events instead of a stream: scroll started
 * when a container begins to move, scroll ended once it has been still for a
 * moment (with direction, depth, maximum depth and speed), and section reached
 * the first time a marked section comes into view. Positions are fed as they
 * come (throttled by the platform); nothing is sent per frame.
 */

export interface ScrollEvent {
  name: 'scroll_started' | 'scroll_ended' | 'section_reached';
  container: string;
  scroll_y: number;
  scroll_depth: number;
  max_scroll_depth: number;
  scroll_velocity: number | null;
  scroll_direction: 'up' | 'down' | null;
  section?: string;
}

export interface ScrollOptions {
  container: string;
  emit: (event: ScrollEvent) => void;
  now?: () => number;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  idleMs?: number;
}

/** How far down the scrollable content the bottom of the view is, 0–100. */
export function depthOf(offset: number, viewport: number, content: number): number {
  if (content <= 0) return 0;
  if (content <= viewport) return 100;
  return Math.min(100, Math.max(0, Math.round(((offset + viewport) / content) * 100)));
}

export function createScrollTracker(options: ScrollOptions) {
  const now = options.now ?? Date.now;
  const setTimer = options.setTimer ?? ((run: () => void, ms: number) => setTimeout(run, ms));
  const clearTimer = options.clearTimer ?? ((handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  const idle = options.idleMs ?? 250;
  let moving = false;
  let start = { offset: 0, at: 0 };
  let last = { offset: 0, depth: 0 };
  let maxDepth = 0;
  let timer: unknown = null;
  const reached = new Set<string>();

  const base = (depth: number) => ({ container: options.container, scroll_y: Math.round(last.offset), scroll_depth: depth, max_scroll_depth: maxDepth });

  const end = () => {
    timer = null;
    moving = false;
    const elapsed = Math.max(1, now() - start.at);
    const travelled = last.offset - start.offset;
    options.emit({
      name: 'scroll_ended',
      ...base(last.depth),
      scroll_velocity: Math.round((Math.abs(travelled) / elapsed) * 1000),
      scroll_direction: travelled >= 0 ? 'down' : 'up',
    });
  };

  return {
    position(offset: number, viewport: number, content: number): void {
      const depth = depthOf(offset, viewport, content);
      if (!moving) {
        if (offset === last.offset) return;
        moving = true;
        start = { offset: last.offset, at: now() };
        options.emit({ name: 'scroll_started', ...base(last.depth), scroll_velocity: null, scroll_direction: offset > last.offset ? 'down' : 'up' });
      }
      last = { offset, depth };
      maxDepth = Math.max(maxDepth, depth);
      if (timer !== null) clearTimer(timer);
      timer = setTimer(end, idle);
    },
    /** A marked section came into view; sent the first time only. */
    section(name: string): void {
      if (reached.has(name)) return;
      reached.add(name);
      options.emit({ name: 'section_reached', ...base(last.depth), scroll_velocity: null, scroll_direction: null, section: name });
    },
    maxDepth: () => maxDepth,
    stop(): void {
      if (timer !== null) clearTimer(timer);
      timer = null;
    },
  };
}
