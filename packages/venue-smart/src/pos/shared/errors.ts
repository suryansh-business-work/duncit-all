import { firstGraphQLError, parseApiError } from '@duncit/utils';
import type { VenueSmartT } from './copy';

/** The codes the POS server answers with that have their own sentence. */
const POS_CODES = new Set([
  'POS_CONFLICT',
  'POS_ORDER_CLOSED',
  'POS_APPROVAL_REQUIRED',
  'POS_PIN_INVALID',
  'POS_PIN_LOCKED',
  'POS_SHIFT_REQUIRED',
  'POS_SHIFT_ALREADY_OPEN',
  'POS_OVERPAYMENT',
  'POS_REFUND_EXCEEDS',
  'POS_PAYMENT_ACCOUNT_MISSING',
  'POS_DISH_UNAVAILABLE',
]);

/** The `extensions.code` of a failed call, or '' when it carried none (a network failure). */
export function posErrorCode(err: unknown): string {
  const code = firstGraphQLError(err)?.extensions?.code;
  return typeof code === 'string' ? code : '';
}

/** The server said this Venue Smart feature is switched off. */
export const isFeatureDisabled = (err: unknown): boolean => posErrorCode(err) === 'FEATURE_DISABLED';

/** The server wants a manager's PIN before it does this. */
export const needsApproval = (err: unknown): boolean => posErrorCode(err) === 'POS_APPROVAL_REQUIRED';

/** A plain sentence for a failed POS call: ours for a code we know, else the server's own. */
export function posErrorMessage(t: VenueSmartT, err: unknown): string {
  const code = posErrorCode(err);
  if (POS_CODES.has(code)) return t(`venueSmartWebPos.errors.${code}`);
  return parseApiError(err, t('venueSmartWebPos.errors.generic'));
}
