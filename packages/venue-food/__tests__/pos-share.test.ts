import { describe, expect, it } from 'vitest';
import { POS_SHARE_COUNTS, posFirstShare, posItemsShare, posShareItems, posSharesFor, type PosShareBill } from '../src/pos';

/** Coffee ₹200, cake ₹100 and a voided tea; ₹30 off and the rest taxed: ₹283.50 to pay. */
const bill = (over: Partial<PosShareBill> = {}): PosShareBill => ({
  lines: [
    { id: 'coffee', line_paise: 20_000, voided: false },
    { id: 'tea', line_paise: 5_000, voided: true },
    { id: 'cake', line_paise: 10_000, voided: false },
  ],
  payments: [],
  total_paise: 28_350,
  due_paise: 28_350,
  ...over,
});

describe('an equal share', () => {
  it('offers only the shares the amount can be cut into, and asks the first guest for the smallest', () => {
    expect(POS_SHARE_COUNTS).toEqual([2, 3, 4]);
    expect(posSharesFor(10_000)).toEqual([2, 3, 4]);
    expect(posSharesFor(3)).toEqual([2, 3]);
    expect(posSharesFor(1)).toEqual([]);
    expect(posFirstShare(10_000, 3)).toBe(3_333);
    expect(posFirstShare(10_000, 1)).toBe(10_000);
  });
});

describe('a share for the picked items', () => {
  it('shares the discount and tax by what each guest had, and the last guest clears the bill', () => {
    const first = posItemsShare(bill(), ['cake']);
    expect(first).toBe(9_450);
    const after = bill({ due_paise: 28_350 - first, payments: [{ status: 'CONFIRMED', line_ids: ['cake'] }] });
    expect(posItemsShare(after, ['coffee'])).toBe(18_900);
  });

  it('asks nothing for nothing, for an item that left the bill, or for one another payment covers', () => {
    const paid = bill({ due_paise: 18_900, payments: [{ status: 'PENDING', line_ids: ['cake'] }] });
    expect(posItemsShare(bill(), [])).toBe(0);
    expect(posItemsShare(bill(), ['tea', 'gone'])).toBe(0);
    expect(posItemsShare(paid, ['cake'])).toBe(0);
    expect(posShareItems(paid).map((item) => [item.line.id, item.taken])).toEqual([
      ['coffee', false],
      ['cake', true],
    ]);
  });

  it('frees the items of a UPI QR that was never paid', () => {
    const failed = bill({ payments: [{ status: 'FAILED', line_ids: ['cake'] }] });
    expect(posShareItems(failed).every((item) => !item.taken)).toBe(true);
    expect(posItemsShare(failed, ['cake'])).toBe(9_450);
  });

  it('never asks for more than is still due, and takes it all when every item is picked', () => {
    const partPaid = bill({ due_paise: 5_000, payments: [{ status: 'CONFIRMED', line_ids: [] }] });
    expect(posItemsShare(partPaid, ['coffee'])).toBe(5_000);
    expect(posItemsShare(partPaid, ['coffee', 'cake'])).toBe(5_000);
  });
});
