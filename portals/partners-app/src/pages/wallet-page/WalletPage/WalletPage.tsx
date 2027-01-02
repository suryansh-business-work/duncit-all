import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import {
  Alert,
  Box,
  Card,
  CardContent,
  CircularProgress,
  Stack,
  Typography,
} from '@mui/material';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import DownloadIcon from '@mui/icons-material/Download';
import { DuncitButton } from '@duncit/buttons';
import { MY_WALLET } from '../queries';
import { StatementForm } from '../statement';
import { WithdrawForm } from '../withdraw';
import { useTranslation } from '@duncit/shell';
import { PageHeader, WalletHoldCard } from '@duncit/ui';
import { walletHoldView } from '@duncit/utils';
import { PAYOUT_LABEL_KEY, fmtDate, useLedgerFormat } from './helpers';
import PayoutCycleCard from './PayoutCycleCard';
import WithdrawalsCard from './WithdrawalsCard';
import TransactionsCard from './TransactionsCard';

/** Partner wallet — balance, payout cycle, withdrawals and transactions, plus a
 * Withdraw dialog. Reuses the per-user myWallet/requestWithdrawal GraphQL that
 * powers the mWeb wallet page. */
export default function WalletPage() {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<any>(MY_WALLET, {
    fetchPolicy: 'cache-and-network',
  });
  const [open, setOpen] = useState(false);
  const [statementOpen, setStatementOpen] = useState(false);
  const format = useLedgerFormat(data?.myWallet?.currency_symbol ?? '₹');

  if (loading && !data) {
    return (
      <Stack
        sx={{
          alignItems: "center",
          py: 8
        }}>
        <CircularProgress aria-label={t('shell.a11y.loading')} />
      </Stack>
    );
  }

  const wallet = data?.myWallet;
  const currency = wallet?.currency_symbol ?? '₹';
  const balance = wallet?.balance ?? 0;
  // The role-wise floor, decided SERVER-SIDE. This console is where Venue
  // Owners, E-Commerce Brands and Club Admins actually withdraw — three of the
  // four roles the minimums apply to — so gating only mWeb and native would
  // leave exactly those people with an enabled button and a raw server error.
  const minWithdrawal = wallet?.min_withdrawal_amount ?? 0;
  const canWithdraw = wallet?.can_withdraw ?? balance > 0;
  const belowMinimum = !canWithdraw && minWithdrawal > 0;
  const payoutKey: string | undefined = PAYOUT_LABEL_KEY[wallet?.payout_mode];
  const transactions = data?.myWalletTransactions ?? [];
  const withdrawals = data?.myWithdrawals ?? [];

  return (
    <Stack data-testid="wallet-page" spacing={2.25} sx={{ maxWidth: 760, mx: 'auto', width: '100%' }}>
      <PageHeader
        icon={<AccountBalanceWalletIcon color="primary" />}
        title={t('partners.walletPage.title')}
        titleVariant="h4"
        titleWeight={950}
        actions={
          <DuncitButton variant="outlined" startIcon={<DownloadIcon />} onClick={() => setStatementOpen(true)}>
            {t('withdraw.statement.title')}
          </DuncitButton>
        }
      />

      {error && <Alert severity="error">{error.message}</Alert>}

      <Card variant="outlined">
        <CardContent>
          <Typography
            variant="caption"
            sx={{
              color: "primary.main",
              fontWeight: 900
            }}>
            {t('withdraw.ledger.availableBalance')}
          </Typography>
          <Typography variant="h3" data-testid="wallet-balance" sx={{ fontWeight: 950, my: 0.5 }}>
            {currency}
            {balance.toFixed(2)}
          </Typography>
          <Typography variant="caption" sx={{
            color: "text.secondary"
          }}>
            {payoutKey ? t(payoutKey) : ''} · {t('withdraw.ledger.nextCycle', { vars: { date: fmtDate(wallet?.next_payout_at) } })}
          </Typography>
          <Box sx={{ mt: 1.5 }}>
            <DuncitButton
              variant="contained"
              data-testid="wallet-withdraw"
              disabled={!canWithdraw}
              onClick={() => setOpen(true)}
              sx={{ borderRadius: 999, fontWeight: 900 }}
            >
              {t('partners.becomeHostPage.withdraw')}
            </DuncitButton>
            {belowMinimum && (
              <Typography
                variant="caption"
                data-testid="wallet-min-withdrawal"
                sx={{
                  color: "text.secondary",
                  display: 'block',
                  mt: 0.75
                }}>
                {t('withdraw.ledger.minimumBlocked', { vars: { amount: `${currency}${minWithdrawal.toFixed(2)}` } })}
              </Typography>
            )}
          </Box>
        </CardContent>
      </Card>

      {wallet && (
        <WalletHoldCard testId="wallet-hold" title={t('withdraw.ledger.hold.title')} view={walletHoldView(wallet, format)} />
      )}

      {wallet && (
        <PayoutCycleCard
          choice={wallet.payout_mode_choice}
          fallback={wallet.default_payout_mode}
          onSaved={() => {
            refetch().catch(() => undefined);
          }}
        />
      )}

      <WithdrawalsCard withdrawals={withdrawals} currency={currency} />

      <TransactionsCard transactions={transactions} currency={currency} />

      <WithdrawForm
        open={open}
        maxAmount={balance}
        minAmount={minWithdrawal}
        currency={currency}
        onClose={() => setOpen(false)}
        onDone={() => {
          setOpen(false);
          refetch().catch(() => undefined);
        }}
      />

      {/* Mounted only while open: the form starts fresh each time, and a wallet
          nobody downloads from asks for nothing extra. */}
      {statementOpen && <StatementForm onClose={() => setStatementOpen(false)} />}
    </Stack>
  );
}
