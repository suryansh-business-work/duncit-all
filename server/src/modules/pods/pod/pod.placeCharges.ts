/**
 * What a venue bills at its own door, listed on a pod by its host. Every mapper
 * that serves or copies the rows reads them through here, so the mandatory /
 * optional flag can never be dropped on the way.
 */
export interface PlaceChargeRow {
  label: string;
  amount: number;
  note: string | null;
  /** True: everyone pays it. False: only if used. Null: the host was never
   * asked (rows saved before the question existed), so nothing is claimed. */
  is_mandatory: boolean | null;
}

export type StoredCharge = Pick<PlaceChargeRow, 'label'> & {
  amount?: number | null;
  note?: string | null;
  is_mandatory?: boolean | null;
};

export const placeChargeRows = (charges: readonly StoredCharge[] | null | undefined): PlaceChargeRow[] =>
  (charges ?? []).map((charge) => ({
    label: charge.label,
    amount: charge.amount ?? 0,
    note: charge.note ?? null,
    is_mandatory: charge.is_mandatory ?? null,
  }));

/** What everyone must pay at the venue on top of the ticket. */
export const mandatoryChargesTotal = (charges: readonly StoredCharge[] | null | undefined): number =>
  (charges ?? []).reduce((sum, charge) => (charge.is_mandatory ? sum + (charge.amount ?? 0) : sum), 0);
