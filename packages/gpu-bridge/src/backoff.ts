/** Waiting and trying again: every network step goes through here. */

export type Sleep = (ms: number, signal?: AbortSignal) => Promise<void>;

/** The bridge, or this clip, was told to stop. Not a failure. */
export class Stopped extends Error {
  constructor() {
    super('stopped');
    this.name = 'Stopped';
  }
}

export const sleep: Sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Stopped());
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Stopped());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });

export interface BackoffOptions {
  baseMs?: number;
  maxMs?: number;
  /** 0–1; a fixed one makes a test repeatable. */
  random?: () => number;
}

/** Twice as long each time, up to a ceiling, and never exactly: many bridges must not all come back at once. */
export function delayFor(attempt: number, { baseMs = 500, maxMs = 30_000, random = Math.random }: BackoffOptions = {}): number {
  const ceiling = Math.min(maxMs, baseMs * 2 ** Math.min(attempt, 20));
  return Math.round(ceiling * (0.5 + random() * 0.5));
}

export interface RetryOptions extends BackoffOptions {
  signal?: AbortSignal;
  /** Tries in all, the first included. Unlimited by default. */
  attempts?: number;
  shouldRetry: (error: unknown) => boolean;
  onRetry?: (error: unknown, delayMs: number) => void;
}

export async function retry<T>(work: () => Promise<T>, options: RetryOptions): Promise<T> {
  const attempts = options.attempts ?? Number.POSITIVE_INFINITY;
  for (let attempt = 0; ; attempt += 1) {
    if (options.signal?.aborted) throw new Stopped();
    try {
      return await work();
    } catch (error) {
      if (options.signal?.aborted) throw new Stopped();
      if (!options.shouldRetry(error) || attempt + 1 >= attempts) throw error;
      const delay = delayFor(attempt, options);
      options.onRetry?.(error, delay);
      await sleep(delay, options.signal);
    }
  }
}
