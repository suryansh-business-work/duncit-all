import { z } from 'zod';
import { DIGITS } from '@duncit/regex';
import type { VenueSmartT } from './copy';

/** A staff PIN's bounds — the server's POS_PIN_MIN / POS_PIN_MAX (venuePos.constants.ts). */
export const PIN_MIN = 4;
export const PIN_MAX = 6;

/** A staff PIN as the server checks it: digits only (DIGITS), 4 to 6 long. */
export const pinRule = (t: VenueSmartT) =>
  z
    .string()
    .min(1, t('venueSmartWebPos.pin.required'))
    .regex(DIGITS, t('venueSmartWebPos.pin.digits'))
    .min(PIN_MIN, t('venueSmartWebPos.pin.length', { vars: { min: PIN_MIN, max: PIN_MAX } }))
    .max(PIN_MAX, t('venueSmartWebPos.pin.length', { vars: { min: PIN_MIN, max: PIN_MAX } }));

/** A reason the server keeps with a void, a discount or a refund (POS_LIMITS.reason). */
export const REASON_MAX = 200;

export const reasonRule = (t: VenueSmartT) =>
  z
    .string()
    .trim()
    .min(1, t('venueSmartWebPos.common.reasonRequired'))
    .max(REASON_MAX, t('venueSmartWebPos.common.reasonTooLong', { vars: { max: REASON_MAX } }));
