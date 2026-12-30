/** Every money question of the apps, asked of both databases about the same records. */
import mongoose, { Types } from 'mongoose';
import { useFinancePostgres } from '@test/finance-postgres';
import '@modules/finance/employeeExpense/employeeExpense.model';
import { compareAnswer, type ShadowRead } from '@services/financeDb/financeDb.shadow';
import { copyCollection } from '@services/financeDb/financeDb.copy';
import { migrateFinanceDb } from '@services/financeDb/financeDb.migrate';
import { COPY_SOURCES } from '@services/financeDb/financeDb.sources';
import { wipe } from '@services/financeDb/__tests__/integration-tests/financeDb.seed';
import { logs } from '@observability/log';
import { FINANCE_SHADOW_READS } from '../../financeDatabase.shadowReads';

const { ask } = useFinancePostgres();
const user = new Types.ObjectId();
const someone = new Types.ObjectId();
const pod = new Types.ObjectId();
const day = 86_400_000;
const past = (days: number) => new Date(Date.now() - days * day);
const COLLECTIONS = ['wallets', 'wallettransactions', 'walletwithdrawals', 'coinbalances', 'cointransactions', 'giftcards', 'payments', 'paymentreleases'];

const add = (collection: string, ...records: Record<string, unknown>[]) =>
  mongoose.connection.collection(collection).insertMany(records.map((record, at) => ({ created_at: past(at + 1), updated_at: past(at + 1), ...record })));
const copy = async () => {
  for (const source of COPY_SOURCES.filter(({ collection }) => COLLECTIONS.includes(collection))) await copyCollection(source);
};
const readOf = (query: string) => FINANCE_SHADOW_READS.find((read) => read.query === query) as ShadowRead;
const compare = (query: string, who = user) => compareAnswer(readOf(query), String(who), undefined, 0);
const factsOf = async (query: string, who = user) => readOf(query).facts((await readOf(query).ask(String(who))) as never);

beforeAll(() => migrateFinanceDb(), 30_000);
afterEach(() => wipe(ask));
beforeEach(async () => {
  jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
  await add('wallets', { user_id: user, balance: 1250.5, currency_symbol: '₹' });
  await add(
    'wallettransactions',
    { user_id: user, type: 'CREDIT', source: 'HOST_PAYOUT', amount: 1500.75, balance_after: 1500.75, pod_id: pod, reason: 'Dog walk' },
    { user_id: user, type: 'DEBIT', source: 'WITHDRAWAL', amount: 250.25, balance_after: 1250.5 }
  );
  await add(
    'walletwithdrawals',
    { user_id: user, withdrawal_id: 'WD-1', amount: 250.25, status: 'PAID', scheduled_for: past(2), requested_at: past(3), paid_at: past(1), allocations: [{ pod_id: pod, kind: 'HOST_PAYMENT', amount: 200.2 }, { pod_id: pod, kind: 'HOST_PAYMENT', amount: 50.05 }] },
    { user_id: someone, withdrawal_id: 'WD-2', amount: 99, status: 'REJECTED', withdrawer_role: 'VENUE', payout_method: 'UPI', reject_reason: 'Wrong account', requested_at: past(3) }
  );
  await add('coinbalances', { user_id: user, balance: 40, lifetime_earned: 90 }, { user_id: someone, balance: 0, lifetime_earned: 10 });
  const soon = new Date(Date.now() + 5 * day);
  await add(
    'cointransactions',
    { user_id: user, type: 'CREDIT', source: 'POD_JOIN', amount: 30, balance_after: 70, payment_id: 'DPAY-1', earn_pct: 2.5, spend_amount: 1200.4, expires_at: soon, remaining: 30, reason: 'Coins for a pod' },
    { user_id: user, type: 'CREDIT', source: 'POD_JOIN', amount: 20, balance_after: 40, expires_at: soon, remaining: 20 },
    { user_id: user, type: 'DEBIT', source: 'REDEEM', amount: 50, balance_after: 20 },
    { user_id: someone, type: 'CREDIT', source: 'POD_JOIN', amount: 10, balance_after: 10, expires_at: past(1), remaining: 10 }
  );
  const card = { purchaser_user_id: user, scope_type: 'ALL', initial_amount: 500, balance: 500, status: 'ACTIVE', expires_at: soon };
  await add(
    'giftcards',
    { ...card, code: 'CARD-1', payment_id: 'DPAY-C1', line_index: 0 },
    { ...card, code: 'CARD-2', payment_id: 'DPAY-C2', line_index: 0, expires_at: past(1) },
    { ...card, code: 'CARD-3', payment_id: 'DPAY-C3', line_index: 0, recipient_email: 'friend@x.com', status: 'REDEEMED', balance: 0, redeemed_by_user_id: someone, redeemed_at: past(1) },
    { ...card, code: 'CARD-4', payment_id: 'DPAY-C4', line_index: 0, expires_at: undefined, purchaser_user_id: someone, status: 'REDEEMED', balance: 0, redeemed_by_user_id: user, redeemed_at: past(2) }
  );
  const payment = { user_id: user, user_name: 'Asha', user_email: 'asha@x.com', description: 'Dog walk', target_type: 'POD', pod_id: pod, subtotal: 484.75, gst_pct: 5, gst_amount: 15.24, total: 499.99, status: 'SUCCESS', gateway: 'RAZORPAY', paid_at: past(1) };
  await add(
    'payments',
    { ...payment, payment_id: 'DPAY-1', invoice_no: 'INV-1', platform_fee_amount: 12.5, coupon_code: 'WELCOME', coupon_discount: 20.2, coins_redeemed: 5, coins_earned: 9, smart_incentive_amount: 3.33, round_off: 0.01, needs_refund: true },
    { ...payment, payment_id: 'DPAY-2', status: 'FAILED', gateway: 'DUMMY', paid_at: undefined, coupon_code: '' },
    { ...payment, payment_id: 'DPAY-3', user_id: someone, target_type: 'PRODUCT', pod_id: undefined }
  );
  await add(
    'paymentreleases',
    { release_id: 'REL-1', kind: 'HOST_PAYMENT', pod_id: pod, host_user_id: user, amount_requested: 1500.75, approved_amount: 1400.5, status: 'APPROVED', requested_at: past(2), reviewed_at: past(1) },
    { release_id: 'REL-2', kind: 'VENUE_BILLING', pod_id: pod, venue_id: new Types.ObjectId(), amount_requested: 300, status: 'PENDING', requested_at: past(2) }
  );
  await copy();
});

describe('the money questions', () => {
  it.each(FINANCE_SHADOW_READS.map(({ query }) => query))('%s: PostgreSQL gives the same answer', async (query) => {
    expect((await factsOf(query)).length).toBeGreaterThan(0);
    expect(await compare(query)).toEqual([]);
    expect(await compare(query, someone)).toEqual(query === 'myWallet' ? ['wallet is missing'] : []);
  });

  it('are about whole paise, and whole records', async () => {
    expect(await factsOf('myWallet')).toEqual([{ id: 'wallet', balance: 125_050 }]);
    expect(await factsOf('myCoinBalance')).toEqual([{ id: 'coins', balance: 40, lifetime_earned: 90, expiring_coins: 40, next_expiry_at: expect.any(String) }]);
    expect(await factsOf('myWithdrawals')).toEqual([expect.objectContaining({ withdrawal_id: 'WD-1', amount: 25_025, allocated: 25_025 })]);
    expect((await factsOf('withdrawalRequests')).map(({ withdrawal_id }) => withdrawal_id)).toEqual(['WD-1', 'WD-2']);
    expect((await factsOf('myGiftCards')).map(({ status }) => status).sort()).toEqual(['ACTIVE', 'EXPIRED', 'REDEEMED', 'REDEEMED']);
    expect(await factsOf('myPayments')).toEqual([
      expect.objectContaining({ payment_id: 'DPAY-1', total: 49_999, platform_fee: 1_250, coupon_code: 'WELCOME', needs_refund: true }),
      expect.objectContaining({ payment_id: 'DPAY-2', platform_fee: 0, coupon_code: null, invoice_no: null, paid_at: null }),
    ]);
    expect(await factsOf('paymentReleaseRequests')).toEqual([
      expect.objectContaining({ release_id: 'REL-1', approved_amount: 140_050 }),
      expect.objectContaining({ release_id: 'REL-2', approved_amount: null, reviewed_at: null }),
    ]);
  });

  it('has totals too for a member who only tried to pay', async () => {
    const tried = new Types.ObjectId();
    await add('payments', { payment_id: 'DPAY-4', user_id: tried, target_type: 'POD', subtotal: 10, total: 10, status: 'FAILED', gateway: 'RAZORPAY' });
    await copy();
    expect(await factsOf('payment totals of a member', tried)).toEqual([expect.objectContaining({ payment_count: 0, failed_count: 1, last_paid_at: null })]);
    expect(await compare('payment totals of a member', tried)).toEqual([]);
  });

  it.each([
    ['myWallet', 'UPDATE finance.account_balance SET balance_minor = balance_minor + 1', 'wallet.balance'],
    ['myWalletTransactions', 'UPDATE finance.journal_entry SET balance_after_minor = balance_after_minor + 1', '.balance_after'],
    ['myWithdrawals', 'UPDATE finance.withdrawal_allocation SET amount_paise = amount_paise + 1', '.allocated'],
    ['withdrawalRequests', `UPDATE finance.withdrawal SET status = 'PENDING'`, '.status'],
    ['myCoinBalance', 'UPDATE finance.coin_lot SET remaining = 1', 'coins.expiring_coins'],
    ['myCoinTransactions', 'UPDATE finance.journal_entry SET earn_pct = 1', '.earn_pct'],
    ['myGiftCards', 'UPDATE finance.gift_card SET balance_paise = 1', '.balance'],
    ['myPayments', 'UPDATE finance.payment SET total_paise = total_paise + 1', '.total'],
    ['payment totals of a member', 'UPDATE finance.payment SET total_paise = total_paise + 1', 'totals.paid_total'],
    ['payments', 'DELETE FROM finance.coupon_redemption', '.coupon_code'],
    ['paymentReleaseRequests', 'UPDATE finance.payment_release SET approved_amount_paise = 1', '.approved_amount'],
  ])('%s: a copy that is wrong is noticed', async (query, spoil, field) => {
    await ask(spoil);
    const differs = await compare(query);
    await copy();
    expect(differs).toContainEqual(expect.stringContaining(field));
    expect(await compare(query)).toEqual([]);
  });
});
