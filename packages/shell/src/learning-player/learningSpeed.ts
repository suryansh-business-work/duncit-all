/** The speeds the player offers: 0.25x to 4x, as presets and as the slider's range. */
export const SPEED_PRESETS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4] as const;
export const SPEED_MIN = 0.25;
export const SPEED_MAX = 4;
export const SPEED_STEP = 0.05;

/** A speed kept inside the range (and to two decimals); 1 for anything that is not a number. */
export function clampSpeed(rate: number): number {
  if (!Number.isFinite(rate)) return 1;
  return Math.round(Math.min(SPEED_MAX, Math.max(SPEED_MIN, rate)) * 100) / 100;
}

/** The `<` / `>` keys: the next preset slower or faster than `rate`, stopping at the ends. */
export function stepSpeed(rate: number, step: 1 | -1): number {
  const current = clampSpeed(rate);
  if (step > 0) return SPEED_PRESETS.find((preset) => preset > current) ?? SPEED_MAX;
  return [...SPEED_PRESETS].reverse().find((preset) => preset < current) ?? SPEED_MIN;
}

/** "1.5x" / "0.25x": the speed as the button and the menu write it, without a trailing zero. */
export const speedText = (rate: number): string => String(clampSpeed(rate));
