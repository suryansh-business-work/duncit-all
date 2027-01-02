/**
 * The scratch panel over a gift card's redeem code. The foil is a grid of small
 * tiles that come off as the finger or pointer passes over them; mWeb and the
 * native app read the same grid, so both need the same amount of scratching.
 */
export const SCRATCH_COLUMNS = 12;
export const SCRATCH_ROWS = 3;
export const SCRATCH_CELLS = SCRATCH_COLUMNS * SCRATCH_ROWS;
/** Past this share of the foil the rest falls away by itself. */
const SCRATCH_DONE_SHARE = 0.45;

/** The tile under a point of a `width` × `height` panel; null when the point is outside it. */
export function scratchCellAt(
  x: number,
  y: number,
  width: number,
  height: number,
): number | null {
  if (!(width > 0 && height > 0)) return null;
  if (x < 0 || y < 0 || x >= width || y >= height) return null;
  const column = Math.floor((x / width) * SCRATCH_COLUMNS);
  const row = Math.floor((y / height) * SCRATCH_ROWS);
  return row * SCRATCH_COLUMNS + column;
}

/** True once enough of the foil is gone for the code to be shown whole. */
export const isScratchDone = (scratched: number): boolean =>
  scratched >= SCRATCH_CELLS * SCRATCH_DONE_SHARE;

/** The metallic foil, left to right, and the dark words on it (mWeb + native). */
export const SCRATCH_FOIL = {
  colors: ["#8f86a8", "#d9d2ea", "#a79ec2", "#e6e0f3", "#948bb0"],
  stops: [0, 0.25, 0.5, 0.75, 1],
  ink: "#2b2140",
} as const;

const MONTH_MS = (365.25 / 12) * 24 * 60 * 60 * 1000;

/** How many months a card was issued for; undefined when its dates do not say. */
export function giftCardValidityMonths(
  createdAt: string,
  expiresAt: string,
): number | undefined {
  const months = Math.round(
    (Date.parse(expiresAt) - Date.parse(createdAt)) / MONTH_MS,
  );
  return months > 0 ? months : undefined;
}
