import { useState } from 'react';
import { Link, Stack, TextField, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { StatusChip, type StatusColorMap } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { isKycReviewable, KYC_TYPES, KycDetail, kycDetailText, type KycFields } from './VerificationKycDetail';

export interface VerificationAddress {
  line1?: string | null;
  line2?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  country?: string | null;
}

export type VerificationType = 'IDENTITY' | 'ADDRESS' | 'EMAIL' | 'PHONE' | 'WHATSAPP' | 'AADHAAR' | 'PAN' | 'BANK_ACCOUNT';

/** Proved by a code to the number on the account, so the number is the detail. */
const CONTACT_TYPES = new Set<VerificationType>(['PHONE', 'WHATSAPP']);

export interface VerificationItem extends KycFields {
  type: VerificationType;
  status: string;
  document_url?: string | null;
  address?: VerificationAddress | null;
  reject_reason?: string | null;
  /** PHONE / WHATSAPP: the number on file. */
  contact_number?: string | null;
}

export const TYPE_LABELS: Record<VerificationType, string> = {
  IDENTITY: 'Identity',
  ADDRESS: 'Address',
  EMAIL: 'Email',
  PHONE: 'Phone number',
  WHATSAPP: 'WhatsApp number',
  AADHAAR: 'Aadhaar',
  PAN: 'PAN',
  BANK_ACCOUNT: 'Bank account / UPI',
};

const STATUS_LABEL: Record<string, string> = {
  NOT_SUBMITTED: 'Not Verified',
  PENDING: 'Under Review',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  VERIFIED_BY_APP: 'Verified by the App',
};

const STATUS_COLOR: StatusColorMap = {
  NOT_SUBMITTED: 'default',
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'error',
  VERIFIED_BY_APP: 'success',
};

export const statusLabel = (status: string) => STATUS_LABEL[status] ?? status;

export const renderStatusCell = (item: VerificationItem) => (
  <StatusChip status={item.status} label={statusLabel(item.status)} colorMap={STATUS_COLOR} />
);

const addressLines = (address: VerificationAddress) =>
  [
    address.line1,
    address.line2,
    [address.city, address.state, address.pincode].filter(Boolean).join(' '),
    address.country,
  ].filter((line) => Boolean(line?.trim()));

export const detailValue = (item: VerificationItem) => {
  if (KYC_TYPES.has(item.type)) return kycDetailText(item);
  if (item.type === 'ADDRESS') return item.address ? addressLines(item.address).join(', ') : '';
  if (CONTACT_TYPES.has(item.type)) return item.contact_number ?? '';
  return item.document_url ?? '';
};

const EmptyDetail = () => (
  <Typography variant="caption" component="span" sx={{
    color: "text.secondary"
  }}>
    —
  </Typography>
);

export const renderDetailCell = (item: VerificationItem) => {
  if (KYC_TYPES.has(item.type)) return <KycDetail item={item} />;
  if (CONTACT_TYPES.has(item.type)) {
    if (!item.contact_number) return <EmptyDetail />;
    return (
      <Typography variant="body2" component="span">
        {item.contact_number}
      </Typography>
    );
  }
  if (item.type === 'ADDRESS') {
    const joined = item.address ? addressLines(item.address).join(', ') : '';
    if (!joined) return <EmptyDetail />;
    return (
      <Typography variant="body2" noWrap title={joined} component="span">
        {joined}
      </Typography>
    );
  }
  if (!item.document_url) return <EmptyDetail />;
  return (
    <Link href={item.document_url} target="_blank" rel="noopener">
      View
    </Link>
  );
};

export type ReviewStatus = 'APPROVED' | 'REJECTED';

interface ReviewCellProps {
  item: VerificationItem;
  saving: boolean;
  onAct: (type: VerificationType, status: ReviewStatus, reason: string) => void;
}

const NoReview = () => (
  <Typography variant="caption" component="span" sx={{
    color: "text.secondary"
  }}>
    No review needed
  </Typography>
);

/** Per-row Approve/Reject controls with a local reject-reason input. State lives
 * in the cell so typing never rebuilds the parent table's column defs. */
export function ReviewCell({ item, saving, onAct }: Readonly<ReviewCellProps>) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  // Aadhaar, PAN and a bank account whose name the bank holds differently.
  if (KYC_TYPES.has(item.type) && !isKycReviewable(item)) return <NoReview />;
  const reviewable = item.type === 'IDENTITY' || item.type === 'ADDRESS' || KYC_TYPES.has(item.type);
  // EMAIL, PHONE and WHATSAPP are verified by the app, so never ours to decide.
  if (!reviewable) return <NoReview />;
  // Already decided. Leaving Approve and Reject on a settled row invites a
  // second verdict on a document that has already been judged, and silently
  // rewrites who reviewed it and when — so the row goes quiet once it is done.
  // Never submitted: there is no document to judge (the server refuses it too).
  if (item.status !== 'PENDING') return <NoReview />;
  return (
    <Stack
      direction="row"
      spacing={1}
      component="span"
      sx={{
        justifyContent: "flex-end",
        alignItems: "center"
      }}>
      <TextField
        size="small"
        placeholder={t('admin.verification.rejectReason')}
        slotProps={{ htmlInput: { 'aria-label': t('admin.verification.rejectReason'), 'data-testid': 'verification-reject-reason' } }}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        sx={{ width: 160 }}
      />
      <DuncitButton
        size="small"
        color="success"
        variant="outlined"
        disabled={saving}
        onClick={() => onAct(item.type, 'APPROVED', reason)}
      >
        Approve
      </DuncitButton>
      <DuncitButton
        size="small"
        color="error"
        variant="outlined"
        disabled={saving}
        onClick={() => onAct(item.type, 'REJECTED', reason)}
      >
        Reject
      </DuncitButton>
    </Stack>
  );
}
