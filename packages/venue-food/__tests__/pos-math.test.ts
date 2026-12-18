import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  PosMathError,
  assertPaise,
  posBill,
  posCashChange,
  posCashDifference,
  posDiscountPaise,
  posExpectedCash,
  posLinePaise,
  posRemainingDue,
  posShiftTotals,
  posSplitByAmount,
  posSplitByItems,
  posSplitEqual,
  type PosDiscount,
  type PosLineInput,
  type PosPaymentMethod,
  type PosTax,
} from '../src/pos';

/**
 * The register's half of the POS money math, held to the fixture the server's
 * copy (venuePos.math.ts) is held to — same cases, same answers.
 */

interface Refusal {
  fn: string;
  input: Record<string, unknown>;
  field: string;
}

interface Fixture {
  bills: { name: string; lines: PosLineInput[]; discount: PosDiscount | null; tax: PosTax | null; expect: Record<string, number> }[];
  split_equal: { total_paise: number; shares: number; expect: number[] }[];
  split_amount: { total_paise: number; amounts: number[]; expect: { parts: number[]; remaining_paise: number } }[];
  split_items: { name: string; lines: number[]; groups: number[][]; total_paise: number; expect: number[] }[];
  cash_change: { due_paise: number; tendered_paise: number; expect: number }[];
  remaining_due: { total_paise: number; paid: number[]; expect: number }[];
  shift: {
    payments: { method: PosPaymentMethod; amount_paise: number }[];
    expect_totals: Record<string, number>;
    opening_paise: number;
    cash_refunds_paise: number;
    expect_expected_cash_paise: number;
    counted_paise: number;
    expect_difference_paise: number;
  };
  shift_with_refunds: {
    opening_paise: number;
    cash_sales_paise: number;
    cash_refunds_paise: number;
    cash_paid_out_paise: number;
    expect_expected_cash_paise: number;
  };
  refusals: Refusal[];
}

const fixture = JSON.parse(readFileSync(path.join(__dirname, 'fixtures/venue-pos-math.json'), 'utf8')) as Fixture;

/** Each refusal case as the call it names. */
const call = ({ fn, input }: Refusal): unknown => {
  const value = input as Record<string, never>;
  const runs: Record<string, () => unknown> = {
    line: () => posLinePaise(value as PosLineInput),
    discount: () => posDiscountPaise(value.subtotal_paise, value.discount),
    split_equal: () => posSplitEqual(value.total_paise, value.shares),
    split_amount: () => posSplitByAmount(value.total_paise, value.amounts),
    split_items: () => posSplitByItems(value.lines, value.groups, value.total_paise),
    cash_change: () => posCashChange(value.due_paise, value.tendered_paise),
    remaining_due: () => posRemainingDue(value.total_paise, value.paid),
    expected_cash: () => posExpectedCash(value),
    difference: () => posCashDifference(value.counted_paise, value.expected_paise),
  };
  return runs[fn]();
};

describe('posBill', () => {
  it.each(fixture.bills)('$name', ({ lines, discount, tax, expect: expected }) => {
    expect(posBill({ lines, discount, tax })).toEqual(expected);
  });

  it('reads a missing discount and tax as none', () => {
    expect(posBill({ lines: [{ unit_paise: 500, qty: 2 }] }).total_paise).toBe(1000);
  });
});

describe('posLinePaise', () => {
  it('adds every modifier to the base before multiplying by the quantity', () => {
    expect(posLinePaise({ unit_paise: 18000, modifier_paise: [3000, 2500], qty: 3 })).toEqual({ unit_paise: 23500, line_paise: 70500 });
  });
});

describe('splitting a bill', () => {
  it.each(fixture.split_equal)('$total_paise in $shares equal shares', ({ total_paise, shares, expect: expected }) => {
    const parts = posSplitEqual(total_paise, shares);
    expect(parts).toEqual(expected);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(total_paise);
  });

  it.each(fixture.split_amount)('$total_paise by $amounts', ({ total_paise, amounts, expect: expected }) => {
    expect(posSplitByAmount(total_paise, amounts)).toEqual(expected);
  });

  it.each(fixture.split_items)('$name', ({ lines, groups, total_paise, expect: expected }) => {
    const shares = posSplitByItems(lines, groups, total_paise);
    expect(shares).toEqual(expected);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(total_paise);
  });
});

describe('cash and what is still due', () => {
  it.each(fixture.cash_change)('change on $tendered_paise for $due_paise', ({ due_paise, tendered_paise, expect: expected }) => {
    expect(posCashChange(due_paise, tendered_paise)).toBe(expected);
  });

  it.each(fixture.remaining_due)('$total_paise less $paid', ({ total_paise, paid, expect: expected }) => {
    expect(posRemainingDue(total_paise, paid)).toBe(expected);
  });
});

describe('the shift', () => {
  const { shift } = fixture;

  it('adds the design shift up by method and expects 5,200 in the drawer', () => {
    const totals = posShiftTotals(shift.payments);
    expect(totals).toEqual(shift.expect_totals);
    const expected = posExpectedCash({
      opening_paise: shift.opening_paise,
      cash_sales_paise: totals.cash_paise,
      cash_refunds_paise: shift.cash_refunds_paise,
    });
    expect(expected).toBe(shift.expect_expected_cash_paise);
    expect(posCashDifference(shift.counted_paise, expected)).toBe(shift.expect_difference_paise);
  });

  it('takes cash refunds and cash paid out of the drawer', () => {
    const { expect_expected_cash_paise: expected, ...cash } = fixture.shift_with_refunds;
    expect(posExpectedCash(cash)).toBe(expected);
  });

  it('an empty shift has no money', () => {
    expect(posShiftTotals([])).toEqual({ upi_paise: 0, cash_paise: 0, card_paise: 0, total_paise: 0 });
  });
});

describe('refusing what is not money', () => {
  it.each(fixture.refusals)('$fn refuses on $field', (refusal) => {
    let thrown: unknown;
    try {
      call(refusal);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(PosMathError);
    expect((thrown as PosMathError).field).toBe(refusal.field);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, -0.5, 1_000_000_001])('assertPaise refuses %s', (value) => {
    expect(() => assertPaise(value, 'total_paise')).toThrow('Enter an amount in whole paise, not negative');
  });

  it('a NaN percent is refused', () => {
    expect(() => posDiscountPaise(100, { kind: 'PERCENT', percent: Number.NaN })).toThrow(PosMathError);
  });
});
