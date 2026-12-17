/**
 * Venue Smart POS money math — whole paise only, never a float.
 *
 * THIS FILE IS THE SOURCE: the registers' copy
 * (packages/venue-food/src/pos/generated/pos-math.ts, exported as
 * `@duncit/venue-food/pos`) is GENERATED from it by
 * `node scripts/generate-venue-pos-math.mjs`, because `server/src` imports no
 * `@duncit/*` package. CI fails on a stale copy. Both are held to the SAME cases
 * in `packages/venue-food/__tests__/fixtures/venue-pos-math.json`, and
 * venuePos.math.unit.test.ts runs the two side by side on generated bills, so
 * the bill a register shows and the bill the server charges cannot drift apart.
 * Change this file, regenerate, and add the case to the fixture.
 *
 * Every function refuses a value that is not money (negative, fractional paise,
 * NaN, Infinity) with a {@link PosMathError} naming the field; the services turn
 * it into a BAD_USER_INPUT naming the same field.
 */

export type PosTaxMode = 'INCLUSIVE' | 'EXCLUSIVE';
export type PosPaymentMethod = 'UPI' | 'CASH' | 'CARD';

export interface PosTax {
  tax_mode: PosTaxMode;
  /** A whole percent; anything else is no tax. */
  gst_pct: number;
}

export type PosDiscount = { kind: 'AMOUNT'; amount_paise: number } | { kind: 'PERCENT'; percent: number };

export interface PosLineInput {
  /** The dish's base price, or the chosen size's price. */
  unit_paise: number;
  /** Each chosen modifier's price (oat milk, extra shot). */
  modifier_paise?: readonly number[];
  qty: number;
}

export interface PosBill {
  subtotal_paise: number;
  discount_paise: number;
  /** subtotal − discount: what tax meets. */
  net_paise: number;
  taxable_paise: number;
  tax_paise: number;
  /** THE amount the guest pays. */
  total_paise: number;
}

export interface PosShiftCash {
  opening_paise: number;
  /** Cash kept from sales (what was due, never the change handed back). */
  cash_sales_paise: number;
  /** Cash refunds actually paid out of the drawer. */
  cash_refunds_paise: number;
  /** Other cash taken out of the drawer, when a venue records it. */
  cash_paid_out_paise?: number;
}

export type PosMathField =
  | 'unit_paise'
  | 'modifier_paise'
  | 'qty'
  | 'discount'
  | 'percent'
  | 'total_paise'
  | 'shares'
  | 'amounts'
  | 'items'
  | 'tendered_paise'
  | 'payments'
  | 'opening_paise'
  | 'cash_sales_paise'
  | 'cash_refunds_paise'
  | 'cash_paid_out_paise'
  | 'counted_paise';

/** A value the math refuses, with the field it came from. */
export class PosMathError extends Error {
  readonly field: PosMathField;

  constructor(field: PosMathField, message: string) {
    super(message);
    this.name = 'PosMathError';
    this.field = field;
  }
}

/** The most one register line may carry: ₹1 crore. */
export const POS_MAX_PAISE = 1_000_000_000;
/** The most of one dish on one line. */
export const POS_MAX_QTY = 999;

const refuse = (field: PosMathField, message: string): never => {
  throw new PosMathError(field, message);
};

/** A whole number of paise from 0 to {@link POS_MAX_PAISE}. */
export function assertPaise(value: number, field: PosMathField): number {
  if (!Number.isSafeInteger(value) || value < 0 || value > POS_MAX_PAISE) {
    refuse(field, 'Enter an amount in whole paise, not negative');
  }
  return value;
}

/** a ÷ b rounded half up, for a ≥ 0 and b > 0 — exact integer arithmetic. */
const roundHalfUp = (a: number, b: number): number => Math.floor((2 * a + b) / (2 * b));

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);

/** One register line: (base or size price + every modifier) × qty. */
export function posLinePaise(line: PosLineInput): { unit_paise: number; line_paise: number } {
  const base = assertPaise(line.unit_paise, 'unit_paise');
  const modifiers = (line.modifier_paise ?? []).map((paise) => assertPaise(paise, 'modifier_paise'));
  if (!Number.isInteger(line.qty) || line.qty < 1 || line.qty > POS_MAX_QTY) {
    refuse('qty', `Choose a quantity from 1 to ${POS_MAX_QTY}`);
  }
  const unit = base + sum(modifiers);
  return { unit_paise: unit, line_paise: assertPaise(unit * line.qty, 'unit_paise') };
}

/**
 * What a discount takes off: an amount as given, or a percent (up to two
 * decimals) of the subtotal rounded half up to a whole paisa — never more than
 * the subtotal, so a bill can reach zero but never go below it.
 */
export function posDiscountPaise(subtotalPaise: number, discount: PosDiscount | null | undefined): number {
  const subtotal = assertPaise(subtotalPaise, 'total_paise');
  if (!discount) return 0;
  if (discount.kind === 'AMOUNT') return Math.min(assertPaise(discount.amount_paise, 'discount'), subtotal);
  const { percent } = discount;
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) refuse('percent', 'Enter a percent from 0 to 100');
  const basisPoints = Math.round(percent * 100);
  return Math.min(roundHalfUp(subtotal * basisPoints, 10_000), subtotal);
}

/** A whole positive percent, or no tax. */
const wholePct = (pct: number): number => (Number.isInteger(pct) && pct > 0 ? pct : 0);

/**
 * The tax on what is left after the discount, exactly as a QR food order
 * meets it (venueFoodOrder.pricing `foodTotals`): INCLUSIVE backs it out of
 * the net (the total does not move), EXCLUSIVE adds it on top. No tax given
 * is no tax.
 */
function posTax(netPaise: number, tax: PosTax | null | undefined) {
  const pct = wholePct(tax?.gst_pct ?? 0);
  if (tax?.tax_mode === 'EXCLUSIVE') {
    const taxPaise = roundHalfUp(netPaise * pct, 100);
    return { taxable_paise: netPaise, tax_paise: taxPaise };
  }
  const taxable = roundHalfUp(netPaise * 100, 100 + pct);
  return { taxable_paise: taxable, tax_paise: netPaise - taxable };
}

/** The whole bill: Σ lines, − discount (capped at the subtotal), then tax per the venue's mode. */
export function posBill(input: {
  lines: readonly PosLineInput[];
  discount?: PosDiscount | null;
  tax?: PosTax | null;
}): PosBill {
  const subtotal = sum(input.lines.map((line) => posLinePaise(line).line_paise));
  const discount = posDiscountPaise(subtotal, input.discount);
  const net = subtotal - discount;
  const { taxable_paise, tax_paise } = posTax(net, input.tax);
  return {
    subtotal_paise: subtotal,
    discount_paise: discount,
    net_paise: net,
    taxable_paise,
    tax_paise,
    total_paise: taxable_paise + tax_paise,
  };
}

/** The bill in `shares` equal parts; the paise that do not divide go to the last share. */
export function posSplitEqual(totalPaise: number, shares: number): number[] {
  const total = assertPaise(totalPaise, 'total_paise');
  if (!Number.isInteger(shares) || shares < 1 || shares > 50) refuse('shares', 'Split into 1 to 50 shares');
  const each = Math.floor(total / shares);
  return Array.from({ length: shares }, (_, index) => (index === shares - 1 ? total - each * (shares - 1) : each));
}

/** Amounts the guests named, and what is still due after them. Never more than the bill. */
export function posSplitByAmount(totalPaise: number, amounts: readonly number[]): { parts: number[]; remaining_paise: number } {
  const total = assertPaise(totalPaise, 'total_paise');
  const parts = amounts.map((paise) => assertPaise(paise, 'amounts'));
  const named = sum(parts);
  if (named > total) refuse('amounts', 'The amounts add up to more than the bill');
  return { parts, remaining_paise: total - named };
}

/**
 * The bill split by who had what: each share is its lines' share of the
 * subtotal, applied to the total (so discount and tax are shared the same
 * way), largest remainders taking the odd paise — the shares always add up
 * to the total exactly. Every line belongs to exactly one share.
 */
export function posSplitByItems(linePaise: readonly number[], groups: readonly (readonly number[])[], totalPaise: number): number[] {
  const total = assertPaise(totalPaise, 'total_paise');
  const lines = linePaise.map((paise) => assertPaise(paise, 'items'));
  const seen = groups.flat();
  const everyLineOnce = seen.length === lines.length && new Set(seen).size === lines.length;
  if (!everyLineOnce || seen.some((index) => !Number.isInteger(index) || index < 0 || index >= lines.length)) {
    refuse('items', 'Put every item in exactly one share');
  }
  const subtotal = BigInt(sum(lines));
  if (subtotal === 0n) return posSplitEqual(total, groups.length);
  // BigInt: a share's lines × the total can pass Number's exact range on a large bill.
  const raw = groups.map((group) => BigInt(sum(lines.filter((_, index) => group.includes(index)))) * BigInt(total));
  const shares = raw.map((value) => Number(value / subtotal));
  const order = raw
    .map((value, index) => ({ index, rest: value % subtotal }))
    .sort((a, b) => (a.rest === b.rest ? a.index - b.index : Number(b.rest - a.rest)));
  const bumped = new Set(order.slice(0, total - sum(shares)).map(({ index }) => index));
  return shares.map((share, index) => (bumped.has(index) ? share + 1 : share));
}

/** Cash handed over against what is due: the change. Less than what is due is refused. */
export function posCashChange(duePaise: number, tenderedPaise: number): number {
  const due = assertPaise(duePaise, 'total_paise');
  const tendered = assertPaise(tenderedPaise, 'tendered_paise');
  if (tendered < due) refuse('tendered_paise', 'The cash received is less than the amount due');
  return tendered - due;
}

/** What the bill still needs after the payments already in. More than the bill is refused. */
export function posRemainingDue(totalPaise: number, paidPaise: readonly number[]): number {
  const total = assertPaise(totalPaise, 'total_paise');
  const paid = sum(paidPaise.map((paise) => assertPaise(paise, 'payments')));
  if (paid > total) refuse('payments', 'The payments add up to more than the bill');
  return total - paid;
}

/** A shift's money by method and in all. */
export function posShiftTotals(payments: readonly { method: PosPaymentMethod; amount_paise: number }[]) {
  const by = (method: PosPaymentMethod) =>
    sum(payments.filter((payment) => payment.method === method).map((payment) => assertPaise(payment.amount_paise, 'payments')));
  const upi = by('UPI');
  const cash = by('CASH');
  const card = by('CARD');
  return { upi_paise: upi, cash_paise: cash, card_paise: card, total_paise: upi + cash + card };
}

/** Cash the drawer should hold: opening + cash kept from sales − cash refunds paid − other cash paid out. */
export function posExpectedCash(shift: PosShiftCash): number {
  return (
    assertPaise(shift.opening_paise, 'opening_paise') +
    assertPaise(shift.cash_sales_paise, 'cash_sales_paise') -
    assertPaise(shift.cash_refunds_paise, 'cash_refunds_paise') -
    assertPaise(shift.cash_paid_out_paise ?? 0, 'cash_paid_out_paise')
  );
}

/** Counted − expected: positive is extra cash in the drawer, negative is cash short. */
export function posCashDifference(countedPaise: number, expectedPaise: number): number {
  if (!Number.isSafeInteger(expectedPaise)) refuse('total_paise', 'The expected cash is not a whole amount');
  return assertPaise(countedPaise, 'counted_paise') - expectedPaise;
}
