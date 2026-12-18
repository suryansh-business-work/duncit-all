import { z } from 'zod';
import type { VenueSmartT } from '../../shared/copy';
import { reasonRule } from '../../shared/pin';

/** Why — kept with a void or a turned-down refund. */
export const makeReasonSchema = (t: VenueSmartT) => z.object({ reason: reasonRule(t) });

export type ReasonValues = z.infer<ReturnType<typeof makeReasonSchema>>;

export const REASON_DEFAULTS: ReasonValues = { reason: '' };
