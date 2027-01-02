import { describe, expect, it } from 'vitest';
import {
  walletHoldView,
  walletTransactionView,
  walletWithdrawalView,
  type LedgerFormat,
  type LedgerTransaction,
  type LedgerWithdrawal,
} from '../src';

/** Echoes the key and its values, so a test reads which words were asked for. */
const format: LedgerFormat = {
  t: (key, options) => (options?.vars ? `${key}${JSON.stringify(options.vars)}` : key),
  money: (value) => `₹${value.toFixed(2)}`,
  dateTime: (iso) => `on ${iso}`,
};

const txn = (over: Partial<LedgerTransaction> = {}): LedgerTransaction => ({
  type: 'CREDIT',
  source: 'POD_COMPLETION',
  reason: 'Payout for Sunset Pod',
  amount: 900,
  created_at: 'D1',
  ...over,
});

const withdrawal = (over: Partial<LedgerWithdrawal> = {}): LedgerWithdrawal => ({
  amount: 400,
  status: 'PENDING',
  payout_method: 'UPI',
  created_at: 'D2',
  ...over,
});

describe('walletTransactionView', () => {
  it('words a payout with its gross, each recorded deduction and the net', () => {
    const view = walletTransactionView(
      txn({
        payout_kind: 'HOST_PAYMENT',
        pod_title: 'Sunset Pod',
        status: 'CREDITED',
        reference: 'rel_1',
        gross_amount: 1000,
        deductions: [
          { type: 'COMMISSION', pct: 10, amount: 100 },
          { type: 'NOT_APPROVED', pct: null, amount: 0.5 },
        ],
      }),
      format,
    );
    expect(view).toMatchObject({
      title: 'withdraw.ledger.kind.HOST_PAYMENT',
      subtitle: 'Sunset Pod',
      when: 'on D1',
      amount: '+₹900.00',
      credit: true,
      status: { label: 'withdraw.ledger.status.CREDITED', tone: 'success' },
      reference: 'withdraw.ledger.reference{"id":"rel_1"}',
      notes: [],
    });
    expect(view.lines).toEqual([
      { id: 'gross', label: 'withdraw.ledger.line.gross', value: '₹1000.00' },
      { id: 'COMMISSION', label: 'withdraw.ledger.rate{"label":"withdraw.ledger.line.COMMISSION","pct":10}', value: '−₹100.00' },
      { id: 'NOT_APPROVED', label: 'withdraw.ledger.line.NOT_APPROVED', value: '−₹0.50' },
      { id: 'net', label: 'withdraw.ledger.line.net', value: '₹900.00' },
    ]);
  });

  it('shows no gross line when the server sent only a deduction, and no lines when it sent neither', () => {
    const held = walletTransactionView(txn({ gross_amount: null, deductions: [{ type: 'NOT_APPROVED', amount: 10 }] }), format);
    expect(held.lines.map((line) => line.id)).toEqual(['NOT_APPROVED', 'net']);
    expect(walletTransactionView(txn(), format).lines).toEqual([]);
  });

  it('names a debit and a returned withdrawal, keeping the reason of the return', () => {
    const debit = walletTransactionView(txn({ type: 'DEBIT', source: 'WITHDRAWAL', reason: '', status: 'PENDING' }), format);
    expect(debit).toMatchObject({ title: 'withdraw.ledger.kind.WITHDRAWAL', subtitle: '', amount: '−₹900.00', credit: false });
    const back = walletTransactionView(txn({ source: 'WITHDRAWAL_REVERSAL', reason: 'Rejected: IFSC' }), format);
    expect(back).toMatchObject({ title: 'withdraw.ledger.kind.WITHDRAWAL_REVERSAL', subtitle: 'Rejected: IFSC' });
  });

  it('falls back to the reason, then the source, and shows an unknown status as it came', () => {
    expect(walletTransactionView(txn(), format)).toMatchObject({ title: 'Payout for Sunset Pod', status: null, reference: '' });
    const other = walletTransactionView(txn({ source: 'REFERRAL_BONUS', reason: null, status: 'ON_HOLD' }), format);
    expect(other).toMatchObject({ title: 'REFERRAL_BONUS', status: { label: 'ON_HOLD', tone: 'default' } });
  });
});

describe('walletWithdrawalView', () => {
  it('says where it goes and when it is due while it is pending', () => {
    const view = walletWithdrawalView(
      withdrawal({ withdrawal_id: 'wd_1', destination_masked: 'as***@upi', scheduled_for: 'D3', display_status: 'PROCESSING' }),
      format,
    );
    expect(view).toMatchObject({
      title: 'withdraw.ledger.withdrawalTitle{"method":"UPI"}',
      when: 'withdraw.ledger.requestedOn{"date":"on D2"}',
      amount: '₹400.00',
      status: { label: 'withdraw.ledger.status.PROCESSING', tone: 'warning' },
      reference: 'withdraw.ledger.reference{"id":"wd_1"}',
      notes: [],
    });
    expect(view.lines).toEqual([
      { id: 'paidTo', label: 'withdraw.ledger.line.paidTo', value: 'UPI as***@upi' },
      { id: 'dueOn', label: 'withdraw.ledger.line.dueOn', value: 'on D3' },
    ]);
  });

  it('shows both amounts of a partial approval, the paid date and every reason', () => {
    const view = walletWithdrawalView(
      withdrawal({
        status: 'PAID',
        scheduled_for: 'D3',
        paid_at: 'D4',
        requested_amount: 500,
        approved_amount: 400,
        decision_reason: 'Part held',
        payout_failure_reason: 'Bank offline',
      }),
      format,
    );
    expect(view.lines.map((line) => [line.id, line.value])).toEqual([
      ['requested', '₹500.00'],
      ['approved', '₹400.00'],
      ['paidOn', 'on D4'],
    ]);
    expect(view.notes).toEqual([
      'withdraw.ledger.reason{"reason":"Part held"}',
      'withdraw.ledger.failure{"reason":"Bank offline"}',
    ]);
    expect(view.status).toEqual({ label: 'withdraw.ledger.status.PAID', tone: 'success' });
  });

  it('prefers the rejection reason and repeats no amount approved in full', () => {
    const view = walletWithdrawalView(
      withdrawal({ status: 'REJECTED', reject_reason: 'Bad IFSC', decision_reason: 'x', requested_amount: 400, approved_amount: 400 }),
      format,
    );
    expect(view.notes).toEqual(['withdraw.ledger.reason{"reason":"Bad IFSC"}']);
    expect(view.lines).toEqual([]);
  });
});

describe('walletHoldView', () => {
  it('states what is held and why, the timeline and the verified account', () => {
    const view = walletHoldView(
      {
        next_payout_at: 'D5',
        on_hold_amount: 100,
        pending_payouts_amount: 0,
        verified_payout_accounts: [{ payout_method: 'UPI', destination_masked: 'as***@upi' }],
      },
      format,
    );
    expect(view.held).toEqual([
      { id: 'onHold', label: 'withdraw.ledger.hold.onHold', value: '₹100.00', why: 'withdraw.ledger.hold.onHoldWhy' },
      { id: 'awaiting', label: 'withdraw.ledger.hold.awaiting', value: '₹0.00', why: 'withdraw.ledger.hold.awaitingWhy' },
    ]);
    expect(view.account).toEqual({ ok: true, text: 'withdraw.ledger.account.verified{"accounts":"UPI as***@upi"}' });
    expect(view.notes).toEqual(['withdraw.ledger.timeline{"date":"on D5"}', 'withdraw.ledger.debitWarning']);
  });

  it('warns when nothing is verified and says nothing the server did not', () => {
    expect(walletHoldView({ verified_payout_accounts: [] }, format).account).toEqual({
      ok: false,
      text: 'withdraw.ledger.account.none',
    });
    expect(walletHoldView({}, format)).toEqual({ held: [], account: null, notes: ['withdraw.ledger.debitWarning'] });
  });
});
