import { Alert, Typography } from '@mui/material';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useTranslation } from '../../i18n/useTranslation';

export const REFUND_DAYS = gql`
  query RefundDays {
    publicFinanceSettings {
      refund_processing_days
    }
  }
`;

/** What happens to money that was taken, with the refund time Finance has set. Until it loads, no time is promised. */
export default function DeductedNotice() {
  const { t } = useTranslation();
  const { data } = useQuery<{ publicFinanceSettings: { refund_processing_days: number } }>(REFUND_DAYS);
  const days = data?.publicFinanceSettings.refund_processing_days;
  return (
    <Alert severity="info" icon={false} data-testid="payment-deducted-notice">
      <Typography variant="body2">
        {days ? t('mweb.payment.deductedNoticeDays', { count: days }) : t('mweb.payment.deductedNotice')}
      </Typography>
    </Alert>
  );
}
