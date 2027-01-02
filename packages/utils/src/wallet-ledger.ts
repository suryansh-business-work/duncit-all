/**
 * What a wallet screen says about money, worded once for mWeb, the partner
 * console and the native app (rule 27).
 *
 * Every figure comes from the server as it recorded it. Nothing here adds,
 * subtracts or works out a tax: a line is shown only because the server sent it.
 * No user-facing word lives here either — the caller translates `withdraw.ledger.*`.
 */

/** The caller's translator, money and date-time wording. */
export interface LedgerFormat {
  t: (key: string, options?: { vars?: Record<string, string | number> }) => string;
  money: (value: number) => string;
  dateTime: (iso: string) => string;
}

export type LedgerTone = 'success' | 'warning' | 'error' | 'default';

export interface LedgerLine {
  id: string;
  label: string;
  value: string;
}

/** One transaction or withdrawal, ready to draw. Empty strings are not drawn. */
export interface LedgerRowView {
  title: string;
  subtitle: string;
  when: string;
  amount: string;
  /** Money into the wallet. */
  credit: boolean;
  status: { label: string; tone: LedgerTone } | null;
  reference: string;
  lines: LedgerLine[];
  notes: string[];
}

export interface LedgerTransaction {
  type: string;
  source: string;
  reason?: string | null;
  amount: number;
  created_at: string;
  reference?: string | null;
  status?: string | null;
  pod_title?: string | null;
  payout_kind?: string | null;
  gross_amount?: number | null;
  deductions?: readonly { type: string; pct?: number | null; amount: number }[] | null;
}

export interface LedgerWithdrawal {
  amount: number;
  status: string;
  payout_method: string;
  created_at: string;
  display_status?: string | null;
  withdrawal_id?: string | null;
  reject_reason?: string | null;
  decision_reason?: string | null;
  payout_failure_reason?: string | null;
  requested_amount?: number | null;
  approved_amount?: number | null;
  destination_masked?: string | null;
  scheduled_for?: string | null;
  paid_at?: string | null;
}

const STATUS_TONE: Record<string, LedgerTone> = {
  CREDITED: 'success',
  PAID: 'success',
  REVERSED: 'default',
  PENDING: 'warning',
  APPROVED: 'warning',
  PARTIALLY_APPROVED: 'warning',
  PROCESSING: 'warning',
  REJECTED: 'error',
  FAILED: 'error',
};

/** A status the app knows is worded; a newer one from the server is shown as it came. */
function statusView(status: string | null | undefined, { t }: LedgerFormat): LedgerRowView['status'] {
  if (!status) return null;
  const tone = STATUS_TONE[status];
  return tone ? { label: t(`withdraw.ledger.status.${status}`), tone } : { label: status, tone: 'default' };
}

const referenceText = (id: string | null | undefined, { t }: LedgerFormat) =>
  id ? t('withdraw.ledger.reference', { vars: { id } }) : '';

function transactionTitle(txn: LedgerTransaction, { t }: LedgerFormat): string {
  if (txn.payout_kind) return t(`withdraw.ledger.kind.${txn.payout_kind}`);
  if (txn.source === 'WITHDRAWAL' || txn.source === 'WITHDRAWAL_REVERSAL') return t(`withdraw.ledger.kind.${txn.source}`);
  return txn.reason || txn.source;
}

/** Gross, each recorded deduction, then what was credited. Nothing when the server sent neither. */
function payoutLines(txn: LedgerTransaction, { t, money }: LedgerFormat): LedgerLine[] {
  const deductions = txn.deductions ?? [];
  const hasGross = typeof txn.gross_amount === 'number';
  if (!hasGross && deductions.length === 0) return [];
  const gross = hasGross
    ? [{ id: 'gross', label: t('withdraw.ledger.line.gross'), value: money(txn.gross_amount as number) }]
    : [];
  const taken = deductions.map((d) => {
    const label = t(`withdraw.ledger.line.${d.type}`);
    return {
      id: d.type,
      label: typeof d.pct === 'number' ? t('withdraw.ledger.rate', { vars: { label, pct: d.pct } }) : label,
      value: `−${money(d.amount)}`,
    };
  });
  return [...gross, ...taken, { id: 'net', label: t('withdraw.ledger.line.net'), value: money(txn.amount) }];
}

export function walletTransactionView(txn: LedgerTransaction, format: LedgerFormat): LedgerRowView {
  const credit = txn.type === 'CREDIT';
  const reversalReason = txn.source === 'WITHDRAWAL_REVERSAL' ? txn.reason : '';
  return {
    title: transactionTitle(txn, format),
    subtitle: txn.pod_title || reversalReason || '',
    when: format.dateTime(txn.created_at),
    amount: `${credit ? '+' : '−'}${format.money(txn.amount)}`,
    credit,
    status: statusView(txn.status, format),
    reference: referenceText(txn.reference, format),
    lines: payoutLines(txn, format),
    notes: [],
  };
}

function withdrawalLines(w: LedgerWithdrawal, { t, money, dateTime }: LedgerFormat): LedgerLine[] {
  const line = (id: string, value: string) => ({ id, label: t(`withdraw.ledger.line.${id}`), value });
  const lines: LedgerLine[] = [];
  // Finance can approve less than was asked for; both figures are then shown.
  if (typeof w.approved_amount === 'number' && typeof w.requested_amount === 'number' && w.approved_amount !== w.requested_amount) {
    lines.push(line('requested', money(w.requested_amount)), line('approved', money(w.approved_amount)));
  }
  if (w.destination_masked) lines.push(line('paidTo', `${w.payout_method} ${w.destination_masked}`));
  if (w.status === 'PENDING' && w.scheduled_for) lines.push(line('dueOn', dateTime(w.scheduled_for)));
  if (w.paid_at) lines.push(line('paidOn', dateTime(w.paid_at)));
  return lines;
}

function withdrawalNotes(w: LedgerWithdrawal, { t }: LedgerFormat): string[] {
  const notes: string[] = [];
  const reason = w.reject_reason || w.decision_reason;
  if (reason) notes.push(t('withdraw.ledger.reason', { vars: { reason } }));
  if (w.payout_failure_reason) {
    notes.push(t('withdraw.ledger.failure', { vars: { reason: w.payout_failure_reason } }));
  }
  return notes;
}

export function walletWithdrawalView(w: LedgerWithdrawal, format: LedgerFormat): LedgerRowView {
  return {
    title: format.t('withdraw.ledger.withdrawalTitle', { vars: { method: w.payout_method } }),
    subtitle: '',
    when: format.t('withdraw.ledger.requestedOn', { vars: { date: format.dateTime(w.created_at) } }),
    amount: format.money(w.amount),
    credit: false,
    status: statusView(w.display_status || w.status, format),
    reference: referenceText(w.withdrawal_id, format),
    lines: withdrawalLines(w, format),
    notes: withdrawalNotes(w, format),
  };
}

export interface LedgerWallet {
  next_payout_at?: string | null;
  on_hold_amount?: number | null;
  pending_payouts_amount?: number | null;
  verified_payout_accounts?: readonly { payout_method: string; destination_masked: string }[] | null;
}

export interface WalletHoldView {
  /** Money not in the available balance, each with why. */
  held: (LedgerLine & { why: string })[];
  /** Null when the server did not say. `ok` false = no withdrawal can be requested yet. */
  account: { ok: boolean; text: string } | null;
  notes: string[];
}

function accountView(accounts: LedgerWallet['verified_payout_accounts'], { t }: LedgerFormat): WalletHoldView['account'] {
  if (!accounts) return null;
  if (accounts.length === 0) return { ok: false, text: t('withdraw.ledger.account.none') };
  const names = accounts.map((a) => `${a.payout_method} ${a.destination_masked}`).join(', ');
  return { ok: true, text: t('withdraw.ledger.account.verified', { vars: { accounts: names } }) };
}

/** What is held and why, when a request is paid, and whether there is somewhere to pay it. */
export function walletHoldView(wallet: LedgerWallet, format: LedgerFormat): WalletHoldView {
  const { t, money, dateTime } = format;
  const amounts = [
    ['onHold', wallet.on_hold_amount],
    ['awaiting', wallet.pending_payouts_amount],
  ] as const;
  const held = amounts.flatMap(([id, amount]) =>
    typeof amount === 'number'
      ? [{ id, label: t(`withdraw.ledger.hold.${id}`), value: money(amount), why: t(`withdraw.ledger.hold.${id}Why`) }]
      : []
  );
  const next = wallet.next_payout_at ? dateTime(wallet.next_payout_at) : '';
  return {
    held,
    account: accountView(wallet.verified_payout_accounts, format),
    notes: [
      ...(next ? [t('withdraw.ledger.timeline', { vars: { date: next } })] : []),
      t('withdraw.ledger.debitWarning'),
    ],
  };
}
