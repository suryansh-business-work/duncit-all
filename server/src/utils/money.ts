/**
 * Rupees and paise, in one place.
 *
 * `Math.round(rupees * 100)` is wrong for amounts such as 1.005, which a double
 * holds as 1.00499…: the paisa is lost. Fifteen significant digits are all a
 * double is sure of, so the product is rounded to those first.
 */
export function toPaise(rupees: unknown): number {
  const paise = Number((Number(rupees) * 100).toPrecision(15));
  // Away from zero on both sides, so a refund is the exact opposite of its charge. `|| 0`: never NaN or -0.
  return Math.sign(paise) * Math.round(Math.abs(paise)) || 0;
}

/** Rupees rounded to the paisa. */
export const round2 = (rupees: unknown): number => toPaise(rupees) / 100;

/**
 * As {@link round2}, for an amount about to be charged, refunded or saved: what is
 * not a number stays NaN, so the database refuses it instead of keeping ₹0.
 */
export const roundAmount = (rupees: number): number => (Number.isNaN(rupees) ? rupees : round2(rupees));
