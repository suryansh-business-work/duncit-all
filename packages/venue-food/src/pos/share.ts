import { posSplitByItems, posSplitEqual } from './generated/pos-math';

/**
 * What ONE guest pays when a table splits its bill — an equal share, or the
 * items that guest had — shared by the Venue Studio app's Tamagui POS and the
 * web counter so both ask for the same money. The server holds the rest: a
 * payment never takes a bill past its total, and it remembers which items each
 * payment was for.
 */

/** The equal shares a till offers beside "All at once". */
export const POS_SHARE_COUNTS = [2, 3, 4] as const;

/** The equal shares this amount can be cut into (a bill of ₹0.02 has no three shares). */
export const posSharesFor = (duePaise: number): number[] => POS_SHARE_COUNTS.filter((count) => count <= duePaise);

/** What the first guest of `shares` pays: the smallest share (the last one takes the odd paise). */
export const posFirstShare = (duePaise: number, shares: number): number => Math.min(...posSplitEqual(duePaise, shares));

export interface PosShareLine {
  id: string;
  line_paise: number;
  voided: boolean;
}

/** The parts of a bill a by-item share is worked out from. */
export interface PosShareBill<L extends PosShareLine = PosShareLine> {
  lines: readonly L[];
  payments: readonly { status: string; line_ids: readonly string[] }[];
  total_paise: number;
  due_paise: number;
}

/** The bill's live items, each saying whether another payment (made, or a UPI QR still open) already covers it. */
export function posShareItems<L extends PosShareLine>(bill: PosShareBill<L>): { line: L; taken: boolean }[] {
  const taken = new Set(bill.payments.filter((payment) => payment.status !== 'FAILED').flatMap((payment) => payment.line_ids));
  return bill.lines.filter((line) => !line.voided).map((line) => ({ line, taken: taken.has(line.id) }));
}

/**
 * What a guest pays for the items they picked: those items' share of the bill
 * TOTAL, so the discount and the tax are shared the same way. The guest who
 * takes every item still left pays exactly what is due — no odd paisa stays
 * behind — and nobody is asked for more than that.
 */
export function posItemsShare(bill: PosShareBill, pickedIds: readonly string[]): number {
  const items = posShareItems(bill);
  const isPicked = (item: (typeof items)[number]) => !item.taken && pickedIds.includes(item.line.id);
  const picked = items.flatMap((item, index) => (isPicked(item) ? [index] : []));
  if (picked.length === 0) return 0;
  if (items.every((item) => item.taken || isPicked(item))) return bill.due_paise;
  const rest = items.flatMap((item, index) => (isPicked(item) ? [] : [index]));
  const shares = posSplitByItems(
    items.map((item) => item.line.line_paise),
    [picked, rest],
    bill.total_paise,
  );
  return Math.min(bill.due_paise, ...shares.slice(0, 1));
}
