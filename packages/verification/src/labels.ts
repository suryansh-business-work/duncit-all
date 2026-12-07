import type { ContactField, Verification, VerificationStatus, VerificationTone, VerificationType } from './types';

/**
 * Every verification type, in the order the server returns them — what a
 * surface that draws every card passes as `myVerifications(types:)`. Asking
 * for none returns only IDENTITY, ADDRESS and EMAIL, for app versions released
 * before the KYC types, which would not know how to draw them.
 */
export const ALL_VERIFICATION_TYPES: readonly VerificationType[] = [
  'IDENTITY',
  'ADDRESS',
  'EMAIL',
  'PHONE',
  'WHATSAPP',
  'AADHAAR',
  'PAN',
  'BANK_ACCOUNT',
];

/**
 * Localization keys for the verification types (CLAUDE.md rule 38).
 *
 * The package ships keys, never sentences: mWeb rendered `'Identity'` as a
 * literal while the partner console already resolved the same word through the
 * catalogue, so one surface translated and the other did not.
 */
export const VERIFICATION_LABEL_KEYS: Record<VerificationType, string> = {
  IDENTITY: 'verification.typeIdentity',
  ADDRESS: 'verification.typeAddress',
  EMAIL: 'verification.typeEmail',
  PHONE: 'verification.typePhone',
  WHATSAPP: 'verification.typeWhatsapp',
  AADHAAR: 'verification.typeAadhaar',
  PAN: 'verification.typePan',
  BANK_ACCOUNT: 'verification.typeBankAccount',
};

/** True for the rows proved by a code to the account's own number. */
export const isContactField = (type: VerificationType): type is ContactField => type === 'PHONE' || type === 'WHATSAPP';

/** What the PHONE and WHATSAPP cards say, on every surface: the channel is the only difference. */
export const CONTACT_NUMBER_COPY: Record<ContactField, { noteKey: string; missingKey: string; sentKey: string }> = {
  PHONE: { noteKey: 'verification.phoneNote', missingKey: 'verification.noPhone', sentKey: 'verification.codeSentSms' },
  WHATSAPP: { noteKey: 'verification.whatsappNote', missingKey: 'verification.noWhatsapp', sentKey: 'verification.codeSentWhatsapp' },
};

/** Status chip copy and weight — one table, read by every surface. */
export const STATUS_META: Record<
  VerificationStatus,
  { labelKey: string; tone: VerificationTone }
> = {
  NOT_SUBMITTED: { labelKey: 'verification.statusNotSubmitted', tone: 'neutral' },
  PENDING: { labelKey: 'verification.statusPending', tone: 'pending' },
  APPROVED: { labelKey: 'verification.statusApproved', tone: 'success' },
  REJECTED: { labelKey: 'verification.statusRejected', tone: 'error' },
  VERIFIED_BY_APP: { labelKey: 'verification.statusVerifiedByApp', tone: 'success' },
};

/** Tone → MUI `<Chip color>`, for mWeb and the portals. */
export const TONE_CHIP_COLOR: Record<VerificationTone, 'default' | 'warning' | 'success' | 'error'> =
  {
    neutral: 'default',
    pending: 'warning',
    success: 'success',
    error: 'error',
  };

/** Tone → the hex the native chip fills with, matching the app's semantic palette. */
export const TONE_HEX: Record<VerificationTone, string> = {
  neutral: '#9aa0a6',
  pending: '#fb8c00',
  success: '#22c55e',
  error: '#e53935',
};

/** Statuses that mean the verification is finished and the tick turns on. */
const SETTLED = new Set<VerificationStatus>(['APPROVED', 'VERIFIED_BY_APP']);

/**
 * Statuses that take the action control away.
 *
 * Approved is finished; under review is somebody else's turn. Replacing the
 * document or the address mid-review means an admin approves one submission
 * having read another, so the control is gone until there is a verdict — the
 * server refuses the second submission either way.
 */
const LOCKED = new Set<VerificationStatus>(['APPROVED', 'PENDING']);

/** True once the verification is settled — the surface shows a filled tick. */
export function isVerificationSettled(status: VerificationStatus): boolean {
  return SETTLED.has(status);
}

/** True while the user may not submit again — approved, or already under review. */
export function isVerificationLocked(status: VerificationStatus): boolean {
  return LOCKED.has(status);
}

/**
 * The reject reason worth showing: only a REJECTED row carries one.
 *
 * `reject_reason` is optional here because each surface's GraphQL codegen marks
 * selected fields differently — the native app's generated row has it optional.
 * The package accepts what the callers actually hold rather than making three
 * call sites cast.
 */
export function rejectReasonOf(
  item: Readonly<{ status: VerificationStatus; reject_reason?: string | null }>,
): string | null {
  if (item.status !== 'REJECTED') return null;
  return item.reject_reason ?? null;
}

/** The upload button's idle copy — first submission reads differently to a replacement. */
export function uploadLabelKey(status: VerificationStatus): string {
  if (status === 'NOT_SUBMITTED') return 'verification.upload';
  return 'verification.reupload';
}

type BankRow = Readonly<Pick<Verification, 'status' | 'bank_check' | 'bank_attempts_left'>>;

/** True while Razorpay has not answered the ₹1 check yet — the "Check status" moment. */
export function isBankCheckInProgress(item: BankRow): boolean {
  return item.status === 'PENDING' && item.bank_check?.state === 'IN_PROGRESS';
}

/**
 * The note under a bank card's chip, or null. A failed check needs none: its
 * reason is the reject reason the shell already shows.
 */
export function bankCheckNoteKey(item: BankRow): string | null {
  if (isBankCheckInProgress(item)) return 'verification.bankChecking';
  if (item.status === 'PENDING' && item.bank_check?.state === 'MISMATCH') return 'verification.bankMismatch';
  if (item.status === 'APPROVED') return 'verification.bankMatched';
  return null;
}

type VendorRow = Readonly<Pick<Verification, 'status' | 'vendor_check'>>;

/**
 * The note under an Aadhaar or PAN card's chip once a vendor has looked at it,
 * or null. A PAN the records do not hold needs none: its reason is the reject
 * reason the shell already shows.
 */
export function vendorCheckNoteKey(item: VendorRow): string | null {
  const state = item.vendor_check?.state;
  if (!state) return null;
  if (item.status === 'APPROVED' && state === 'MATCHED') return 'verification.vendorMatched';
  if (item.status !== 'PENDING') return null;
  return state === 'MISMATCH' ? 'verification.vendorMismatch' : 'verification.vendorPending';
}

/**
 * True when the daily cap is used up. An unknown count (an older selection that
 * did not ask for it) is not treated as zero — the server refuses anyway.
 */
export function bankAttemptsExhausted(item: BankRow): boolean {
  return item.bank_attempts_left === 0;
}
