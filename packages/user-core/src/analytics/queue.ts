/**
 * Events wait on the device and leave in batches — one request per few seconds
 * of use instead of one per tap. A batch that fails goes back to the front of
 * the queue for the next flush (the server drops a resent event it already
 * holds), and the queue never grows past `maxQueued`: on a phone that stays
 * offline, the oldest events give way — the least important first when the
 * caller says how important each is.
 *
 * Optional, for the clickstream: `storage` keeps the queue across app restarts
 * (the offline queue), `backoffMs` waits longer after each failed send (1×, 2×,
 * 4× … up to a minute) instead of retrying on every flush, and `setLimits`
 * applies the runtime config's batch size and queue cap.
 */
export interface EventQueue<T> {
  /** Adds an item; sends a batch at once when one is full. */
  push(item: T): void;
  /** Sends everything queued, a batch at a time; resolves once the last batch has been answered or a send has failed. */
  flush(): Promise<void>;
  size(): number;
  /** Applies new limits (the runtime config's batch size and queue cap). */
  setLimits(limits: { maxBatch?: number; maxQueued?: number }): void;
  /** Loads what a previous run of the app left queued (no-op without storage). */
  restore(): Promise<void>;
}

export interface QueueStorage<T> {
  load(): Promise<T[]>;
  save(items: readonly T[]): Promise<void>;
}

export interface EventQueueOptions<T> {
  send: (batch: T[]) => Promise<unknown>;
  maxBatch?: number;
  maxQueued?: number;
  /** Lower is more important; the highest numbers give way first when the queue is full. */
  priorityOf?: (item: T) => number;
  storage?: QueueStorage<T>;
  /** The first wait after a failed send; doubles per failure, up to a minute. 0 (default) retries on the next flush. */
  backoffMs?: number;
  now?: () => number;
}

const MAX_BACKOFF_MS = 60_000;

export function createEventQueue<T>(options: EventQueueOptions<T>): EventQueue<T> {
  const { send, priorityOf, storage, backoffMs = 0 } = options;
  const now = options.now ?? Date.now;
  let maxBatch = options.maxBatch ?? 20;
  let maxQueued = options.maxQueued ?? 200;
  let items: T[] = [];
  let inFlight: Promise<void> | null = null;
  let failures = 0;
  let retryAt = 0;
  let saving = false;

  const persist = () => {
    if (!storage || saving) return;
    saving = true;
    // One save per tick, however many pushes it had; a failed save keeps the queue in memory.
    queueMicrotask(() => {
      saving = false;
      storage.save(items).catch(() => undefined);
    });
  };

  /** Drops what does not fit: the least important first, the oldest of those first. */
  const keepWithinCap = () => {
    if (items.length <= maxQueued) return;
    if (!priorityOf) {
      items = items.slice(items.length - maxQueued);
      return;
    }
    let excess = items.length - maxQueued;
    const order = items.map((item, index) => ({ index, priority: priorityOf(item) })).sort((a, b) => b.priority - a.priority || a.index - b.index);
    const dropped = new Set<number>();
    for (const entry of order) {
      if (excess === 0) break;
      dropped.add(entry.index);
      excess -= 1;
    }
    items = items.filter((_item, index) => !dropped.has(index));
  };

  /**
   * Everything queued, a batch at a time, until the queue is empty or a send
   * fails. An item pushed while a batch is out is sent right after it rather
   * than waiting for the next flush — which is what "sends a batch the moment
   * one is full" has to mean when the full batch arrives during a send. A
   * failed batch ends the run; it is the next flush's to retry.
   */
  const drain = async () => {
    while (items.length > 0) {
      const batch = items.slice(0, maxBatch);
      items = items.slice(batch.length);
      try {
        await send(batch);
        failures = 0;
        persist();
      } catch {
        // Not lost: back in front of anything queued since, for the next flush.
        items = [...batch, ...items];
        keepWithinCap();
        failures += 1;
        retryAt = backoffMs > 0 ? now() + Math.min(MAX_BACKOFF_MS, backoffMs * 2 ** (failures - 1)) : 0;
        persist();
        return;
      }
    }
  };

  const flush = (): Promise<void> => {
    if (inFlight) return inFlight;
    if (items.length === 0 || now() < retryAt) return Promise.resolve();
    inFlight = drain().finally(() => {
      inFlight = null;
    });
    return inFlight;
  };

  return {
    push(item) {
      items.push(item);
      keepWithinCap();
      persist();
      // flush never rejects: a failed send is caught and re-queued above.
      if (items.length >= maxBatch) flush();
    },
    flush,
    size: () => items.length,
    setLimits(limits) {
      if (limits.maxBatch && limits.maxBatch > 0) maxBatch = limits.maxBatch;
      if (limits.maxQueued && limits.maxQueued > 0) maxQueued = limits.maxQueued;
      keepWithinCap();
    },
    async restore() {
      if (!storage) return;
      const saved = await storage.load().catch(() => [] as T[]);
      // What was queued before comes first: it happened first.
      items = [...saved, ...items];
      keepWithinCap();
    },
  };
}
