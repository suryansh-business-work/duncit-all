import type { Disposer } from './types';

/** The longest wait a browser timer takes; a longer one fires at once. */
const MAX_TIMER_MS = 2_147_483_647;

/**
 * Everything a component has to let go of, in one place. What was added last
 * is undone first, and adding to a bag that is closed undoes the new thing at
 * once, so a late answer can never leave anything behind.
 */
export class Bag {
  private readonly jobs: Disposer[] = [];
  private closed = false;

  get disposed(): boolean {
    return this.closed;
  }

  add(job: Disposer): void {
    if (this.closed) job();
    else this.jobs.push(job);
  }

  on<E extends Event = Event>(target: EventTarget, type: string, handler: (event: E) => void, options?: AddEventListenerOptions): void {
    target.addEventListener(type, handler as EventListener, options);
    this.add(() => target.removeEventListener(type, handler as EventListener, options));
  }

  /** Runs a job after a wait. A wait longer than one timer can hold is taken in steps. */
  after(ms: number, job: () => void): void {
    if (this.closed) return;
    const timer = globalThis.setTimeout(() => {
      if (ms > MAX_TIMER_MS) this.after(ms - MAX_TIMER_MS, job);
      else job();
    }, Math.min(Math.max(0, ms), MAX_TIMER_MS));
    this.add(() => globalThis.clearTimeout(timer));
  }

  frame(job: () => void): void {
    if (this.closed) return;
    const frame = globalThis.requestAnimationFrame(job);
    this.add(() => globalThis.cancelAnimationFrame(frame));
  }

  /** A node that goes away with everything else. */
  node<N extends ChildNode>(node: N): N {
    this.add(() => node.remove());
    return node;
  }

  dispose(): void {
    this.closed = true;
    for (const job of this.jobs.splice(0).reverse()) job();
  }
}
