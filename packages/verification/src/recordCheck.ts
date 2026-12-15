import type { VerificationTone } from './types';

/**
 * The ₹1 check of the payout account saved on a partner record (host, venue,
 * e-commerce brand, club admin) — framework-free, so the portals, mWeb and the
 * native app read the same statuses and say the same words.
 */
export const BANK_RECORD_SOURCES = ['HOST', 'VENUE', 'ECOMM_BRAND', 'CLUB_ADMIN'] as const;
export type BankRecordSource = (typeof BANK_RECORD_SOURCES)[number];

/** COMPLETED is a check from before its answer was stored; the server never returns it for a record. */
export type RecordCheckStatus = 'NOT_VERIFIED' | 'IN_PROGRESS' | 'VERIFIED' | 'NAME_MISMATCH' | 'FAILED' | 'COMPLETED';

export interface RecordBankCheck {
  source: BankRecordSource;
  record_id: string;
  can_check: boolean;
  status: RecordCheckStatus;
  account_holder_name: string;
  registered_name: string;
  destination_last4: string;
  failure_reason: string;
  checked_at: string | null;
}

/** Chip copy and weight per status — one table, read by every surface. */
export const RECORD_CHECK_META: Record<RecordCheckStatus, { labelKey: string; tone: VerificationTone }> = {
  NOT_VERIFIED: { labelKey: 'verification.recordCheck.notVerified', tone: 'neutral' },
  IN_PROGRESS: { labelKey: 'verification.recordCheck.inProgress', tone: 'pending' },
  VERIFIED: { labelKey: 'verification.recordCheck.verified', tone: 'success' },
  NAME_MISMATCH: { labelKey: 'verification.recordCheck.nameMismatch', tone: 'pending' },
  FAILED: { labelKey: 'verification.recordCheck.failed', tone: 'error' },
  COMPLETED: { labelKey: 'verification.recordCheck.completed', tone: 'neutral' },
};

/** The check may be sent: details are complete, nothing is running, and the account is not already verified. Pure. */
export function canStartRecordCheck(check: Pick<RecordBankCheck, 'can_check' | 'status'>): boolean {
  return check.can_check && check.status !== 'IN_PROGRESS' && check.status !== 'VERIFIED';
}
