/**
 * Number formatting for the Uploads console, in the reader's locale. Pure —
 * the locale comes from the caller's `useTranslation()`. Sizes use the shared
 * `formatBytes` from @duncit/utils.
 */

/** A whole count with the locale's grouping: 12,345. */
export function formatCount(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value || 0);
}

/** A share of a whole as a whole percent: 42%. A zero whole reads as 0%. */
export function formatPercent(part: number, whole: number, locale: string): string {
  const ratio = whole > 0 ? part / whole : 0;
  return new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(ratio);
}

/** The message an Apollo or network error carries, for an alert or a toast. */
export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}
