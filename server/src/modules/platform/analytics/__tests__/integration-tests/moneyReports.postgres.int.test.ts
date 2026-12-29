/** The money pages of the Analytics console say the same whether MongoDB or PostgreSQL answers them. */
import mongoose, { Types } from 'mongoose';
import { useFinancePostgres } from '@test/finance-postgres';
import { copyCollection } from '@services/financeDb/financeDb.copy';
import { migrateFinanceDb } from '@services/financeDb/financeDb.migrate';
import { askForReportsAgain } from '@services/financeDb/financeDb.reports';
import { COPY_SOURCES } from '@services/financeDb/financeDb.sources';
import { wipe } from '@services/financeDb/__tests__/integration-tests/financeDb.seed';
import { loadHealthDays, loadHealthMix, loadHealthOpen, podsWithMostCases, refundWaits } from '../../entity/paymentHealth.data';
import { ledgerCategories, ledgerCombos, loadExpenseDays, loadExpensesOpen, podSpend, spendCategories } from '../../entity/expenses.data';
import { loadOutcomes, type HeldPod } from '../../entity/held-pods';
import { loadMarketingPeriod } from '../../entity/marketing.data';
import { loadPodDays, loadPodPeriod } from '../../entity/pods.data';
import { loadCardThemes, loadRewardsDays, loadRewardsLive, loadRewardsPeriod } from '../../entity/rewards.data';
import { loadPayoutDays, loadPayoutMix, loadPayoutsWaiting, topPaidOutPods } from '../../entity/payouts.data';
import { loadPaymentMix, loadPayoutsOwed, loadPodMoney, loadRevenueDays, loadRevenuePeriod } from '../../entity/revenue.data';
import { resolvePeriod, resolveWindow, type AnalyticsWindow } from '../../entity/window';

const { ask } = useFinancePostgres();
const NOW = new Date('2026-12-20T06:00:00Z');
const thisMonth = resolveWindow(30, NOW);
const lastYear = resolvePeriod({ days: 30, compare: 'YEAR' }, NOW);
const { from, to } = thisMonth;
const COLLECTIONS = [
  'payments', 'paymentreleases', 'wallets', 'walletwithdrawals', 'sendmoneytransfers',
  'payoutevents', 'failedpaymentcases', 'razorpaywebhookevents', 'payment_gateway_refunds',
  'expenses', 'podexpenses', 'employeeexpenses', 'cointransactions', 'coinbalances', 'giftcardtransactions', 'giftcards',
];

type Fields = Record<string, unknown>;
const at = (day: string) => new Date(`${day}Z`);
const id = () => new Types.ObjectId();
let seq = 0;
const no = (prefix: string) => {
  seq += 1;
  return `${prefix}-${seq}`;
};
const put = (collection: string, rows: Fields[]) => mongoose.connection.collection(collection).insertMany(rows as never);

const payment = (created_at: Date, over: Fields = {}) => ({
  payment_id: no('PAY'), user_id: id(), user_email: `${no('p')}@x.com`, target_type: 'POD', pod_id: id(), subtotal: 100, total: 100.1, gst_amount: 5.05,
  gateway: 'RAZORPAY', status: 'SUCCESS', finalize_state: 'DONE', created_at, metadata: {}, ...over,
});
const release = (kind: string, status: string, created_at: Date, reviewed_at: Date | null, over: Fields = {}) => ({
  release_id: no('REL'), kind, status, pod_id: id(), pod_title: 'Dog walk', amount_requested: 600.35, approved_amount: null, approval_reason: '', created_at, reviewed_at, ...over,
});
const withdrawal = (status: string, created_at: Date, over: Fields = {}) => ({
  withdrawal_id: no('WD'), user_id: id(), amount: 250.25, withdrawer_role: 'HOST', status, scheduled_for: created_at, created_at, paid_at: null, reviewed_at: null, ...over,
});
const transfer = (category: string | null, status: string, completed_at: Date | null, over: Fields = {}) => ({
  transfer_id: no('SM'), request_id: no('REQ'), amount: 75.5, category, payout: { status, completed_at, ...over }, created_at: at('2026-12-01T00:00:00'),
});
const event = (subject_kind: string, action: string, created_at: Date) => ({ subject_kind, subject_id: 's', action, dedupe_key: no('EV'), created_at });
const failedCase = (created_at: Date, state: string, closed: Date | null, over: Fields = {}) => ({
  payment_doc_id: id(), created_at, amount: 300.4, attempts: 2, pod_id: null, latest_error: null, resolution: { state, at: closed }, ...over,
});
const webhook = (received_at: Date, error = '') => ({ event_id: no('EVT'), event: 'payment.failed', received_at, error });
const refund = (status: string, created_at: Date, processed_at: Date | null, source = 'POD_CANCELLATION') => ({
  idempotency_key: no('KEY'), payment_doc_id: id(), source, amount_paise: 12_345, status, created_at, processed_at,
});

const expense = (date: Date, over: Fields = {}) => ({
  expense_id: no('EXP'), date, category: 'Travel', payment_method: 'UPI', amount: 100.25, compensation_status: 'NOT_REQUIRED', compensated_amount: 0, refunds: [], created_at: date, ...over,
});
const claim = (status: string, created_at: Date, reviewed_at: Date | null) => ({
  claim_id: no('CLM'), date: created_at, category: 'Food', payment_method: 'CASH', amount: 45.05, status, created_at, reviewed_at,
});
const coinMove = (type: string, source: string, amount: number, created_at: Date) => ({ user_id: id(), type, source, amount, balance_after: 0, created_at });
const cardMove = (type: string, amount: number, created_at: Date) => ({ gift_card_id: id(), type, source: 'PURCHASE', amount, balance_after: 0, created_at });
const card = (status: string, expires_at: Date, over: Fields = {}) => ({
  code: no('GC'), payment_id: no('CARD'), line_index: 0, status, initial_amount: 500, balance: 499.5, expires_at, created_at: at('2026-12-01T00:00:00'), scope_name: 'Pod Shop', ...over,
});

const POD = id();
const OTHER_POD = id();
const QUIET_POD = id();
/** 18:45 UTC is already the next day in India. */
const LATE = at('2026-12-10T18:45:00');

async function seed() {
  const samePayer = id();
  await put('payments', [
    payment(LATE, { pod_id: POD, user_id: samePayer }),
    payment(from, { pod_id: POD, user_id: samePayer, status: 'REFUNDED', metadata: { refunded_at: LATE.toISOString() } }),
    payment(at('2026-12-11T10:00:00'), { pod_id: OTHER_POD, metadata: { refunded_at: '2026-12-12T10:00:00.000Z', refunded_amount: 20.07 } }),
    payment(at('2026-12-11T10:00:00'), { target_type: 'PRODUCT', pod_id: null, user_id: null, user_email: 'guest@x.com', coupon_code: 'WOOF10', coupon_discount: 10.55, coins_redeemed: 12, metadata: { store: { channel: 'PET_STORE' } } }),
    payment(at('2026-12-11T11:00:00'), { target_type: 'PRODUCT', pod_id: null, user_id: null, user_email: 'guest@x.com' }),
    payment(at('2026-12-11T11:00:00'), { target_type: 'PRODUCT', pod_id: null, gateway: 'COD', status: 'PENDING' }),
    payment(at('2026-12-13T11:00:00'), { status: 'FAILED', coupon_code: 'WOOF10', coupon_discount: 5, coins_redeemed: 50 }),
    payment(at('2026-12-13T11:00:00'), { status: 'PENDING', finalize_state: 'FAILED' }),
    payment(at('2026-12-13T11:00:00'), { status: 'REFUNDED', finalize_state: 'FAILED' }),
    payment(at('2026-12-14T11:00:00'), { status: 'PENDING', finalize_state: 'FAILED', total: 0 }),
    payment(at('2026-12-14T11:00:00'), { status: 'PENDING', finalize_state: undefined }),
    payment(at('2026-11-10T11:00:00')),
    payment(at('2025-12-10T11:00:00')),
    payment(to),
  ]);
  await put('paymentreleases', [
    release('HOST_PAYMENT', 'APPROVED', at('2026-12-01T00:00:00'), LATE, { pod_id: POD, approved_amount: 500.05, breakdown: { version: 2, duncit_revenue: 150.55, club_admin_amount: 30.1, gst_amount: 90.2 } }),
    release('HOST_PAYMENT', 'APPROVED', at('2026-12-02T00:00:00'), at('2026-12-03T00:00:00'), { breakdown: { version: 1, duncit_revenue: 999, duncit_amount: 40, gst_amount: 5 } }),
    release('HOST_PAYMENT', 'APPROVED', at('2026-12-02T00:00:00'), at('2026-12-03T00:00:00'), { approval_reason: 'Auto-approved on pod completion', breakdown: { version: 3 } }),
    release('CLUB_ADMIN', 'APPROVED', at('2026-12-02T00:00:00'), LATE, { pod_id: POD, pod_title: 'Renamed later', breakdown: { version: 2, duncit_revenue: 150, gst_amount: 90 } }),
    release('VENUE_BILLING', 'REJECTED', at('2026-12-02T00:00:00'), at('2026-12-04T00:00:00')),
    release('VENUE_BILLING', 'PENDING', at('2026-12-05T00:00:00'), null),
    release('HOST_PAYMENT', 'APPROVED', at('2026-11-01T00:00:00'), at('2026-11-05T00:00:00')),
    release('HOST_PAYMENT', 'APPROVED', at('2025-12-01T00:00:00'), at('2025-12-05T00:00:00')),
  ]);
  await put('wallets', [{ user_id: id(), balance: 99.99 }, { user_id: id(), balance: 0 }, { user_id: id(), balance: 10.02 }]);
  await put('walletwithdrawals', [
    withdrawal('PAID', at('2026-12-01T00:00:00'), { paid_at: LATE, requested_amount: 400, approval_status: 'PARTIALLY_APPROVED', payout: { status: 'PAID', previous_payout_ids: ['pout_1', 'pout_2'] } }),
    withdrawal('PAID', at('2026-11-01T00:00:00'), { paid_at: at('2026-12-02T00:00:00'), withdrawer_role: 'VENUE_OWNER' }),
    withdrawal('PENDING', at('2026-12-06T00:00:00'), { approval_status: 'APPROVED', payout: { status: 'FAILED' } }),
    withdrawal('PENDING', at('2026-12-06T00:00:00'), { scheduled_for: at('2027-01-06T00:00:00') }),
    withdrawal('REJECTED', at('2026-12-07T00:00:00'), { reviewed_at: at('2026-12-08T00:00:00') }),
    withdrawal('PAID', at('2025-12-07T00:00:00'), { paid_at: at('2025-12-08T00:00:00') }),
  ]);
  await put('sendmoneytransfers', [
    transfer('VENDOR', 'PAID', LATE, { previous_payout_ids: ['pout_3'] }),
    transfer(null, 'PAID', at('2026-12-09T00:00:00')),
    transfer('SALARY', 'PAID', LATE),
    transfer('VENDOR', 'FAILED', LATE),
    transfer('VENDOR', 'PAID', at('2026-11-09T00:00:00')),
  ]);
  await put('payoutevents', [
    event('WITHDRAWAL', 'PAYOUT_PAID', LATE),
    event('SEND_MONEY', 'PAYOUT_FAILED', LATE),
    event('PAYROLL', 'PAYOUT_FAILED', LATE),
    event('WITHDRAWAL', 'APPROVED', LATE),
    event('WITHDRAWAL', 'PAYOUT_FAILED', at('2026-11-10T00:00:00')),
  ]);
  await put('failedpaymentcases', [
    failedCase(LATE, 'OPEN', null, { pod_id: POD, pod_title: 'Dog walk', latest_error: { reason: 'payment_cancelled', code: 'BAD_REQUEST_ERROR' } }),
    failedCase(at('2026-12-11T00:00:00'), 'BOOKED', at('2026-12-12T00:00:00'), { pod_id: POD, pod_title: 'Dog walk', latest_error: { reason: '', code: 'FINALIZE_FAILED' } }),
    failedCase(at('2026-12-11T00:00:00'), 'REFUNDED', at('2026-12-11T02:00:00'), { pod_id: OTHER_POD, pod_title: '' }),
    failedCase(at('2026-11-11T00:00:00'), 'REJECTED', LATE),
  ]);
  await put('razorpaywebhookevents', [webhook(LATE), webhook(LATE, 'No such payment'), webhook(at('2026-11-10T00:00:00'), 'Late')]);
  await put('payment_gateway_refunds', [
    refund('SUCCEEDED', at('2026-12-01T00:00:00'), LATE),
    refund('SUCCEEDED', at('2026-12-02T00:00:00'), at('2026-12-02T00:00:01.250'), 'BACKOUT'),
    refund('FAILED', at('2026-12-02T00:00:00'), null),
    refund('NOT_APPLICABLE', at('2026-12-02T00:00:00'), null),
    refund('SUCCEEDED', at('2026-11-02T00:00:00'), at('2026-11-03T00:00:00')),
  ]);
  await put('expenses', [
    expense(LATE, { compensation_status: 'PARTIAL', compensated_amount: 30.1, refunds: [{ refund_id: 'r1', amount: 5.5, date: LATE }, { refund_id: 'r2', amount: 4.5, date: LATE }] }),
    expense(LATE, { category: 'rent', related_from_type: 'VENUE', compensation_status: 'PENDING' }),
    expense(LATE, { category: 'Software' }),
    expense(at('2026-11-10T00:00:00')),
  ]);
  await put('podexpenses', [
    { ...expense(LATE), pod_id: POD, bill_url: '' },
    { ...expense(LATE, { category: 'Snacks' }), pod_id: POD, bill_url: 'https://x.com/bill.pdf' },
    { ...expense(at('2026-11-10T00:00:00')), pod_id: OTHER_POD, bill_url: '' },
  ]);
  await put('employeeexpenses', [
    claim('PENDING', LATE, null), claim('APPROVED', at('2026-12-01T00:00:00'), LATE), claim('REJECTED', at('2026-12-01T00:00:00'), at('2026-12-02T00:00:00')),
  ]);
  await put('cointransactions', [
    coinMove('CREDIT', 'PAYMENT_EARN', 40, LATE), coinMove('DEBIT', 'PAYMENT_REDEEM', 12, LATE), coinMove('DEBIT', 'COIN_EXPIRY', 3, LATE), coinMove('CREDIT', 'PAYMENT_EARN', 100, at('2025-01-01T00:00:00')),
  ]);
  await put('coinbalances', [0, 1, 49, 50, 200, 900].map((balance) => ({ user_id: id(), balance })));
  await put('giftcardtransactions', [cardMove('ISSUE', 500, LATE), cardMove('REDEEM', 0.5, LATE), cardMove('ISSUE', 100, at('2026-11-01T00:00:00'))]);
  await put('giftcards', [
    card('ACTIVE', at('2027-12-01T00:00:00')), card('ACTIVE', at('2026-12-02T00:00:00'), { scope_category_id: POD, scope_name: 'Pets' }), card('REDEEMED', at('2027-12-01T00:00:00'), { balance: 0 }),
  ]);
}

/** What a page shows of an answer: no order of rows it did not ask for, no empty parts of a key, no dust of decimals. */
const shown = (answer: unknown): unknown => {
  if (answer instanceof Types.ObjectId) return `ObjectId ${answer.toHexString()}`;
  if (answer instanceof Map) return shown([...answer].map(([_id, value]) => ({ _id, value })));
  if (typeof answer === 'number') return Math.round(answer * 1000) / 1000;
  if (Array.isArray(answer)) return answer.map((row) => JSON.stringify(shown(row))).sort((a, b) => a.localeCompare(b));
  if (answer === null || typeof answer !== 'object') return answer;
  const parts = Object.entries(answer).filter(([key, value]) => key === '_id' || (value !== null && value !== undefined));
  return Object.fromEntries(parts.sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => [key, shown(value)]));
};

const REPORTS: [name: string, ask: () => Promise<unknown>, says: (answer: never) => unknown][] = [
  ['revenue of a period', () => loadRevenuePeriod(from, to), ({ payers, failed, refunded, duncit }: Awaited<ReturnType<typeof loadRevenuePeriod>>) => [payers, failed, refunded, duncit]],
  ['money owed', loadPayoutsOwed, (owed: Awaited<ReturnType<typeof loadPayoutsOwed>>) => owed],
  ['revenue per day', () => loadRevenueDays(from, to, 'Asia/Kolkata'), ({ refunds }: Awaited<ReturnType<typeof loadRevenueDays>>) => refunds.map(({ _id }) => _id).sort((a, b) => a.localeCompare(b))],
  ['payment mix', () => loadPaymentMix(from, to), (rows: unknown[]) => rows.length],
  ['money per pod', () => loadPodMoney(from, to), (rows: Awaited<ReturnType<typeof loadPodMoney>>) => rows.find(({ _id }) => POD.equals(_id))?.refunded],
  ['payout days', () => loadPayoutDays(thisMonth), ({ sent, outcomes }: Awaited<ReturnType<typeof loadPayoutDays>>) => [sent.length, outcomes.reduce((sum, { failed }) => sum + failed, 0)]],
  ['payout days beside last year', () => loadPayoutDays(lastYear), ({ paid }: Awaited<ReturnType<typeof loadPayoutDays>>) => paid.filter(({ _id }) => !_id.current).length],
  ['payouts waiting', () => loadPayoutsWaiting(NOW), ({ waiting, due }: Awaited<ReturnType<typeof loadPayoutsWaiting>>) => [waiting, due]],
  ['payout mix', () => loadPayoutMix(from, to), ({ states }: Awaited<ReturnType<typeof loadPayoutMix>>) => states.length],
  ['pods paid most', () => topPaidOutPods(from, to), ([first]: Awaited<ReturnType<typeof topPaidOutPods>>) => [first.title, first.payouts, POD.equals(first._id)]],
  ['checkout days', () => loadHealthDays(thisMonth), ({ checkouts }: Awaited<ReturnType<typeof loadHealthDays>>) => checkouts.reduce((sum, { unbooked }) => sum + unbooked, 0)],
  ['refund waits', () => refundWaits(from, to), (waits: number[]) => Math.min(...waits)],
  ['open work', loadHealthOpen, ({ cases, refunds }: Awaited<ReturnType<typeof loadHealthOpen>>) => [cases, refunds]],
  ['health mix', () => loadHealthMix(from, to), ({ reasons }: Awaited<ReturnType<typeof loadHealthMix>>) => reasons.map(({ _id }) => _id).sort((a, b) => a.localeCompare(b))],
  ['expense days', () => loadExpenseDays(thisMonth), ({ ledger, pods }: Awaited<ReturnType<typeof loadExpenseDays>>) => [ledger.reduce((sum, { refunds }) => sum + refunds, 0), pods.reduce((sum, { no_bill }) => sum + no_bill, 0)]],
  ['expenses open', loadExpensesOpen, (open: Awaited<ReturnType<typeof loadExpensesOpen>>) => open],
  ['expenses by the way they were filed', () => ledgerCombos(from, to), (rows: unknown[]) => rows.length],
  ['expense categories', () => ledgerCategories(from, to), (rows: Awaited<ReturnType<typeof ledgerCategories>>) => rows.map(({ _id }) => _id)],
  ['pod and employee categories', () => spendCategories(from, to), (rows: unknown[][]) => rows.map(({ length }) => length)],
  ['spent per pod', () => podSpend(from, to), ([only]: Awaited<ReturnType<typeof podSpend>>) => [only.amount, only.count, POD.equals(only._id)]],
  ['coins and cards of a period', () => loadRewardsPeriod(from, to), ({ checkout_coins, cards_sold, value_sold }: Awaited<ReturnType<typeof loadRewardsPeriod>>) => [checkout_coins, cards_sold, value_sold]],
  ['coins and cards now', () => loadRewardsLive(NOW), ({ outstanding, holders, cards }: Awaited<ReturnType<typeof loadRewardsLive>>) => [outstanding, holders.get(0), holders.get(500), cards.get('EXPIRED')?.count]],
  ['coins and cards per day', () => loadRewardsDays(from, to, 'Asia/Kolkata'), ({ coins }: Awaited<ReturnType<typeof loadRewardsDays>>) => coins],
  ['gift card themes', () => loadCardThemes(from, to), (rows: unknown[]) => rows.length],
  ['ticket money of a period', () => loadPodPeriod(from, to), ({ revenue, payments }: Awaited<ReturnType<typeof loadPodPeriod>>) => [revenue, payments]],
  ['ticket money per day', () => loadPodDays(from, to, 'Asia/Kolkata'), ({ revenue }: Awaited<ReturnType<typeof loadPodDays>>) => revenue.length],
  ['ticket money of held pods', () => loadOutcomes([{ id: String(POD) }, { id: String(QUIET_POD) }] as HeldPod[]), (pods: Awaited<ReturnType<typeof loadOutcomes>>) => pods.get(String(POD))?.revenue],
  ['coupons', async () => (await loadMarketingPeriod(from, to, 'Asia/Kolkata')).coupons, (rows: unknown[]) => rows],
  ['pods with most cases', () => podsWithMostCases(from, to), ([first]: Awaited<ReturnType<typeof podsWithMostCases>>) => [first.cases, first.open, POD.equals(first._id)]],
];
const SAID: Record<string, unknown> = {
  'revenue of a period': [4, 1, 120, 160],
  'money owed': { releases_pending: 600, wallet_balance: 110, withdrawals_pending: 501 },
  'revenue per day': ['2026-12-11', '2026-12-12'],
  'payment mix': 3,
  'money per pod': 100.1,
  'payout days': [3, 2],
  'payout days beside last year': 1,
  'payouts waiting': [2, 1],
  'payout mix': 4,
  'pods paid most': ['Dog walk', 2, true],
  'checkout days': 2,
  'refund waits': 1250,
  'open work': [1, 1],
  'health mix': ['', 'FINALIZE_FAILED', 'payment_cancelled'],
  'pods with most cases': [2, 1, true],
  'expense days': [10, 2],
  'expenses open': { owed: 170, claims: 1 },
  'expenses by the way they were filed': 3,
  // The same amount spent on each: capitals come first, as MongoDB has them.
  'expense categories': ['Software', 'Travel', 'rent'],
  'pod and employee categories': [2, 1],
  'spent per pod': [200.5, 2, true],
  'coins and cards of a period': [12, 1, 500],
  'coins and cards now': [125, 2, 1, 1],
  'coins and cards per day': [{ _id: '2026-12-11', credited: 40, spent: 12, expired: 3 }],
  'gift card themes': 2,
  'ticket money of a period': [200, 2],
  'ticket money per day': 1,
  'ticket money of held pods': 100.1,
  coupons: [{ _id: { day: '2026-12-11', code: 'WOOF10' }, count: 1, discount: 10.55 }],
};

const turn = async (decides: boolean) => {
  await ask("INSERT INTO finance.write_switch (flow, together, decides) VALUES ('reports', $1, $1) ON CONFLICT (flow) DO UPDATE SET together = $1, decides = $1", [decides]);
  askForReportsAgain();
};

/** The financial collections MongoDB was asked about while `work` ran. */
const askedOfMongo = async (work: () => Promise<unknown>): Promise<string[]> => {
  const asked: string[] = [];
  mongoose.set('debug', (collection: string) => asked.push(collection));
  await work();
  mongoose.set('debug', false);
  return asked.filter((collection) => COLLECTIONS.includes(collection));
};

beforeAll(() => migrateFinanceDb(), 30_000);
beforeEach(async () => {
  await seed();
  for (const collection of COLLECTIONS) await copyCollection(COPY_SOURCES.find((source) => source.collection === collection)!);
}, 30_000);
afterEach(async () => {
  await wipe(ask);
  askForReportsAgain();
});

it('says the same from PostgreSQL as from MongoDB, on every report', async () => {
  await turn(false);
  const inMongo = new Map<string, unknown>();
  for (const [name, report] of REPORTS) inMongo.set(name, await report());
  await turn(true);
  for (const [name, report, says] of REPORTS) {
    let answer: unknown;
    expect([name, await askedOfMongo(async () => { answer = await report(); })]).toEqual([name, []]);
    expect([name, shown(answer)]).toEqual([name, shown(inMongo.get(name))]);
    expect([name, says(answer as never)]).toEqual([name, SAID[name]]);
  }
}, 60_000);

it('has zeroes and empty lists for a period without anything, from both', async () => {
  const quiet: AnalyticsWindow = resolveWindow(7, at('2020-01-10T00:00:00'));
  const empty = async () => [
    await loadRevenuePeriod(quiet.from, quiet.to), await loadRevenueDays(quiet.from, quiet.to, quiet.zone), await loadPodMoney(quiet.from, quiet.to),
    await loadPayoutDays(quiet), await topPaidOutPods(quiet.from, quiet.to), await loadHealthDays(quiet), await refundWaits(quiet.from, quiet.to),
  ];
  await turn(false);
  const inMongo = await empty();
  expect(inMongo[0]).toMatchObject({ collected: 0, payers: 0, refunds: 0, released: 0 });
  await turn(true);
  expect(shown(await empty())).toEqual(shown(inMongo));
});

it('leaves the ticket money of one city to MongoDB', async () => {
  await turn(true);
  const oneCity = { location: {}, pods: { pod_id: { $in: [POD] } } };
  let revenue = 0;
  expect(await askedOfMongo(async () => { ({ revenue } = await loadPodPeriod(from, to, oneCity)); })).toEqual(['payments']);
  expect(revenue).toBe(100);
});

it('is answered by MongoDB when a collection has not been copied whole', async () => {
  await turn(true);
  await ask("UPDATE finance.copy_state SET needs_copy = true WHERE collection = 'walletwithdrawals'");
  const asked = await askedOfMongo(() => loadPayoutsOwed());
  expect(asked).toContain('walletwithdrawals');
  expect(await loadPayoutsOwed()).toEqual(SAID['money owed']);
});
