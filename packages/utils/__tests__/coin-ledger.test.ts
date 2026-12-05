import { describe, expect, it } from 'vitest';
import {
  coinAmountText,
  coinLedgerLabelKey,
  coinSupportDraft,
  coinTransactionFacts,
  type CoinTransactionForDetail,
} from '../src/coin-ledger';

describe('coinLedgerLabelKey', () => {
  it('names every credit as earned, whatever paid it', () => {
    expect(coinLedgerLabelKey({ type: 'CREDIT', source: 'PAYMENT_EARN' })).toBe('mweb.coin.earned');
    expect(coinLedgerLabelKey({ type: 'CREDIT', source: 'PAYMENT_REFUND' })).toBe(
      'mweb.coin.earned',
    );
  });

  // A lapsed grant is a debit, but nobody spent it — "Redeemed" would say they did.
  it('names coins that lapsed unspent as expired', () => {
    expect(coinLedgerLabelKey({ type: 'DEBIT', source: 'COIN_EXPIRY' })).toBe('mweb.coin.expired');
  });

  it('names every other debit as redeemed', () => {
    expect(coinLedgerLabelKey({ type: 'DEBIT', source: 'PAYMENT_REDEEM' })).toBe(
      'mweb.coin.redeemed',
    );
    expect(coinLedgerLabelKey({ type: 'DEBIT', source: 'ADMIN_DEDUCT' })).toBe(
      'mweb.coin.redeemed',
    );
  });
});

// A translator that shows exactly which key and vars each line asked for.
const t = (key: string, options?: { vars?: Record<string, string> }) =>
  options?.vars ? `${key}(${Object.entries(options.vars).map(([k, v]) => `${k}=${v}`).join(',')})` : key;
const format = {
  formatDate: (iso: string) => `day:${iso}`,
  formatDateTime: (iso: string) => `at:${iso}`,
  currencySymbol: '₹',
};
const txn = (over: Partial<CoinTransactionForDetail> = {}): CoinTransactionForDetail => ({
  id: 'txn1',
  type: 'CREDIT',
  amount: 25,
  balance_after: 125,
  source: 'PAYMENT_EARN',
  reason: 'Joined Sunset Jam',
  payment_id: 'pay_42',
  spend_amount: 500,
  earn_pct: 5,
  expires_at: '2027-06-01T00:00:00.000Z',
  created_at: '2026-12-01T10:00:00.000Z',
  ...over,
});

describe('coinAmountText', () => {
  it('signs a credit with a plus and a debit with a true minus', () => {
    expect(coinAmountText({ type: 'CREDIT', amount: 40 })).toBe('+40');
    expect(coinAmountText({ type: 'DEBIT', amount: 40 })).toBe('−40');
  });
});

describe('coinTransactionFacts', () => {
  it('states every fact an earned, expiring, payment-backed grant has, in display order', () => {
    expect(coinTransactionFacts(txn(), t, format)).toEqual([
      { id: 'type', label: 'mweb.coin.detailType', value: 'mweb.coin.earned' },
      { id: 'coins', label: 'mweb.coin.detailCoins', value: '+25' },
      { id: 'date', label: 'mweb.coin.detailDate', value: 'at:2026-12-01T10:00:00.000Z' },
      { id: 'balance', label: 'mweb.coin.detailBalanceAfter', value: '125' },
      { id: 'validTill', label: 'mweb.coin.detailValidTill', value: 'day:2027-06-01T00:00:00.000Z' },
      { id: 'earnedOn', label: 'mweb.coin.detailEarnedOn', value: 'mweb.coin.detailEarnedOnValue(symbol=₹,amount=500,pct=5)' },
      { id: 'reason', label: 'mweb.coin.detailReason', value: 'Joined Sunset Jam' },
      { id: 'payment', label: 'mweb.coin.detailPaymentRef', value: 'pay_42' },
      { id: 'reference', label: 'mweb.coin.detailReference', value: 'txn1' },
    ]);
  });

  it('leaves out what a redemption does not have: no expiry, no earn base, no blank reason', () => {
    const facts = coinTransactionFacts(
      txn({ type: 'DEBIT', source: 'PAYMENT_REDEEM', reason: '   ', expires_at: null, spend_amount: 0 }),
      t,
      format,
    );
    expect(facts.map((fact) => fact.id)).toEqual(['type', 'coins', 'date', 'balance', 'payment', 'reference']);
    expect(facts[0].value).toBe('mweb.coin.redeemed');
    expect(facts[1].value).toBe('−25');
  });

  // A debit carries the order total it was spent on, but it earned nothing on it.
  it('never says a debit was "earned on" a payment, even when it carries a spend amount', () => {
    const ids = coinTransactionFacts(txn({ type: 'DEBIT', spend_amount: 500 }), t, format).map((fact) => fact.id);
    expect(ids).not.toContain('earnedOn');
  });

  it('drops the payment reference on a grant no payment made, such as a referral', () => {
    const ids = coinTransactionFacts(txn({ source: 'REFERRAL_EARN', payment_id: null, spend_amount: 0 }), t, format).map(
      (fact) => fact.id,
    );
    expect(ids).not.toContain('payment');
    expect(ids).not.toContain('earnedOn');
    expect(ids.at(-1)).toBe('reference');
  });

  it('names lapsed coins as expired', () => {
    const [type] = coinTransactionFacts(txn({ type: 'DEBIT', source: 'COIN_EXPIRY', expires_at: null }), t, format);
    expect(type.value).toBe('mweb.coin.expired');
  });
});

describe('coinSupportDraft', () => {
  it('files a Payment ticket whose subject names the row and whose message quotes every fact', () => {
    const draft = coinSupportDraft(txn(), t, format);
    expect(draft.category).toBe('PAYMENT');
    expect(draft.subject).toBe('mweb.coin.supportSubject(label=mweb.coin.earned,coins=+25)');
    expect(draft.message.split('\n')).toEqual([
      'mweb.coin.supportIntro',
      '',
      'mweb.coin.detailType: mweb.coin.earned',
      'mweb.coin.detailCoins: +25',
      'mweb.coin.detailDate: at:2026-12-01T10:00:00.000Z',
      'mweb.coin.detailBalanceAfter: 125',
      'mweb.coin.detailValidTill: day:2027-06-01T00:00:00.000Z',
      'mweb.coin.detailEarnedOn: mweb.coin.detailEarnedOnValue(symbol=₹,amount=500,pct=5)',
      'mweb.coin.detailReason: Joined Sunset Jam',
      'mweb.coin.detailPaymentRef: pay_42',
      'mweb.coin.detailReference: txn1',
    ]);
  });

  it('stays within the ticket form limits for a real, fully populated row', () => {
    const real = (key: string, options?: { vars?: Record<string, string> }) =>
      key === 'mweb.coin.supportSubject' ? `Duncit Coin: ${options?.vars?.label} ${options?.vars?.coins}` : 'Some words';
    const draft = coinSupportDraft(txn({ reason: 'x'.repeat(200) }), real, format);
    expect(draft.subject.length).toBeLessThanOrEqual(120);
    expect(draft.message.length).toBeGreaterThanOrEqual(10);
    expect(draft.message.length).toBeLessThanOrEqual(2000);
  });
});
