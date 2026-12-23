/**
 * What a person can set on a table's search box. Saved per table beside its
 * column and density preferences (see `persistence.ts`).
 */
export interface TableSearchSettings {
  /** How long to pause after the last keystroke before the table searches. */
  debounceMs: number;
  /**
   * Typing alone does not search: Enter or the search icon does. Off, the table
   * searches by itself once the typing pauses for `debounceMs`.
   */
  submitOnly: boolean;
  /** Turn what was typed into column filters with AI. Searches on Enter or the icon too. */
  ai: boolean;
}

/** A second is long enough that a burst of typing is one search, short enough to still feel live. */
export const SEARCH_DEBOUNCE_DEFAULT_MS = 800;
export const SEARCH_DEBOUNCE_MIN_MS = 200;
export const SEARCH_DEBOUNCE_MAX_MS = 5000;
export const SEARCH_DEBOUNCE_STEP_MS = 100;

export const DEFAULT_SEARCH_SETTINGS: TableSearchSettings = {
  debounceMs: SEARCH_DEBOUNCE_DEFAULT_MS,
  submitOnly: false,
  ai: false,
};

/** A delay within the allowed range, whole milliseconds; the default for anything that is not a number. */
export function clampSearchDebounce(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return SEARCH_DEBOUNCE_DEFAULT_MS;
  return Math.min(SEARCH_DEBOUNCE_MAX_MS, Math.max(SEARCH_DEBOUNCE_MIN_MS, Math.round(value)));
}

/** Settings read back from storage: each field kept when it is the right shape, defaulted when not. */
export function normaliseSearchSettings(raw: unknown): TableSearchSettings {
  const source = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return {
    debounceMs: clampSearchDebounce(source.debounceMs),
    submitOnly: source.submitOnly === true,
    ai: source.ai === true,
  };
}
