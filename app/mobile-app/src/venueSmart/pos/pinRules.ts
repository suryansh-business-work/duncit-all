import { DIGITS } from '@duncit/regex';
import { z } from 'zod';

/** A staff PIN's length, the server's POS_PIN_MIN / POS_PIN_MAX (venuePos.constants). */
export const PIN_MIN = 4;
export const PIN_MAX = 6;

type Translate = (key: string, options?: { vars: Record<string, string | number> }) => string;

/** 4 to 6 digits, worded from the copy bundle. */
export function pinSchema(t: Translate) {
  const message = t('venueSmartPos.pin.rule', { vars: { min: PIN_MIN, max: PIN_MAX } });
  return z
    .string()
    .trim()
    .min(PIN_MIN, { error: message })
    .max(PIN_MAX, { error: message })
    .regex(DIGITS, { error: message });
}

/** Who approves and their PIN. */
export function approvalSchema(t: Translate) {
  return z.object({
    staff_id: z.string().min(1, { error: t('venueSmartPos.approval.pickPerson') }),
    pin: pinSchema(t),
  });
}

export type ApprovalValues = z.infer<ReturnType<typeof approvalSchema>>;
