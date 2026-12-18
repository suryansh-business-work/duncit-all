import { z } from 'zod';
import type { VenueSmartT } from '../../shared/copy';
import { rupeesRule } from '../../shared/moneyRules';

/** POS_LIMITS.note: a closing note's bound. */
export const SHIFT_NOTE_MAX = 300;

/** Opening the till: the cash in the drawer, or empty for what the last shift counted. */
export const makeOpenShiftSchema = (t: VenueSmartT) => z.object({ opening_cash: rupeesRule(t, { allowZero: true, optional: true }) });
export type OpenShiftValues = z.infer<ReturnType<typeof makeOpenShiftSchema>>;
export const OPEN_SHIFT_DEFAULTS: OpenShiftValues = { opening_cash: '' };

/** Closing the till: the cash counted (₹0 allowed) and an optional note. */
export const makeCloseShiftSchema = (t: VenueSmartT) =>
  z.object({
    counted_cash: rupeesRule(t, { allowZero: true }),
    note: z
      .string()
      .trim()
      .max(SHIFT_NOTE_MAX, t('venueSmartWebPos.common.reasonTooLong', { vars: { max: SHIFT_NOTE_MAX } })),
  });
export type CloseShiftValues = z.infer<ReturnType<typeof makeCloseShiftSchema>>;
export const CLOSE_SHIFT_DEFAULTS: CloseShiftValues = { counted_cash: '', note: '' };
