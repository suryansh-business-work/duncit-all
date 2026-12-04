/**
 * Why a call was not placed, for the portal and the app to act on (for
 * example, a "Configure Twilio" or "Configure Vobiz" link for a
 * *_NOT_CONFIGURED code). The message stays the human-readable reason for
 * older clients that only read it.
 */
export type CallErrorCode =
  | 'TWILIO_NOT_CONFIGURED'
  | 'VOBIZ_NOT_CONFIGURED'
  | 'NO_AGENT_NUMBER'
  | 'INVALID_AGENT_NUMBER'
  | 'INVALID_CONTACT_NUMBER'
  | 'PROMPT_MISSING'
  | 'TWILIO_REJECTED'
  | 'VOBIZ_REJECTED';

export const refused = (code: CallErrorCode, message: string) => ({ ok: false as const, message, log: null, code });

export const invalidContact = (to: string) =>
  refused(
    'INVALID_CONTACT_NUMBER',
    `The customer number (${to || 'empty'}) is not a valid phone number. Fix the lead's contact mobile and try again.`
  );

export const errorMessage = (err: unknown) => (err instanceof Error ? err.message : '');
