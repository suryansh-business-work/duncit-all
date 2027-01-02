/**
 * `@duncit/verification/mui` — the verification cards mWeb and the portals render.
 *
 * The native app does NOT import this subpath: it renders the same rules from
 * the package root through its own Tamagui view (rule 40 — share the logic,
 * never the UI).
 */
export { default as VerificationCards } from './VerificationCards';
export { default as VerificationRows } from './VerificationRows';
export { default as VerificationCardShell } from './VerificationCardShell';
export { default as IdentityCard } from './IdentityCard';
export { default as AddressCard } from './AddressCard';
export { default as EmailCard } from './EmailCard';
export { default as DocumentNumberCard } from './DocumentNumberCard';
export { default as BankAccountCard } from './BankAccountCard';
export { default as AadhaarOtpCard } from './AadhaarOtpCard';
export { default as ContactNumberCard } from './ContactNumberCard';
export { default as RecordBankCheck } from './RecordBankCheck';
export { default as PayoutAccountPicker, payoutAccountText, type PayoutAccountOption } from './PayoutAccountPicker';
export { RECORD_BANK_CHECK, REFRESH_RECORD_BANK_CHECK, START_RECORD_BANK_CHECK } from './recordCheck.queries';
export {
  MY_VERIFICATIONS,
  REFRESH_BANK_VERIFICATION,
  REQUEST_AADHAAR_OTP,
  SUBMIT_AADHAAR_VERIFICATION,
  SUBMIT_ADDRESS_VERIFICATION,
  SUBMIT_BANK_VERIFICATION,
  SUBMIT_PAN_VERIFICATION,
  SUBMIT_VERIFICATION,
  VERIFICATION_OPTIONS,
  VERIFY_AADHAAR_OTP,
  CONFIRM_NUMBER_VERIFICATION_OTP,
  REQUEST_NUMBER_VERIFICATION_OTP,
} from './queries';
export { fallbackT, useTranslation, VERIFICATION_FALLBACK_FLAT, type Translate } from './i18n';
