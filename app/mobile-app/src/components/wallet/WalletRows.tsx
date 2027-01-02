import type { ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';
import { walletTransactionView, walletWithdrawalView } from '@duncit/utils';

import { GroupLabel } from '@/components/GroupLabel';
import { SurfaceCard } from '@/components/SurfaceCard';
import { CommissionInvoiceButton } from '@/components/wallet/CommissionInvoiceButton';
import { LedgerRow } from '@/components/wallet/LedgerRow';
import { PayoutStatementButton } from '@/components/wallet/PayoutStatementButton';
import { WithdrawalPayoutRefs } from '@/components/wallet/WithdrawalPayoutRefs';
import { useLedgerFormat } from '@/hooks/useLedgerFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import type { WalletTxn, Withdrawal } from '@/hooks/useWallet';
import { formatDate } from '@/utils/date-format';

type RowIcon = 'account-balance' | 'call-received' | 'call-made';

export const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return formatDate(d) || '—';
};

/** The row's icon: a 40px soft disc. */
function IconDisc({ name }: Readonly<{ name: RowIcon }>) {
  const { muted } = useThemeColors();
  return (
    <YStack
      width={40}
      height={40}
      borderRadius={20}
      alignItems="center"
      justifyContent="center"
      backgroundColor="$soft"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <MaterialIcons name={name} size={20} color={muted} />
    </YStack>
  );
}

/** A titled list: the section header, then its rows inside one card — or the
 * one muted line when there is nothing yet (no card at all while `empty` is
 * null, i.e. still loading). RN twin of mWeb's WalletSection. */
export function WalletSection({
  title,
  empty,
  children,
}: Readonly<{ title: string; empty: ReactNode; children: ReactNode[] }>) {
  const content = children.length === 0 ? empty : children;
  return (
    <YStack testID="wallet-section" gap={10}>
      <GroupLabel testID="wallet-section-header" title={title} />
      {content ? (
        <SurfaceCard testID="wallet-section-card" paddingVertical={4}>
          {content}
        </SurfaceCard>
      ) : null}
    </YStack>
  );
}

/** One ledger line: what it was, its gross, deductions and net where recorded,
 * its reference, and the payout statement or commission invoice where one exists. */
export function TxnRow({
  txn,
  symbol,
  divided,
}: Readonly<{ txn: WalletTxn; symbol: string; divided: boolean }>) {
  const format = useLedgerFormat(symbol);
  return (
    <LedgerRow
      testID={`wallet-txn-row-${txn.id}`}
      view={walletTransactionView(txn, format)}
      divided={divided}
      icon={<IconDisc name={txn.type === 'CREDIT' ? 'call-received' : 'call-made'} />}
    >
      {txn.has_payout_statement ? <PayoutStatementButton transactionId={txn.id} /> : null}
      {txn.commission_invoice_release_id ? (
        <CommissionInvoiceButton
          transactionId={txn.id}
          releaseDocId={txn.commission_invoice_release_id}
        />
      ) : null}
    </LedgerRow>
  );
}

/** One withdrawal: what was asked for and approved, where it goes, when it is
 * due or was paid, and its payout references once Razorpay has them. */
export function WithdrawalRow({
  w,
  symbol,
  divided,
}: Readonly<{ w: Withdrawal; symbol: string; divided: boolean }>) {
  const format = useLedgerFormat(symbol);
  const testID = `wallet-withdrawal-row-${w.id}`;
  return (
    <LedgerRow
      testID={testID}
      view={walletWithdrawalView(w, format)}
      divided={divided}
      icon={<IconDisc name="account-balance" />}
    >
      <WithdrawalPayoutRefs paymentId={w.razorpay_payout_id} utr={w.payout_utr} testID={testID} />
    </LedgerRow>
  );
}
