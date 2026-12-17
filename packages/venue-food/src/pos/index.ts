/**
 * `@duncit/venue-food/pos` — Venue Smart's POS money math, framework-free (no
 * React, no MUI), so the Studio app's Tamagui register imports it without
 * pulling in the package's MUI tools. The server keeps an identical copy held
 * to the same fixture (see pos-math.ts).
 */
export {
  POS_MAX_PAISE,
  POS_MAX_QTY,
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
  type PosBill,
  type PosDiscount,
  type PosLineInput,
  type PosMathField,
  type PosPaymentMethod,
  type PosShiftCash,
  type PosTax,
  type PosTaxMode,
} from './pos-math';
