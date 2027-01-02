import { Stack } from '@mui/material';
import { WITHDRAW_BUNDLE, flattenCatalogue } from '@duncit/i18n';
import { WalletHoldCard, WalletLedgerRow } from '@duncit/ui';
import {
  formatMoney,
  walletHoldView,
  walletTransactionView,
  type LedgerFormat,
  type LedgerTransaction,
  type LedgerWallet,
} from '@duncit/utils';
import { defineDemo } from '../../types';

const TEXT = flattenCatalogue(WITHDRAW_BUNDLE);

/** The shipped English with its placeholders filled — what a surface's t() answers. */
const format: LedgerFormat = {
  t: (key, options) =>
    Object.entries(options?.vars ?? {}).reduce(
      (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
      TEXT[key] ?? key,
    ),
  money: (value) => formatMoney(value),
  dateTime: (iso) => iso,
};

export interface WalletLedgerMock {
  wallet: LedgerWallet;
  transaction: LedgerTransaction;
}

function WalletLedgerDemo({ mock }: Readonly<{ mock: WalletLedgerMock }>) {
  return (
    <Stack spacing={2}>
      <WalletHoldCard testId="demo-wallet-hold" title={format.t('withdraw.ledger.hold.title')} view={walletHoldView(mock.wallet, format)} />
      <WalletLedgerRow testId="demo-wallet-row" view={walletTransactionView(mock.transaction, format)} />
    </Stack>
  );
}

export const walletLedgerDemo = defineDemo<WalletLedgerMock>({
  id: 'wallet-ledger',
  title: 'WalletLedgerRow — a wallet entry and the money still held',
  note: 'The rows the Partner console and mWeb draw from walletTransactionView and walletHoldView. Remove gross_amount and deductions to see an entry whose record holds no breakdown; empty verified_payout_accounts shows the warning.',
  mock: {
    wallet: {
      next_payout_at: '31 Dec 2026',
      on_hold_amount: 500,
      pending_payouts_amount: 900,
      verified_payout_accounts: [{ payout_method: 'UPI', destination_masked: 'as***@upi' }],
    },
    transaction: {
      type: 'CREDIT',
      source: 'POD_COMPLETION',
      payout_kind: 'HOST_PAYMENT',
      pod_title: 'Sunset Yoga',
      amount: 900,
      created_at: '20 Dec 2026, 6:00 PM',
      reference: 'rel_demo',
      status: 'CREDITED',
      gross_amount: 1000,
      deductions: [{ type: 'COMMISSION', pct: 10, amount: 100 }],
    },
  },
  render: (mock) => <WalletLedgerDemo mock={mock} />,
});
