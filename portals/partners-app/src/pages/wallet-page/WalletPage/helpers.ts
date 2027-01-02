import { formatDate, formatDateTime } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import type { LedgerFormat, LedgerTransaction, LedgerWithdrawal } from '@duncit/utils';

/** The wallet's `payout_mode`, as the caption under the balance words it. */
export const PAYOUT_LABEL_KEY: Record<string, string> = {
  IMMEDIATE: 'withdraw.ledger.cycleImmediate',
  WEEKLY: 'withdraw.ledger.cycleWeekly',
  MONTH_END: 'withdraw.ledger.cycleMonthEnd',
};

export const fmtDate = (iso: string) => {
  return formatDate(iso) || '—';
};

/** The wallet's words, money and date-time, in the portal's language and admin format. */
export function useLedgerFormat(currency: string): LedgerFormat {
  const { t } = useTranslation();
  return { t, money: (value) => `${currency}${value.toFixed(2)}`, dateTime: (iso) => formatDateTime(iso) };
}

export interface WalletWithdrawal extends LedgerWithdrawal {
  id: string;
  /** The RazorpayX payout id and the bank's UTR — empty until Razorpay and the bank have them. */
  razorpay_payout_id?: string | null;
  payout_utr?: string | null;
}

export interface WalletTransaction extends LedgerTransaction {
  id: string;
  has_payout_statement?: boolean;
  /** Set on a product sales earning that has Duncit's commission invoice. */
  commission_invoice_release_id?: string | null;
}
