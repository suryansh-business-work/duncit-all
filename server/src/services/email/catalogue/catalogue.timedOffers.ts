/**
 * The English copy of a timed coupon offer's phone push
 * (`finance/coupon/timedOffer.service`). In its own file, which imports nothing,
 * so the bundle never depends on the order modules load in.
 */
export const TIMED_OFFER_FALLBACK: Record<string, string> = {
  'email.timedOffer.pushBody': '{message} Code {code}. Valid till {until}.',
};
