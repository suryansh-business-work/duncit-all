import { Alert, Card, CardContent, Divider, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { WalletLedgerRow } from '@duncit/ui';
import { walletTransactionView } from '@duncit/utils';
import { useLedgerFormat, type WalletTransaction } from './helpers';
import PayoutStatementDownload from './PayoutStatementDownload';
import CommissionInvoiceDownload from './CommissionInvoiceDownload';

interface Props {
  transactions: WalletTransaction[];
  currency: string;
}

export default function TransactionsCard({ transactions, currency }: Readonly<Props>) {
  const { t } = useTranslation();
  const format = useLedgerFormat(currency);
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700, mb: 1 }}>
          {t('withdraw.ledger.transactions')}
        </Typography>
        <Divider />
        {transactions.length === 0 ? (
          <Alert severity="info" sx={{ mt: 1.5 }} data-testid="wallet-transactions-empty">
            {t('partners.walletPage.yourPayoutsWillShowUpHere')}
          </Alert>
        ) : (
          transactions.map((txn) => (
            <WalletLedgerRow key={txn.id} testId={`wallet-transaction-${txn.id}`} view={walletTransactionView(txn, format)}>
              {txn.has_payout_statement ? <PayoutStatementDownload transactionId={txn.id} /> : null}
              {txn.commission_invoice_release_id ? (
                <CommissionInvoiceDownload transactionId={txn.id} releaseDocId={txn.commission_invoice_release_id} />
              ) : null}
            </WalletLedgerRow>
          ))
        )}
      </CardContent>
    </Card>
  );
}
