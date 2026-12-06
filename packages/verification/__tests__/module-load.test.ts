/**
 * Both entrypoints load and export what the docs promise.
 *
 * The root is what the native app imports, so this also guards the split: a
 * React or MUI import that slips into the framework-free half breaks the app's
 * Metro build and nothing else, which is a failure that only shows in deploy.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@duncit/media-picker', () => ({
  useImagekitBase64Upload: () => ({ upload: vi.fn(), uploading: false }),
}));

vi.mock('@duncit/ai-monitoring/mui', () => ({
  AiMonitoringChip: () => null,
}));

// A cold import of a whole entrypoint (MUI, Apollo, zod) runs past vitest's 5 s
// default when every suite loads in parallel under coverage.
const COLD_IMPORT_MS = 20_000;

describe('@duncit/verification', () => {
  it('exports the framework-free surface from the root', async () => {
    const mod = await import('../src');
    for (const name of [
      'STATUS_META',
      'TONE_CHIP_COLOR',
      'TONE_HEX',
      'VERIFICATION_LABEL_KEYS',
      'isVerificationLocked',
      'isVerificationSettled',
      'rejectReasonOf',
      'uploadLabelKey',
      'MAX_DOC_BYTES',
      'DOCUMENT_ACCEPT',
      'base64ByteSize',
      'isDocumentTooLarge',
      'ADDRESS_FIELDS',
      'addressValuesFrom',
      'blankAddressValues',
      'buildAddressInput',
      'isAddressComplete',
      'makeAddressSchema',
      'ALL_VERIFICATION_TYPES',
      'isBankCheckInProgress',
      'bankCheckNoteKey',
      'bankAttemptsExhausted',
      'BANK_METHODS',
      'BANK_METHOD_LABEL_KEYS',
      'DOCUMENT_NUMBER_CONFIG',
      'makeBankSchema',
      'makeDocumentNumberSchema',
      'bankValuesFrom',
      'buildBankInput',
      'bankSummary',
      'normalizePan',
      'vendorCheckNoteKey',
      'blankOtpValues',
      'makeOtpSchema',
      'documentNumberCopy',
      'verificationOnFile',
      'DAILY_CHECKS_RANGE',
      'KYC_VENDOR_MODES',
      'logActionKey',
      'logOutcomeKey',
      'logOutcomeTone',
      'logVendorKey',
      'VERIFICATION_LOG_ACTIONS',
      'VERIFICATION_LOG_OUTCOMES',
      'VERIFICATION_LOG_VENDORS',
    ]) {
      expect(mod, name).toHaveProperty(name);
    }
  }, COLD_IMPORT_MS);
});

describe('@duncit/verification/mui', () => {
  it('exports the cards and the operations behind them', async () => {
    const mod = await import('../src/mui');
    for (const name of [
      'VerificationCards',
      'VerificationCardShell',
      'IdentityCard',
      'AddressCard',
      'EmailCard',
      'MY_VERIFICATIONS',
      'SUBMIT_VERIFICATION',
      'SUBMIT_ADDRESS_VERIFICATION',
      'SUBMIT_AADHAAR_VERIFICATION',
      'SUBMIT_PAN_VERIFICATION',
      'SUBMIT_BANK_VERIFICATION',
      'REFRESH_BANK_VERIFICATION',
      'DocumentNumberCard',
      'BankAccountCard',
      'useTranslation',
      'fallbackT',
      'AadhaarOtpCard',
      'VERIFICATION_OPTIONS',
      'REQUEST_AADHAAR_OTP',
      'VERIFY_AADHAAR_OTP',
    ]) {
      expect(mod, name).toHaveProperty(name);
    }
  }, COLD_IMPORT_MS);

  it('keeps the trail table off it, so mWeb (no @duncit/table) can import the cards', async () => {
    const mod = await import('../src/mui');
    expect(mod).not.toHaveProperty('VerificationLogsTable');
  }, COLD_IMPORT_MS);
});

describe('@duncit/verification/logs', () => {
  it('exports the trail table, its columns and its query', async () => {
    const mod = await import('../src/logs-mui');
    for (const name of ['VerificationLogsTable', 'verificationLogColumns', 'VERIFICATION_LOGS_TABLE', 'useVerificationTranslation']) {
      expect(mod, name).toHaveProperty(name);
    }
  }, COLD_IMPORT_MS);
});
