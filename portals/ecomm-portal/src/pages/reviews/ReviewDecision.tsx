import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { StatusChip, type StatusColorMap } from '@duncit/ui';
import type { ReviewStatus } from '@duncit/gql-types';
import { useTranslation } from '@duncit/shell';

const STATUS_KEYS: Record<ReviewStatus, string> = {
  PENDING: 'ecommPortal.reviews.pending',
  APPROVED: 'ecommPortal.reviews.approved',
  REJECTED: 'ecommPortal.reviews.rejected',
};
const STATUS_COLORS: StatusColorMap = { PENDING: 'warning', APPROVED: 'success', REJECTED: 'default' };

interface ReviewDecisionProps {
  status: ReviewStatus;
  /** Who wrote it, so each button says whose review it decides. */
  name: string;
  busy?: boolean;
  onDecide: (status: ReviewStatus) => void;
}

/** Whether a review shows on the store, and the buttons that change it. */
export default function ReviewDecision({ status, name, busy, onDecide }: Readonly<ReviewDecisionProps>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', py: 0.5 }}>
      <StatusChip status={status} label={t(STATUS_KEYS[status])} colorMap={STATUS_COLORS} />
      {status !== 'APPROVED' && (
        <DuncitButton size="small" variant="contained" disabled={busy} aria-label={t('ecommPortal.reviews.approveNamed', { vars: { name } })} onClick={() => onDecide('APPROVED')}>
          {t('ecommPortal.reviews.approve')}
        </DuncitButton>
      )}
      {status !== 'REJECTED' && (
        <DuncitButton size="small" variant="outlined" disabled={busy} aria-label={t('ecommPortal.reviews.rejectNamed', { vars: { name } })} onClick={() => onDecide('REJECTED')}>
          {t(status === 'APPROVED' ? 'ecommPortal.reviews.hide' : 'ecommPortal.reviews.reject')}
        </DuncitButton>
      )}
    </Stack>
  );
}
