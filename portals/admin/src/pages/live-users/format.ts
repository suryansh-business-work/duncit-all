import { formatValue } from '../../../../analytics/src/pages/entity-analytics/format';

/** Counts the way every Analytics tile writes them (en-IN grouping); a missing one is an em dash, never 0. */
export const count = (value: number | null | undefined) => formatValue(value, 'COUNT');

/** A growth figure with its sign, so a fall never reads as a rise. */
export function growthText(pct: number | null | undefined): string {
  if (pct === null || pct === undefined) return formatValue(null, 'PERCENT');
  return `${pct > 0 ? '+' : ''}${formatValue(pct, 'PERCENT')}`;
}

/** Green for a rise, red for a fall, plain for no change or nothing to compare. */
export function growthColor(pct: number | null | undefined): string | undefined {
  if (!pct) return undefined;
  return pct > 0 ? 'success.main' : 'error.main';
}
