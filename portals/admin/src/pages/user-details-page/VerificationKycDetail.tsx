import { Link, Stack, Typography } from '@mui/material';
import { StatusChip, type StatusColorMap } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';

/** The account behind a BANK_ACCOUNT row — unmasked for the admin review. */
export interface VerificationBankDetail {
  payout_method: string;
  account_holder_name: string;
  account_number: string;
  ifsc_code: string;
  upi_id: string;
}

/** What Razorpay's ₹1 check found. */
export interface VerificationBankCheckDetail {
  state: string;
  registered_name?: string | null;
}

/** The KYC fields a verification row may carry. */
export interface KycFields {
  type: string;
  status: string;
  document_url?: string | null;
  aadhaar_last4?: string | null;
  pan_number?: string | null;
  bank?: VerificationBankDetail | null;
  bank_check?: VerificationBankCheckDetail | null;
  /** What the KYC vendor (Sandbox, Cashfree, Surepass) found for an Aadhaar or PAN. */
  vendor_check?: VerificationBankCheckDetail | null;
}

export const KYC_TYPES = new Set(['AADHAAR', 'PAN', 'BANK_ACCOUNT']);

const CHECK_LABEL_KEYS: Record<string, string> = {
  IN_PROGRESS: 'admin.verification.checkInProgress',
  MATCHED: 'admin.verification.checkMatched',
  MISMATCH: 'admin.verification.checkMismatch',
  FAILED: 'admin.verification.checkFailed',
};

const VENDOR_LABEL_KEYS: Record<string, string> = {
  IN_PROGRESS: 'admin.verification.vendorInProgress',
  MATCHED: 'admin.verification.vendorMatched',
  MISMATCH: 'admin.verification.vendorMismatch',
  INVALID: 'admin.verification.vendorInvalid',
  ERROR: 'admin.verification.vendorError',
};

const CHECK_COLOR: StatusColorMap = {
  IN_PROGRESS: 'warning',
  MATCHED: 'success',
  MISMATCH: 'warning',
  FAILED: 'error',
  INVALID: 'error',
  ERROR: 'warning',
};

/** The one line that names the number or account on file, for search and display. */
export function kycDetailText(item: Readonly<KycFields>): string {
  if (item.type === 'AADHAAR') return item.aadhaar_last4 ? `XXXX XXXX ${item.aadhaar_last4}` : '';
  if (item.type === 'PAN') return item.pan_number ?? '';
  const bank = item.bank;
  if (!bank) return '';
  const where = bank.payout_method === 'UPI' ? [bank.upi_id] : [bank.account_number, bank.ifsc_code];
  return [bank.payout_method, bank.account_holder_name, ...where].filter(Boolean).join(' · ');
}

/**
 * Who decides a KYC row. Aadhaar and PAN wait for an admin once submitted. A
 * bank account is decided by Razorpay's ₹1 check, so an admin only steps in when
 * the bank holds the account under a different name.
 */
export function isKycReviewable(item: Readonly<KycFields>): boolean {
  if (item.status !== 'PENDING') return false;
  if (item.type === 'BANK_ACCOUNT') return item.bank_check?.state === 'MISMATCH';
  return item.type === 'AADHAAR' || item.type === 'PAN';
}

/** The details cell of an Aadhaar, PAN or bank row: the number, the card, what the bank said. */
export function KycDetail({ item }: Readonly<{ item: KycFields }>) {
  const { t } = useTranslation();
  const text = kycDetailText(item);
  const bank = item.type === 'BANK_ACCOUNT';
  const check = bank ? item.bank_check : item.vendor_check;
  const labels = bank ? CHECK_LABEL_KEYS : VENDOR_LABEL_KEYS;
  if (!text && !item.document_url && !check) {
    return (
      <Typography variant="caption" component="span" sx={{ color: 'text.secondary' }}>
        —
      </Typography>
    );
  }
  return (
    <Stack spacing={0.5} component="span" sx={{ py: 0.5 }}>
      {text ? (
        <Typography variant="body2" noWrap title={text} component="span">
          {text}
        </Typography>
      ) : null}
      {item.document_url ? (
        <Link href={item.document_url} target="_blank" rel="noopener">
          {t('admin.verification.viewDocument')}
        </Link>
      ) : null}
      {check?.registered_name ? (
        <Typography variant="caption" component="span" data-testid="verification-registered-name">
          {t(bank ? 'admin.verification.registeredName' : 'admin.verification.vendorRecordName')}: {check.registered_name}
        </Typography>
      ) : null}
      {check ? (
        <StatusChip status={check.state} label={t(labels[check.state] ?? check.state)} colorMap={CHECK_COLOR} />
      ) : null}
    </Stack>
  );
}
