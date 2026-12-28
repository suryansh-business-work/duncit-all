import { Alert } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { fmt } from '../payment-logs-page/helpers';
import type { ReleasedPayout } from './queries';

interface Props {
  copyKey: 'finance.payment.payoutsReleased' | 'finance.payment.refundedAfterPayout';
  payouts: readonly ReleasedPayout[] | null | undefined;
  currencySymbol: string;
}

/** Says how much a booking's pod had already paid out. Nothing when it paid nobody. */
export default function PayoutsReleasedAlert({ copyKey, payouts, currencySymbol }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!payouts?.length) return null;
  const amount = payouts.reduce((sum, payout) => sum + payout.amount, 0);
  return <Alert severity="warning">{t(copyKey, { vars: { amount: fmt(amount, currencySymbol) } })}</Alert>;
}
