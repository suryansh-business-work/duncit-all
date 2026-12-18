import { posCashDifference, posExpectedCash } from '@duncit/venue-food/pos';

import type { VsPosShiftFragment } from '@/generated/graphql/graphql';

import { rupeesToPaise } from './money';

type Shift = Pick<VsPosShiftFragment, 'opening_cash_paise' | 'expected_cash_paise' | 'totals'>;

const NO_TOTALS = {
  upi_paise: 0,
  cash_paise: 0,
  card_paise: 0,
  total_paise: 0,
  cash_refunds_paise: 0,
};

/** The shift's takings, or none yet. */
export const shiftTotals = (shift: Shift) => shift.totals ?? NO_TOTALS;

/** Cash the drawer should hold: the server's figure, else the shared POS math on the shift's own numbers. */
export function expectedCash(shift: Shift): number {
  if (shift.expected_cash_paise !== null) return shift.expected_cash_paise;
  const totals = shiftTotals(shift);
  return posExpectedCash({
    opening_paise: shift.opening_cash_paise,
    cash_sales_paise: totals.cash_paise,
    cash_refunds_paise: totals.cash_refunds_paise,
  });
}

/** Counted less expected for what was typed; null while it is not a whole amount. */
export function countedDifference(expectedPaise: number, countedText: string): number | null {
  const counted = rupeesToPaise(countedText);
  return counted === null ? null : posCashDifference(counted, expectedPaise);
}

/** How the drawer came out, as a copy key: it matches, is short or has extra. */
export const differenceKey = (difference: number) => {
  if (difference === 0) return 'venueSmartPos.close.matches';
  return difference < 0 ? 'venueSmartPos.close.short' : 'venueSmartPos.close.extra';
};

/** A closed shift's counted less expected (none recorded reads as level). */
export const closedDifference = (shift: Pick<VsPosShiftFragment, 'difference_paise'>) =>
  shift.difference_paise ?? 0;
