/**
 * A venue's, host's or brand's own commission percent. The stored percent has
 * always been 0 until somebody set one, so 0 alone means "follow Finance's
 * default"; a deliberate 0% carries its own flag. Every record written before
 * the flag existed therefore behaves exactly as it did.
 */

/** The percent this record sets for itself, or null when it follows the default. */
export function commissionOverride(pct: number | null | undefined, zero: boolean | null | undefined): number | null {
  if (pct != null && pct > 0) return pct;
  return zero ? 0 : null;
}

export interface CommissionWrite {
  pct?: number;
  zero?: boolean;
}

/**
 * What a write stores. `null` puts the record back on the default and leaving
 * the value out changes nothing. A 0 is a real 0% only with `exact`: clients
 * from before the flag send 0 for "not set" on every save, and theirs must not
 * set — or clear — a deliberate 0%.
 */
export function commissionWrite(pct: number | null | undefined, exact: boolean | null | undefined): CommissionWrite {
  if (pct === undefined) return {};
  if (pct === null) return { pct: 0, zero: false };
  if (pct > 0) return { pct, zero: false };
  return exact ? { pct: 0, zero: true } : { pct: 0 };
}

/** The same write as dotted `$set` paths of the two stored fields. */
export function commissionSet(pctPath: string, zeroPath: string, write: CommissionWrite): Record<string, number | boolean> {
  return {
    ...(write.pct === undefined ? {} : { [pctPath]: write.pct }),
    ...(write.zero === undefined ? {} : { [zeroPath]: write.zero }),
  };
}
