import type { VerificationTone, VerificationType } from './types';

/**
 * The verification trail's vocabulary — the same lists the server's
 * VerificationLog model allows, with the copy each one reads as. Framework-free,
 * so a Tamagui twin can read it too.
 */
export const VERIFICATION_LOG_VENDORS = ['SANDBOX', 'CASHFREE', 'SUREPASS', 'RAZORPAY', 'MANUAL'] as const;
export const VERIFICATION_LOG_ACTIONS = ['PAN_CHECK', 'AADHAAR_OTP', 'AADHAAR_VERIFY', 'BANK_CHECK', 'REVIEW', 'SETTINGS'] as const;
export const VERIFICATION_LOG_OUTCOMES = [
  'SENT',
  'MATCHED',
  'MISMATCH',
  'INVALID',
  'WRONG_OTP',
  'ERROR',
  'IN_PROGRESS',
  'FAILED',
  'APPROVED',
  'REJECTED',
  'CHANGED',
] as const;

export type VerificationLogVendor = (typeof VERIFICATION_LOG_VENDORS)[number];
export type VerificationLogAction = (typeof VERIFICATION_LOG_ACTIONS)[number];
export type VerificationLogOutcome = (typeof VERIFICATION_LOG_OUTCOMES)[number];

/** One line of the trail, as verificationLogsTable answers it. Never a full number or a key. */
export interface VerificationLogRow {
  id: string;
  user_id: string | null;
  user_name: string;
  actor_id: string | null;
  actor_name: string;
  type: VerificationType | null;
  vendor: string;
  action: string;
  outcome: string;
  message: string;
  detail_last4: string;
  test_mode: boolean;
  created_at: string;
}

/** The copy key a vendor / action / outcome reads as; an unknown value reads as itself. */
export const logVendorKey = (vendor: string) => `verification.logs.vendors.${vendor}`;
export const logActionKey = (action: string) => `verification.logs.actions.${action}`;
export const logOutcomeKey = (outcome: string) => `verification.logs.outcomes.${outcome}`;

/** The chip colour an outcome reads in: green for a pass, red for a refusal, amber for "an admin will look". */
export function logOutcomeTone(outcome: string): VerificationTone {
  if (outcome === 'MATCHED' || outcome === 'APPROVED') return 'success';
  if (outcome === 'INVALID' || outcome === 'REJECTED' || outcome === 'FAILED' || outcome === 'WRONG_OTP') return 'error';
  if (outcome === 'MISMATCH' || outcome === 'ERROR' || outcome === 'IN_PROGRESS') return 'pending';
  return 'neutral';
}

/** Onboarding › Verification › Settings: the vendor choices (one at a time) and the daily cap bounds the server holds to. */
export const KYC_VENDOR_MODES = ['NONE', 'SANDBOX', 'CASHFREE', 'SUREPASS'] as const;
export type KycVendorMode = (typeof KYC_VENDOR_MODES)[number];
export const DAILY_CHECKS_RANGE = { min: 1, max: 10 } as const;
