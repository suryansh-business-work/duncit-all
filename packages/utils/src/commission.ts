/**
 * A commission field holds text so it can be left empty: empty follows the
 * default (null), while 0 is a real 0%.
 */
export const commissionText = (pct?: number | null): string => (pct === null || pct === undefined ? '' : String(pct));

export const commissionValue = (text: string): number | null => (text.trim() === '' ? null : Number(text));

/** Empty, or a number from 0 to 100. */
export const isCommissionText = (text: string): boolean => {
  const pct = commissionValue(text);
  return pct === null || (Number.isFinite(pct) && pct >= 0 && pct <= 100);
};

/** "12%" (or "0%"), or `fallback` when nothing was filled in. */
export const commissionLabel = (pct: number | null | undefined, fallback: string): string =>
  pct === null || pct === undefined ? fallback : `${pct}%`;
