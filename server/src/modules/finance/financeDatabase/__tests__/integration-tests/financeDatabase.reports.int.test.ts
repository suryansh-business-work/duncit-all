/** Totals and reports answered by PostgreSQL say what MongoDB says, and MongoDB answers whenever PostgreSQL cannot. */
import mongoose, { Types } from 'mongoose';
import { useFinancePostgres } from '@test/finance-postgres';
import { logs } from '@observability/log';
import { computeMetrics } from '@modules/finance/founder/founder.compute';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { paymentUserSummaryService } from '@modules/finance/payment/payment.userSummary.service';
import { financeDb } from '@services/financeDb/financeDb.client';
import { copyCollection } from '@services/financeDb/financeDb.copy';
import { migrateFinanceDb } from '@services/financeDb/financeDb.migrate';
import { askForReportsAgain } from '@services/financeDb/financeDb.reports';
import { COPY_SOURCES } from '@services/financeDb/financeDb.sources';
import { seedPayment, wipe } from '@services/financeDb/__tests__/integration-tests/financeDb.seed';

const { ask } = useFinancePostgres();
const member = new Types.ObjectId();
const from = new Date('2026-10-01T00:00:00Z');
const to = new Date('2026-12-31T00:00:00Z');
const MONEY = ['total_revenue', 'gross_profit', 'aov', 'mrr', 'todays_revenue', 'revenue_growth_pct', 'total_expenses', 'net_profit', 'successful_payments', 'failed_payments', 'returning_customers'];
let warn: jest.SpyInstance;

const turn = async (decides: boolean) => {
  await ask(
    "INSERT INTO finance.write_switch (flow, together, decides) VALUES ('reports', $1, $1) ON CONFLICT (flow) DO UPDATE SET together = $1, decides = $1",
    [decides]
  );
  askForReportsAgain();
};
const copyMoney = async () => {
  for (const source of COPY_SOURCES.filter(({ collection }) => ['payments', 'expenses'].includes(collection))) await copyCollection(source);
};
const summary = (who = member, scope: Parameters<typeof paymentUserSummaryService.summary>[2] = null) => paymentUserSummaryService.summary(String(who), false, scope);
const revenue = async () => {
  const metrics = await computeMetrics(from, to, {});
  return MONEY.map((key) => [key, metrics[key]]);
};
/** The two databases add in a different order, so a sum can differ in its last binary digit. */
const withoutFloatNoise = (answer: unknown): unknown =>
  JSON.parse(JSON.stringify(answer, (_key, value: unknown) => (typeof value === 'number' ? Number(value.toFixed(6)) : value)));
/** Whether MongoDB was asked for totals of payments while `work` ran. */
const asksMongo = async (work: () => Promise<unknown>) => {
  const aggregate = jest.spyOn(PaymentModel, 'aggregate');
  await work();
  const asked = aggregate.mock.calls.length > 0;
  aggregate.mockRestore();
  return asked;
};

beforeAll(() => migrateFinanceDb(), 30_000);
beforeEach(async () => {
  warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
  const at = (day: string) => ({ created_at: new Date(day), paid_at: new Date(day) });
  await seedPayment({ user_id: member, total: 499.99, platform_fee_amount: 24.99, coins_redeemed: 20, ...at('2026-12-01T10:00:00Z') });
  await seedPayment({ user_id: member, total: 0.1, platform_fee_amount: 0.2, ...at('2026-11-30T23:59:59.999Z') });
  await seedPayment({ user_id: member, total: 300, status: 'REFUNDED', metadata: { refunded_at: '2026-12-02T10:00:00.000Z' }, ...at('2026-12-01T00:00:00Z') });
  await seedPayment({ user_id: member, total: 200, metadata: { refunded_at: '2026-12-02T10:00:00.000Z', refunded_amount: 50.05 }, ...at('2026-09-15T00:00:00Z') });
  await seedPayment({ user_id: member, total: 80, status: 'FAILED', paid_at: null, created_at: from });
  await seedPayment({ total: 1000, platform_fee_amount: 50, ...at(new Date().toISOString()) });
  const spent = (day: string, amount: number) => ({ expense_id: `EXP-${day}`, date: new Date(day), amount, created_at: new Date(day) });
  await mongoose.connection.collection('expenses').insertMany([spent('2026-10-01', 40.4), spent('2026-12-31', 9.6), spent('2026-08-15', 100)]);
  await copyMoney();
});
afterEach(async () => {
  jest.restoreAllMocks();
  await wipe(ask);
  askForReportsAgain();
});

it('says the same from PostgreSQL as from MongoDB, without asking MongoDB', async () => {
  const before = [await summary(), await revenue()];
  expect(before[0]).toMatchObject({ payment_count: 4, failed_count: 1, paid_total: 1000.09, refund_count: 2, refunded_total: 350.05, coins_redeemed: 20, last_paid_at: '2026-12-01T10:00:00.000Z' });
  expect(Object.fromEntries(before[1] as [string, { value: number }][])).toMatchObject({ total_expenses: { value: 50 }, failed_payments: { value: 1 }, returning_customers: { value: 1 } });
  await turn(true);
  expect(withoutFloatNoise([await summary(), await revenue()])).toEqual(withoutFloatNoise(before));
  expect(await asksMongo(revenue)).toBe(false);
  expect(await asksMongo(summary)).toBe(false);
});

it('has nothing for a member who never paid', async () => {
  const nobody = new Types.ObjectId();
  const before = await summary(nobody);
  await turn(true);
  expect(await summary(nobody)).toEqual(before);
  expect(await asksMongo(() => summary(nobody))).toBe(false);
  expect(before).toMatchObject({ payment_count: 0, last_paid_at: null });
});

it('leaves a caller who may see only some cities to MongoDB', async () => {
  await turn(true);
  expect(await asksMongo(summary)).toBe(false);
  expect(await asksMongo(() => summary(member, { pod_id: { $in: [] } }))).toBe(true);
  expect(await summary(member, { pod_id: { $in: [] } })).toMatchObject({ payment_count: 0 });
});

it('is answered by MongoDB while the switch is off, and PostgreSQL is not asked again at once', async () => {
  await turn(false);
  const query = jest.spyOn(financeDb(), 'query');
  expect(await asksMongo(summary)).toBe(true);
  await summary();
  expect(query).toHaveBeenCalledTimes(1);
});

it.each([
  ['has not been copied whole', 'needs_copy = true'],
  ['was last checked days ago', "last_full_copy_at = now() - interval '3 days'"],
])('is answered by MongoDB when the copy %s', async (_, state) => {
  await turn(true);
  expect(await asksMongo(summary)).toBe(false);
  await ask(`UPDATE finance.copy_state SET ${state} WHERE collection = 'payments'`);
  // What it said is taken for granted for a second.
  expect(await asksMongo(summary)).toBe(false);
  jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 1_001);
  expect(await asksMongo(summary)).toBe(true);
});

it('is answered by MongoDB when PostgreSQL fails, and that is written down', async () => {
  await turn(true);
  jest.spyOn(financeDb(), 'query').mockImplementationOnce((() => Promise.reject(new Error('gone'))) as never);
  expect(await summary()).toMatchObject({ payment_count: 4 });
  expect(warn).toHaveBeenCalledWith('financeDb', 'report', expect.objectContaining({ error: expect.objectContaining({ message: 'gone' }) }));
});

it('is not asked at all where there is no PostgreSQL', async () => {
  await turn(true);
  expect(await asksMongo(summary)).toBe(false);
  const url = process.env.POSTGRES_URL;
  process.env.POSTGRES_URL = '';
  const asked = await asksMongo(summary);
  process.env.POSTGRES_URL = url;
  expect(asked).toBe(true);
});
