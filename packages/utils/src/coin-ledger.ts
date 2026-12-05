/**
 * How a Duncit Coin ledger row is named to the member who owns it — one
 * answer for mWeb and native (rule 40).
 *
 * The stored type only says which way the coins moved. A CREDIT is always
 * earned, but a DEBIT is one of two very different things: coins the member
 * spent, or coins that lapsed unspent (source `COIN_EXPIRY`, written by the
 * server's expiry sweep). Calling an expiry "Redeemed" would tell the member
 * they spent coins they never used, so the row's source decides.
 *
 * Answers with the localization KEY rather than the words, each written out as
 * a literal so the translation gate can see it — a key is never composed.
 */

/** The ledger source of a lapsed grant. Server twin: `CoinTxnSource`. */
const COIN_EXPIRY_SOURCE = 'COIN_EXPIRY';

export type CoinLedgerLabelKey = 'mweb.coin.earned' | 'mweb.coin.redeemed' | 'mweb.coin.expired';

export function coinLedgerLabelKey(
  row: Readonly<{ type: string; source: string }>,
): CoinLedgerLabelKey {
  if (row.type === 'CREDIT') return 'mweb.coin.earned';
  return row.source === COIN_EXPIRY_SOURCE ? 'mweb.coin.expired' : 'mweb.coin.redeemed';
}

/** "+50" for a grant, "−50" for a deduction. The sign carries the direction, so
 * a row never relies on its colour alone to say which way the coins moved. */
export function coinAmountText(row: Readonly<{ type: string; amount: number }>): string {
  return `${row.type === 'CREDIT' ? '+' : '−'}${row.amount}`;
}

/** The translator both apps pass in: mWeb's and native's `t`. */
export type CoinTranslate = (key: string, options?: { vars?: Record<string, string> }) => string;

/** One ledger row as the member's own `myCoinTransactions` answers it. */
export interface CoinTransactionForDetail {
  id: string;
  type: string;
  amount: number;
  balance_after: number;
  source: string;
  reason: string;
  /** Business key of the payment the row settled. Absent on rows no payment made. */
  payment_id?: string | null;
  spend_amount: number;
  earn_pct: number;
  expires_at: string | null;
  created_at: string;
}

/** How each surface writes dates and money. The admin's date format and the
 * Finance currency come from the app, so this package never picks one. */
export interface CoinFactFormat {
  formatDate: (iso: string) => string;
  formatDateTime: (iso: string) => string;
  currencySymbol: string;
}

export type CoinFactId =
  | 'type'
  | 'coins'
  | 'date'
  | 'balance'
  | 'validTill'
  | 'earnedOn'
  | 'reason'
  | 'payment'
  | 'reference';

export interface CoinTransactionFact {
  id: CoinFactId;
  label: string;
  value: string;
}

/**
 * Everything the transaction details page states about one ledger row, in the
 * order both apps draw it. A fact the row has no value for is left out, never
 * shown blank: a debit has no expiry, and a referral grant has no payment.
 * The support ticket quotes the same list, so what the member reads is what
 * the support agent receives.
 */
export function coinTransactionFacts(
  txn: Readonly<CoinTransactionForDetail>,
  t: CoinTranslate,
  format: Readonly<CoinFactFormat>,
): CoinTransactionFact[] {
  const facts: CoinTransactionFact[] = [
    { id: 'type', label: t('mweb.coin.detailType'), value: t(coinLedgerLabelKey(txn)) },
    { id: 'coins', label: t('mweb.coin.detailCoins'), value: coinAmountText(txn) },
    { id: 'date', label: t('mweb.coin.detailDate'), value: format.formatDateTime(txn.created_at) },
    { id: 'balance', label: t('mweb.coin.detailBalanceAfter'), value: String(txn.balance_after) },
  ];
  if (txn.expires_at) {
    facts.push({ id: 'validTill', label: t('mweb.coin.detailValidTill'), value: format.formatDate(txn.expires_at) });
  }
  if (txn.type === 'CREDIT' && txn.spend_amount > 0) {
    const vars = { symbol: format.currencySymbol, amount: String(txn.spend_amount), pct: String(txn.earn_pct) };
    facts.push({ id: 'earnedOn', label: t('mweb.coin.detailEarnedOn'), value: t('mweb.coin.detailEarnedOnValue', { vars }) });
  }
  if (txn.reason.trim()) {
    facts.push({ id: 'reason', label: t('mweb.coin.detailReason'), value: txn.reason.trim() });
  }
  if (txn.payment_id) {
    facts.push({ id: 'payment', label: t('mweb.coin.detailPaymentRef'), value: txn.payment_id });
  }
  facts.push({ id: 'reference', label: t('mweb.coin.detailReference'), value: txn.id });
  return facts;
}

/** The support ticket a coin transaction opens: the create-ticket form's own fields. */
export interface CoinSupportDraft {
  subject: string;
  /** Coins are money to the member, so a coin question is filed under Payment / Refund. */
  category: 'PAYMENT';
  message: string;
}

/**
 * The support ticket the details page's "Contact support" opens, already filled
 * in with this transaction, so the member only has to say what went wrong.
 * mWeb passes it as query params, native as the SupportTickets route params.
 */
export function coinSupportDraft(
  txn: Readonly<CoinTransactionForDetail>,
  t: CoinTranslate,
  format: Readonly<CoinFactFormat>,
): CoinSupportDraft {
  const facts = coinTransactionFacts(txn, t, format);
  const vars = { label: t(coinLedgerLabelKey(txn)), coins: coinAmountText(txn) };
  return {
    subject: t('mweb.coin.supportSubject', { vars }),
    category: 'PAYMENT',
    message: [t('mweb.coin.supportIntro'), '', ...facts.map((fact) => `${fact.label}: ${fact.value}`)].join('\n'),
  };
}
