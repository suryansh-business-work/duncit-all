/**
 * The server's POS money math, held to the register's fixture and run side by
 * side with the register's generated copy (packages/venue-food/src/pos/generated/pos-math.ts):
 * the bill a register shows and the bill the server charges must be the same
 * bill, to the paisa.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as register from '../../../../../../../packages/venue-food/src/pos/generated/pos-math';
import * as server from '../../venuePos.math';
import type { PosDiscount, PosLineInput, PosPaymentMethod, PosTax } from '../../venuePos.math';

const ROOT = path.resolve(__dirname, '../../../../../../..');

interface Refusal {
  fn: string;
  input: Record<string, never>;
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

const fixture = JSON.parse(
  readFileSync(path.join(ROOT, 'packages/venue-food/__tests__/fixtures/venue-pos-math.json'), 'utf8')
) as Fixture;

const call = ({ fn, input }: Refusal): unknown => {
  const runs: Record<string, () => unknown> = {
    line: () => server.posLinePaise(input as unknown as PosLineInput),
    discount: () => server.posDiscountPaise(input.subtotal_paise, input.discount),
    split_equal: () => server.posSplitEqual(input.total_paise, input.shares),
    split_amount: () => server.posSplitByAmount(input.total_paise, input.amounts),
    split_items: () => server.posSplitByItems(input.lines, input.groups, input.total_paise),
    cash_change: () => server.posCashChange(input.due_paise, input.tendered_paise),
    remaining_due: () => server.posRemainingDue(input.total_paise, input.paid),
    expected_cash: () => server.posExpectedCash(input),
    difference: () => server.posCashDifference(input.counted_paise, input.expected_paise),
  };
  return runs[fn]();
};

describe('the server copy is the register copy', () => {
  /** Everything below each file's own header comment. */
  const body = (file: string) => {
    const source = readFileSync(path.join(ROOT, file), 'utf8').replaceAll('\r\n', '\n');
    return source.slice(source.indexOf('*/') + 2);
  };

  it('has the same code, line for line, below its header', () => {
    expect(body('server/src/modules/venues/venuePos/venuePos.math.ts')).toBe(body('packages/venue-food/src/pos/generated/pos-math.ts'));
  });

  it('prices generated bills, splits and shifts exactly as the register does', () => {
    // A fixed-seed generator: the same 300 bills every run.
    let seed = 20261217;
    const next = (max: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % max;
    };
    for (let round = 0; round < 300; round += 1) {
      const lines = Array.from({ length: 1 + next(5) }, () => ({
        unit_paise: next(50_000),
        modifier_paise: Array.from({ length: next(3) }, () => next(5_000)),
        qty: 1 + next(6),
      }));
      const discount: PosDiscount =
        next(2) === 0 ? { kind: 'AMOUNT', amount_paise: next(40_000) } : { kind: 'PERCENT', percent: next(10_001) / 100 };
      const tax: PosTax = { tax_mode: next(2) === 0 ? 'INCLUSIVE' : 'EXCLUSIVE', gst_pct: [0, 5, 12, 18, 28][next(5)] };
      const bill = server.posBill({ lines, discount, tax });
      expect(bill).toEqual(register.posBill({ lines, discount, tax }));
      const linePaise = lines.map((line) => server.posLinePaise(line).line_paise);
      const groups = linePaise.map((_, index) => [index]);
      expect(server.posSplitByItems(linePaise, groups, bill.total_paise)).toEqual(
        register.posSplitByItems(linePaise, groups, bill.total_paise)
      );
      const shares = 1 + next(6);
      expect(server.posSplitEqual(bill.total_paise, shares)).toEqual(register.posSplitEqual(bill.total_paise, shares));
    }
  });
});

describe('posBill', () => {
  it.each(fixture.bills)('$name', ({ lines, discount, tax, expect: expected }) => {
    expect(server.posBill({ lines, discount, tax })).toEqual(expected);
  });

  it('reads a missing discount and tax as none', () => {
    expect(server.posBill({ lines: [{ unit_paise: 500, qty: 2 }] }).total_paise).toBe(1000);
  });
});

describe('posLinePaise', () => {
  it('adds every modifier to the base before multiplying by the quantity', () => {
    expect(server.posLinePaise({ unit_paise: 18000, modifier_paise: [3000, 2500], qty: 3 })).toEqual({
      unit_paise: 23500,
      line_paise: 70500,
    });
  });
});

describe('splitting a bill', () => {
  it.each(fixture.split_equal)('$total_paise in $shares equal shares', ({ total_paise, shares, expect: expected }) => {
    expect(server.posSplitEqual(total_paise, shares)).toEqual(expected);
  });

  it.each(fixture.split_amount)('$total_paise by $amounts', ({ total_paise, amounts, expect: expected }) => {
    expect(server.posSplitByAmount(total_paise, amounts)).toEqual(expected);
  });

  it.each(fixture.split_items)('$name', ({ lines, groups, total_paise, expect: expected }) => {
    expect(server.posSplitByItems(lines, groups, total_paise)).toEqual(expected);
  });
});

describe('cash and what is still due', () => {
  it.each(fixture.cash_change)('change on $tendered_paise for $due_paise', ({ due_paise, tendered_paise, expect: expected }) => {
    expect(server.posCashChange(due_paise, tendered_paise)).toBe(expected);
  });

  it.each(fixture.remaining_due)('$total_paise less $paid', ({ total_paise, paid, expect: expected }) => {
    expect(server.posRemainingDue(total_paise, paid)).toBe(expected);
  });
});

describe('the shift', () => {
  it('adds the design shift up by method and expects 5,200 in the drawer', () => {
    const { shift } = fixture;
    const totals = server.posShiftTotals(shift.payments);
    expect(totals).toEqual(shift.expect_totals);
    const expected = server.posExpectedCash({
      opening_paise: shift.opening_paise,
      cash_sales_paise: totals.cash_paise,
      cash_refunds_paise: shift.cash_refunds_paise,
    });
    expect(expected).toBe(shift.expect_expected_cash_paise);
    expect(server.posCashDifference(shift.counted_paise, expected)).toBe(shift.expect_difference_paise);
  });

  it('takes cash refunds and cash paid out of the drawer', () => {
    const { expect_expected_cash_paise: expected, ...cash } = fixture.shift_with_refunds;
    expect(server.posExpectedCash(cash)).toBe(expected);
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
    expect(thrown).toBeInstanceOf(server.PosMathError);
    expect((thrown as InstanceType<typeof server.PosMathError>).field).toBe(refusal.field);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, -0.5, 1_000_000_001])('assertPaise refuses %s', (value) => {
    expect(() => server.assertPaise(value, 'total_paise')).toThrow('Enter an amount in whole paise, not negative');
  });

  it('a NaN percent is refused', () => {
    expect(() => server.posDiscountPaise(100, { kind: 'PERCENT', percent: Number.NaN })).toThrow(server.PosMathError);
  });
});
