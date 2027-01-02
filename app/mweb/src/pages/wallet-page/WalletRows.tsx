import type { ReactNode } from 'react';
import { Box, Card, Stack, Typography } from '@mui/material';
import AccountBalanceOutlinedIcon from '@mui/icons-material/AccountBalanceOutlined';
import CallMadeRoundedIcon from '@mui/icons-material/CallMadeRounded';
import CallReceivedRoundedIcon from '@mui/icons-material/CallReceivedRounded';
import { WalletLedgerRow } from '@duncit/ui';
import { walletTransactionView, walletWithdrawalView } from '@duncit/utils';
import GroupLabel from '../../components/GroupLabel';
import { formatDate } from '../../utils/dateFormat';
import CommissionInvoiceDownload from './CommissionInvoiceDownload';
import PayoutStatementDownload from './PayoutStatementDownload';
import { useLedgerFormat } from './useLedgerFormat';
import WithdrawalPayoutRefs from './WithdrawalPayoutRefs';

/** The row's icon: a 40px soft disc. */
const DISC_SX = {
  width: 40,
  height: 40,
  flexShrink: 0,
  borderRadius: '50%',
  display: 'grid',
  placeItems: 'center',
  bgcolor: 'action.hover',
  color: 'text.secondary',
  '& svg': { fontSize: 20 },
} as const;

export const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return formatDate(d) || '—';
};

/** A titled list: the section header, then its rows inside one card — or the
 * one muted line when there is nothing yet. */
export function WalletSection({
  title,
  emptyText,
  testId,
  children,
}: Readonly<{ title: string; emptyText: string; testId?: string; children: ReactNode[] }>) {
  return (
    <Stack spacing={1.5} data-testid={testId}>
      <GroupLabel testId={testId ? `${testId}-header` : undefined} title={title} />
      <Card sx={{ px: 2, py: 0.5 }}>
        {children.length === 0 ? (
          <Typography variant="body2" sx={{ color: 'text.secondary', py: 1.5 }} data-testid={testId ? `${testId}-empty` : undefined}>
            {emptyText}
          </Typography>
        ) : (
          children
        )}
      </Card>
    </Stack>
  );
}

/** One withdrawal: what was asked for and approved, where it goes, when it is
 * due or was paid, and its payout references once Razorpay has them. */
export function WithdrawalRow({ w, currency }: Readonly<{ w: any; currency: string }>) {
  const format = useLedgerFormat(currency);
  const testId = `wallet-withdrawal-${w.id}`;
  return (
    <WalletLedgerRow
      testId={testId}
      view={walletWithdrawalView(w, format)}
      icon={
        <Box sx={DISC_SX}>
          <AccountBalanceOutlinedIcon />
        </Box>
      }
    >
      <WithdrawalPayoutRefs paymentId={w.razorpay_payout_id} utr={w.payout_utr} testId={testId} />
    </WalletLedgerRow>
  );
}

/** One ledger line: what it was, its gross, deductions and net where recorded,
 * its reference, and the payout statement or commission invoice where one exists. */
export function TxnRow({ txn, currency }: Readonly<{ txn: any; currency: string }>) {
  const format = useLedgerFormat(currency);
  const credit = txn.type === 'CREDIT';
  return (
    <WalletLedgerRow
      testId={`wallet-transaction-${txn.id}`}
      view={walletTransactionView(txn, format)}
      icon={<Box sx={DISC_SX}>{credit ? <CallReceivedRoundedIcon /> : <CallMadeRoundedIcon />}</Box>}
    >
      {txn.has_payout_statement ? <PayoutStatementDownload transactionId={txn.id} /> : null}
      {txn.commission_invoice_release_id ? (
        <CommissionInvoiceDownload transactionId={txn.id} releaseDocId={txn.commission_invoice_release_id} />
      ) : null}
    </WalletLedgerRow>
  );
}
