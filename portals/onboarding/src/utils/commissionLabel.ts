/** Chip label for a per-entity commission override (null = follows the default, 0 = 0%). */
export const commissionLabel = (pct?: number | null): string =>
  pct === null || pct === undefined ? 'Default' : `${pct}%`;
