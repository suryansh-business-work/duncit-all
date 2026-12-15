/**
 * `@duncit/verification` — the account-verification rules, framework-free.
 *
 * Import this root anywhere: the native Tamagui screen, mWeb, the partner
 * console, a Node test. Nothing here touches React, MUI or Tamagui.
 * The MUI cards live behind `@duncit/verification/mui`.
 */
export type {
  AddressInput,
  ContactField,
  AddressValues,
  BankCheckState,
  BankInput,
  BankMethod,
  BankValues,
  DocumentNumberValues,
  OtpValues,
  VendorCheckState,
  Verification,
  VerificationBank,
  VerificationBankCheck,
  VerificationAddress,
  VerificationStatus,
  VerificationTone,
  VerificationTranslate,
  VerificationType,
  VerificationOptions,
  VerificationVendorCheck,
} from './types';

export {
  ALL_VERIFICATION_TYPES,
  bankAttemptsExhausted,
  bankCheckNoteKey,
  CONTACT_NUMBER_COPY,
  isBankCheckInProgress,
  isContactField,
  isVerificationLocked,
  isVerificationSettled,
  rejectReasonOf,
  STATUS_META,
  TONE_CHIP_COLOR,
  TONE_HEX,
  uploadLabelKey,
  VERIFICATION_LABEL_KEYS,
  vendorCheckNoteKey,
} from './labels';

export {
  BANK_RECORD_SOURCES,
  canStartRecordCheck,
  RECORD_CHECK_META,
  type BankRecordSource,
  type RecordBankCheck,
  type RecordCheckStatus,
} from './recordCheck';

export { base64ByteSize, DOCUMENT_ACCEPT, isDocumentTooLarge, MAX_DOC_BYTES } from './documents';

export { submissionErrorMessage } from './error-message';

export {
  ADDRESS_FIELDS,
  ADDRESS_ROWS,
  addressValuesFrom,
  blankAddressValues,
  buildAddressInput,
  isAddressComplete,
  makeAddressSchema,
  type AddressField,
  type AddressSchema,
} from './address.form';

export {
  BANK_METHOD_LABEL_KEYS,
  BANK_METHODS,
  bankSummary,
  bankValuesFrom,
  blankDocumentNumberValues,
  blankOtpValues,
  buildBankInput,
  documentNumberCopy,
  DOCUMENT_NUMBER_CONFIG,
  makeBankSchema,
  makeDocumentNumberSchema,
  makeOtpSchema,
  normalizePan,
  verificationOnFile,
  type DocumentNumberConfig,
} from './kyc.form';

export {
  DAILY_CHECKS_RANGE,
  KYC_VENDOR_MODES,
  logActionKey,
  logOutcomeKey,
  logOutcomeTone,
  logVendorKey,
  VERIFICATION_LOG_ACTIONS,
  VERIFICATION_LOG_OUTCOMES,
  VERIFICATION_LOG_VENDORS,
  type KycVendorMode,
  type VerificationLogAction,
  type VerificationLogOutcome,
  type VerificationLogRow,
  type VerificationLogVendor,
} from './logs';
export { otpStepCopy, type OtpStepCopy, type OtpStepProps } from './otp-step';
