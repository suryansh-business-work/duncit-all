import { errorCode } from '@/utils/errors';

/** Where POS failures are logged. Never with a PIN, a token or a payment secret. */
export const POS_LOG = 'venue-smart-pos';

/** The server's answers a POS screen reacts to (venuePos.constants POS_ERROR). */
export const POS_CODES = {
  off: 'FEATURE_DISABLED',
  approval: 'POS_APPROVAL_REQUIRED',
  pinInvalid: 'POS_PIN_INVALID',
  pinLocked: 'POS_PIN_LOCKED',
} as const;

/** The feature is switched off in the Tech portal. */
export const isPosOff = (error: unknown) => errorCode(error) === POS_CODES.off;

/** The server wants a manager's (or the opening cashier's) PIN for this write. */
export const needsApproval = (error: unknown) => errorCode(error) === POS_CODES.approval;

/** A PIN that was wrong or is locked: the PIN step stays open to try again. */
export const isPinRefused = (error: unknown) => {
  const code = errorCode(error);
  return code === POS_CODES.pinInvalid || code === POS_CODES.pinLocked;
};
