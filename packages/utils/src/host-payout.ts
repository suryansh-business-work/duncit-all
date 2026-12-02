/**
 * A host's completion payout, as Host Share shows it.
 *
 * `myHostPayouts` answers each payout with the breakdown the server froze when
 * it was raised. A v2 breakdown (the money waterfall) reads "your amount −
 * commission = payout"; a v1 breakdown keeps the legacy venue bill, GST and
 * Duncit lines. Which lines, which label key each takes and which figure is
 * the payable amount is decided here once, so the Partners console, mWeb and
 * the native app show a host the same numbers under the same words (rule 27).
 *
 * No user-facing word lives here: each line names a `mweb.hostManage.*` key
 * and the values its placeholders take; the caller translates.
 */

/** The breakdown fields Host Share reads. Older payouts may leave any of them out. */
export interface HostPayoutBreakdown {
  version?: number | null;
  share_amount?: number | null;
  commission_pct?: number | null;
  commission_amount?: number | null;
  venue_bill?: number | null;
  gst_pct?: number | null;
  gst_amount?: number | null;
  duncit_pct?: number | null;
  duncit_amount?: number | null;
  payout_pct?: number | null;
  payout_amount?: number | null;
}

/** The amounts of one payout that decide what it pays. */
export interface HostPayoutAmounts {
  amount_requested?: number | null;
  approved_amount?: number | null;
  breakdown?: HostPayoutBreakdown | null;
}

/** One line of a payout: the label key, its placeholder values, and the amount. */
export interface HostPayoutLine {
  key: string;
  vars?: Record<string, number>;
  value: number;
}

const num = (value: number | null | undefined): number => Number(value) || 0;

/** The breakdown's lines above the payable amount, in the order they read. None without a breakdown. */
export function hostPayoutLines(breakdown: HostPayoutBreakdown | null | undefined): HostPayoutLine[] {
  if (!breakdown) return [];
  if (num(breakdown.version) >= 2) {
    return [
      { key: 'mweb.hostManage.yourAmount2', value: num(breakdown.share_amount) },
      {
        key: 'mweb.hostManage.commissionPct',
        vars: { pct: num(breakdown.commission_pct) },
        value: num(breakdown.commission_amount),
      },
    ];
  }
  return [
    { key: 'mweb.hostManage.venueBill', value: num(breakdown.venue_bill) },
    { key: 'mweb.hostManage.gstPct', vars: { pct: num(breakdown.gst_pct) }, value: num(breakdown.gst_amount) },
    {
      key: 'mweb.hostManage.duncitTakenPct',
      vars: { pct: num(breakdown.duncit_pct) },
      value: num(breakdown.duncit_amount),
    },
  ];
}

/**
 * The payable line: what Finance approved when it has, else what the breakdown
 * worked out, else what was requested — labelled "Payout" on a v2 breakdown
 * and "Your Commission" (with its % when known) on a legacy one.
 */
export function hostPayoutTotal(payout: HostPayoutAmounts): HostPayoutLine {
  const breakdown = payout.breakdown;
  const value = num(payout.approved_amount ?? breakdown?.payout_amount ?? payout.amount_requested);
  if (!breakdown) return { key: 'mweb.hostManage.yourCommission', value };
  if (num(breakdown.version) >= 2) return { key: 'mweb.hostManage.payout', value };
  return { key: 'mweb.hostManage.yourCommissionPct', vars: { pct: num(breakdown.payout_pct) }, value };
}

/** A host category's path as one line: "Super › Category › Sub", empty parts dropped. */
export function hostCategoryPath(category: {
  super_category_name?: string | null;
  category_name?: string | null;
  sub_category_name?: string | null;
}): string {
  return [category.super_category_name, category.category_name, category.sub_category_name].filter(Boolean).join(' › ');
}
