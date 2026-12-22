import { DEFAULT_SEARCH_SETTINGS, normaliseSearchSettings, type TableSearchSettings } from './search/searchSettings';

export type TableDensity = 'compact' | 'standard';

const COLS_PREFIX = 'duncit-table-cols:';
const DENSITY_PREFIX = 'duncit-table-density:';
const SEARCH_PREFIX = 'duncit-table-search:';

function readItem(key: string): string | null {
  if (globalThis.window === undefined) return null;
  try {
    return globalThis.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeItem(key: string, value: string): void {
  if (globalThis.window === undefined) return;
  try {
    globalThis.localStorage.setItem(key, value);
  } catch {
    // storage full / blocked — prefs simply don't persist
  }
}

function removeItem(key: string): void {
  if (globalThis.window === undefined) return;
  try {
    globalThis.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

/** Persisted per-table column overrides: field -> hidden. Null when nothing saved / corrupt. */
export function loadColumnVisibility(tableId: string): Record<string, boolean> | null {
  const raw = readItem(`${COLS_PREFIX}${tableId}`);
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const result: Record<string, boolean> = {};
    for (const [field, hidden] of Object.entries(parsed)) {
      if (typeof hidden === 'boolean') result[field] = hidden;
    }
    return result;
  } catch {
    return null;
  }
}

export function saveColumnVisibility(tableId: string, hidden: Record<string, boolean>): void {
  writeItem(`${COLS_PREFIX}${tableId}`, JSON.stringify(hidden));
}

export function clearColumnVisibility(tableId: string): void {
  removeItem(`${COLS_PREFIX}${tableId}`);
}

export function loadDensity(tableId: string): TableDensity | null {
  const raw = readItem(`${DENSITY_PREFIX}${tableId}`);
  if (raw === 'compact' || raw === 'standard') return raw;
  return null;
}

export function saveDensity(tableId: string, density: TableDensity): void {
  writeItem(`${DENSITY_PREFIX}${tableId}`, density);
}

/** The search box's saved settings; the defaults when nothing is saved or what is saved cannot be read. */
export function loadSearchSettings(tableId: string): TableSearchSettings {
  const raw = readItem(`${SEARCH_PREFIX}${tableId}`);
  if (raw === null) return DEFAULT_SEARCH_SETTINGS;
  try {
    return normaliseSearchSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_SEARCH_SETTINGS;
  }
}

export function saveSearchSettings(tableId: string, settings: TableSearchSettings): void {
  writeItem(`${SEARCH_PREFIX}${tableId}`, JSON.stringify(settings));
}
