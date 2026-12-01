/**
 * Keeps an async answer for a while, per key, and shares one that is still in
 * flight — so a page opened by five people asks the far end once. A failure is
 * never kept: the next caller asks again.
 *
 * In this process only. Use it for reads that are slow or metered elsewhere and
 * may be a few minutes old; anything two servers must agree on belongs in Redis.
 */
export interface TtlCache<T> {
  get: (key: string, load: () => Promise<T>) => Promise<T>;
  forget: (key: string) => void;
}

interface Entry<T> {
  until: number;
  value: Promise<T>;
}

/** `max` bounds how many answers are held; past it the oldest one goes. */
export function ttlCache<T>(ttlMs: number, max: number): TtlCache<T> {
  const entries = new Map<string, Entry<T>>();

  const get = (key: string, load: () => Promise<T>): Promise<T> => {
    const hit = entries.get(key);
    if (hit && hit.until > Date.now()) return hit.value;
    // Deleted first so a refreshed key counts as the newest.
    entries.delete(key);
    for (const oldest of entries.keys()) {
      if (entries.size < max) break;
      entries.delete(oldest);
    }
    const entry: Entry<T> = { until: Date.now() + ttlMs, value: load() };
    entries.set(key, entry);
    entry.value.catch(() => {
      // Only this attempt: a newer one may already hold the key.
      if (entries.get(key) === entry) entries.delete(key);
    });
    return entry.value;
  };

  const forget = (key: string): void => {
    entries.delete(key);
  };

  return { get, forget };
}
