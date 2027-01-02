import { Alert, Card, CardContent, Divider, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { WalletLedgerRow } from '@duncit/ui';
import { walletWithdrawalView } from '@duncit/utils';
import { useLedgerFormat, type WalletWithdrawal } from './helpers';

interface Props {
  withdrawals: WalletWithdrawal[];
  currency: string;
}

/** An id line: full, wrapping and selectable, so it can be copied into a bank or Razorpay search. */
const PAYOUT_REF_SX = { color: 'text.secondary', display: 'block', wordBreak: 'break-all', userSelect: 'text' } as const;

export default function WithdrawalsCard({ withdrawals, currency }: Readonly<Props>) {
  const { t } = useTranslation();
  const format = useLedgerFormat(currency);
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700, mb: 1 }}>
          {t('withdraw.ledger.withdrawals')}
        </Typography>
        <Divider />
        {withdrawals.length === 0 ? (
          <Alert severity="info" sx={{ mt: 1.5 }} data-testid="wallet-withdrawals-empty">
            {t('partners.walletPage.noWithdrawalsYet')}
          </Alert>
        ) : (
          withdrawals.map((w) => (
            <WalletLedgerRow key={w.id} testId={`wallet-withdrawal-${w.id}`} view={walletWithdrawalView(w, format)}>
              {/* The payment's own ids, once Razorpay and the bank have them. */}
              {w.razorpay_payout_id ? (
                <Typography variant="caption" sx={PAYOUT_REF_SX} data-testid={`wallet-withdrawal-payout-${w.id}`}>
                  {t('withdraw.history.paymentId', { vars: { id: w.razorpay_payout_id } })}
                </Typography>
              ) : null}
              {w.payout_utr ? (
                <Typography variant="caption" sx={PAYOUT_REF_SX} data-testid={`wallet-withdrawal-utr-${w.id}`}>
                  {t('withdraw.history.utr', { vars: { utr: w.payout_utr } })}
                </Typography>
              ) : null}
            </WalletLedgerRow>
          ))
        )}
      </CardContent>
    </Card>
  );
}
