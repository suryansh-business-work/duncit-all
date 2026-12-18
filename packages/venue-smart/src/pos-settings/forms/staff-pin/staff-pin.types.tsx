import { z } from 'zod';
import type { VenueSmartT } from '../../../pos/shared/copy';
import { pinRule } from '../../../pos/shared/pin';

/** A new PIN, typed twice so a slip of the finger is caught before it is saved. */
export const makeStaffPinSchema = (t: VenueSmartT) =>
  z
    .object({ pin: pinRule(t), confirm: z.string() })
    .refine((values) => values.pin === values.confirm, { path: ['confirm'], message: t('venueSmartWebPos.pin.mismatch') });

export type StaffPinValues = z.infer<ReturnType<typeof makeStaffPinSchema>>;

export const STAFF_PIN_DEFAULTS: StaffPinValues = { pin: '', confirm: '' };
