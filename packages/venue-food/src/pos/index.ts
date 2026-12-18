/**
 * `@duncit/venue-food/pos` — Venue Smart's POS money math, framework-free (no
 * React, no MUI), so the Studio app's Tamagui register imports it without
 * pulling in the package's MUI tools. generated/pos-math.ts is GENERATED from
 * the server's venuePos.math.ts (scripts/generate-venue-pos-math.mjs), so the
 * register prices a bill exactly as the server charges it.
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
} from './generated/pos-math';
export {
  POS_SHARE_COUNTS,
  posFirstShare,
  posItemsShare,
  posShareItems,
  posSharesFor,
  type PosShareBill,
  type PosShareLine,
} from './share';
