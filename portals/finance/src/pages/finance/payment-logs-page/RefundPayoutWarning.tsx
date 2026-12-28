import { useQuery } from '@apollo/client/react';
import { Alert } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import PayoutsReleasedAlert from '../payment-detail-page/PayoutsReleasedAlert';
import type { ReleasedPayout } from '../payment-detail-page/queries';
import { RELEASED_PAYOUTS } from './queries';

interface Props {
  paymentDocId: string;
  currencySymbol: string;
}

/** Before a refund: whether the pod has already paid its venue, host or club admin. */
export default function RefundPayoutWarning({ paymentDocId, currencySymbol }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, error } = useQuery<{ paymentDetail: { released_payouts: ReleasedPayout[] } }>(RELEASED_PAYOUTS, {
    variables: { id: paymentDocId },
    fetchPolicy: 'network-only',
  });
  if (error) return <Alert severity="info">{t('finance.payment.payoutsCheckFailed')}</Alert>;
  return (
    <PayoutsReleasedAlert
      copyKey="finance.payment.payoutsReleased"
      payouts={data?.paymentDetail.released_payouts}
      currencySymbol={currencySymbol}
    />
  );
}
