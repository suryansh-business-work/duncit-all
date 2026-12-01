/**
 * What a visitor's browser remembers about campaigns: what was closed, how
 * often something was shown, whether a form was sent. Nothing about the person.
 * Every key starts with `wx:`, a blocked or full store falls back to memory,
 * and a preview only ever uses memory.
 */
export interface StoreArea {
  get(key: string): string | null;
  set(key: string, value: string): void;
  /** Forgets every key that starts with `prefix`. */
  forget(prefix: string): void;
}

export interface WxStore {
  /** Kept between visits. */
  local: StoreArea;
  /** Kept until the tab closes. */
  session: StoreArea;
}

const PREFIX = 'wx:';

export function memoryArea(): StoreArea {
  const values = new Map<string, string>();
  return {
    get: (key) => values.get(key) ?? null,
    set: (key, value) => {
      values.set(key, value);
    },
    forget: (prefix) => {
      for (const key of values.keys()) if (key.startsWith(prefix)) values.delete(key);
    },
  };
}

function attempt<T>(work: () => T, otherwise: T): T {
  try {
    return work();
  } catch {
    // Storage is blocked or full; the memory copy stands in for this page view.
    return otherwise;
  }
}

function webArea(name: 'localStorage' | 'sessionStorage'): StoreArea {
  const memory = memoryArea();
  return {
    get: (key) => attempt(() => globalThis[name].getItem(PREFIX + key), null) ?? memory.get(key),
    set: (key, value) => {
      memory.set(key, value);
      attempt(() => globalThis[name].setItem(PREFIX + key, value), undefined);
    },
    forget: (prefix) => {
      memory.forget(prefix);
      attempt(() => {
        for (const key of Object.keys(globalThis[name])) if (key.startsWith(PREFIX + prefix)) globalThis[name].removeItem(key);
      }, undefined);
    },
  };
}

export const webStore = (): WxStore => ({ local: webArea('localStorage'), session: webArea('sessionStorage') });
export const memoryStore = (): WxStore => ({ local: memoryArea(), session: memoryArea() });

/** A stored JSON value; the fallback when there is none, or it cannot be read. */
export function readStored<T>(area: StoreArea, key: string, fallback: T): T {
  const raw = area.get(key);
  return raw === null ? fallback : attempt(() => JSON.parse(raw) as T, fallback);
}
