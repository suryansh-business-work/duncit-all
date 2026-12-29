/** A record that breaks a rule of money is noticed, and does not happen once PostgreSQL has the last word on it. */
import mongoose, { Types } from 'mongoose';
import { useFinancePostgres } from '@test/finance-postgres';
import { useReplicaSet } from '@test/replica-set';
import { logs } from '@observability/log';
import { withTransaction } from '@utils/mongoTransaction';
import { PaymentGatewayRefundModel } from '@modules/finance/payment/payment.gatewayRefund.model';
import { queueGatewayRefund } from '@modules/finance/payment/payment.gatewayRefund';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { recordPaymentRefund } from '@modules/finance/payment/payment.refundRecord';
import { WalletWithdrawalModel } from '@modules/finance/wallet/wallet.model';
import { checkFinanceDb } from '../../financeDb.check';
import { paymentsDb } from '../../financeDb.client';
import { copyCollection } from '../../financeDb.copy';
import { migrateFinanceDb } from '../../financeDb.migrate';
import { COPY_SOURCES } from '../../financeDb.sources';
import { RECORDS, allCopied, allCounted, askTheSwitchAgain } from '../../financeDb.together';
import { seedPayment, wipe } from './financeDb.seed';

useReplicaSet();
const { ask } = useFinancePostgres();

type Fields = Record<string, unknown>;
const add = async (collection: string, fields: Fields) => String((await mongoose.connection.collection(collection).insertOne({ created_at: new Date(), ...fields } as never)).insertedId);
const copy = async (...collections: string[]) => {
  for (const source of COPY_SOURCES) if (collections.includes(source.collection)) await copyCollection(source);
};
const broken = () => ask('SELECT rule, record_id FROM finance.broken_rule ORDER BY 1, 2');
const REFUSED = { extensions: { code: 'MONEY_RULE_BROKEN' } };

beforeAll(() => migrateFinanceDb(), 30_000);
beforeEach(async () => {
  jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
  jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
  await wipe(ask);
});
afterEach(async () => {
  await allCopied();
  await allCounted();
  jest.restoreAllMocks();
});

describe('the rules', () => {
  const id = () => new Types.ObjectId();

  it('lets no more go back on a payment than was paid, whichever way it goes', async () => {
    const whole = await seedPayment({ status: 'REFUNDED', metadata: { refunded_amount: 499.99, refunded_at: new Date().toISOString() } });
    const rounded = await seedPayment({ metadata: { refunded_amount: 500.04, refunded_at: new Date().toISOString() } });
    const over = await seedPayment({ metadata: { refunded_amount: 500.05, refunded_at: new Date().toISOString() } });
    const refund = (payment: string, amount_paise: number, status = 'QUEUED') =>
      add('payment_gateway_refunds', { idempotency_key: String(id()), payment_doc_id: new Types.ObjectId(payment), source: 'BACKOUT', amount_paise, status });
    await refund(whole, 30_000, 'SUCCEEDED');
    await refund(whole, 19_999);
    await refund(whole, 49_999, 'NOT_APPLICABLE');
    const twice = [await refund(over, 49_999, 'SUCCEEDED'), await refund(over, 49_999, 'FAILED')].sort();
    await copy('payments', 'payment_gateway_refunds');
    expect(rounded).toBeTruthy();
    expect(await broken()).toEqual([
      ...twice.map((record_id) => ({ rule: 'Razorpay was asked to refund more than was paid', record_id })),
      { rule: 'more was refunded than was paid', record_id: over },
    ]);
  });

  it('lets one Razorpay payment pay for one checkout, or for the parts of one', async () => {
    const paid = (razorpay_payment_id: string, over: Fields = {}, more: Fields = {}) => seedPayment({ ...over, metadata: { razorpay_payment_id, ...more } });
    await paid('pay_parts', {}, { checkout_group: { id: 'G1' } });
    await paid('pay_parts', {}, { checkout_group: { id: 'G1' } });
    await paid('pay_failed');
    await paid('pay_failed', { status: 'FAILED' });
    const both = [await paid('pay_twice'), await paid('pay_twice')].sort();
    await copy('payments');
    expect(await broken()).toEqual(both.map((record_id) => ({ rule: 'one Razorpay payment paid for two checkouts', record_id })));
  });

  it('gives a guest who left, and a withdrawal, no more than there was', async () => {
    const backout = (refund_amount: number) => add('backoutrequests', { backout_no: String(id()), payment_amount: 100, refund_amount, status: 'FILLED' });
    await backout(100);
    const generous = await backout(101);
    const ask100 = (approved_amount: number | null, requested_amount: number | null = 100) =>
      add('walletwithdrawals', { withdrawal_id: String(id()), user_id: id(), amount: 100, requested_amount, approved_amount, status: 'PENDING', allocations: [] });
    await ask100(100);
    await ask100(null, null);
    const more = [await ask100(101), await ask100(101, null)].sort();
    await copy('backoutrequests', 'walletwithdrawals');
    expect(await broken()).toEqual([
      { rule: 'a guest who left gets back more than they paid', record_id: generous },
      ...more.map((record_id) => ({ rule: 'more was approved than was asked for', record_id })),
    ]);
  });

  it('gives no more back of an order or a rental than it cost, and sells one plan for one payment', async () => {
    const order = (total: number, refund?: number) => add('productorders', { payment_id: id(), order_no: String(id()), total, ...(refund && { refund: { status: 'PROCESSED', amount: refund } }) });
    const sentBack = (order_id: string, amount: number) => add('podshopreturns', { return_no: String(id()), order_id: new Types.ObjectId(order_id), refund: { status: 'PROCESSED', amount } });
    const whole = await order(100);
    await sentBack(whole, 60);
    await sentBack(whole, 40);
    const twice = await order(100, 100);
    const orders = [twice, await sentBack(twice, 1)].sort();
    const rental = (refund_due: number, refunded_amount = 0) => add('rentalbookings', { payment_doc_id: id(), rent_amount: 200, deposit_amount: 50, refund_due, refunded_amount, status: 'CANCELLED' });
    await rental(250, 250);
    const rentals = [await rental(251), await rental(0, 251)].sort();
    const plan = (razorpay_payment_id: string, status = 'PAID') => add('venueplanpurchases', { venue_id: id(), status, razorpay_payment_id, total_paise: 100 });
    await plan('');
    await plan('');
    await plan('pay_once');
    await plan('pay_once', 'REVIEW');
    const plans = [await plan('pay_both'), await plan('pay_both')].sort();
    await copy('productorders', 'podshopreturns', 'rentalbookings', 'venueplanpurchases');
    expect(await broken()).toEqual([
      ...rentals.map((record_id) => ({ rule: 'more of a rental goes back than was paid for it', record_id })),
      ...orders.map((record_id) => ({ rule: 'more of an order was refunded than it cost', record_id })),
      ...plans.map((record_id) => ({ rule: 'one Razorpay payment paid for two plans', record_id })),
    ]);
  });

  it('compares withdrawals and releases with what the wallet says', async () => {
    const user_id = id();
    const moved = (type: 'CREDIT' | 'DEBIT', source: string, amount: number, over: Fields) => add('wallettransactions', { user_id, type, source, amount, balance_after: 0, ...over });
    const withdrawal = async (no: string, status: string, back?: number) => {
      const record = await add('walletwithdrawals', { withdrawal_id: no, user_id, amount: 60, status, allocations: [] });
      await moved('DEBIT', 'WITHDRAWAL', 60, { withdrawal_id: no });
      if (back) await moved('CREDIT', 'WITHDRAWAL_REVERSAL', back, { withdrawal_id: no });
      return record;
    };
    await withdrawal('paid', 'PAID');
    await withdrawal('rejected', 'REJECTED', 60);
    const kept = [await withdrawal('not given back', 'REJECTED'), await withdrawal('given back too', 'PAID', 60)].sort();
    const release = async (release_id: string, status: string, approved_amount: number | null, credited: number) => {
      const record = await add('paymentreleases', { release_id, kind: 'HOST_PAYMENT', status, pod_id: id(), amount_requested: 80, approved_amount });
      if (credited) await moved('CREDIT', 'POD_COMPLETION', credited, { release_id });
      return record;
    };
    await release('full', 'APPROVED', null, 80);
    await release('part', 'APPROVED', 50, 50);
    await release('no wallet', 'APPROVED', 80, 0);
    const wrong = [await release('too much', 'APPROVED', 50, 80), await release('not approved', 'PENDING', null, 80)].sort();
    await copy('walletwithdrawals', 'wallettransactions', 'paymentreleases');
    const found = [
      ...wrong.map((record_id) => ({ rule: 'a release reached the wallet with another amount than was approved', record_id })),
      ...kept.map((record_id) => ({ rule: 'a withdrawal and what left the wallet for it differ', record_id })),
    ];
    expect(await broken()).toEqual(found);
    expect((await checkFinanceDb()).find(({ name }) => name.startsWith('rules'))).toEqual({ name: 'rules: records that break a rule of money', expected: 0, found: 4 });
  });
});

describe('a transaction that breaks one', () => {
  const turn = async (decides: boolean) => {
    await ask("INSERT INTO finance.write_switch (flow, together, decides) VALUES ('balances', false, false), ('records', true, $1)", [decides]);
    askTheSwitchAgain();
  };
  const booked = async () => (await PaymentModel.findById(await seedPayment()))!;
  const refund = (payment: Awaited<ReturnType<typeof booked>>, amount: number) => withTransaction((session) => recordPaymentRefund(payment, amount, 'Rained off', 'FINANCE', null, session));
  const refunded = async (payment: { _id: unknown }) => [
    (await PaymentModel.findById(payment._id).lean())?.metadata?.refunded_amount,
    (await ask('SELECT amount_paise::int AS paise FROM finance.payment_refund WHERE payment_id = $1', [String(payment._id)]))[0]?.paise,
  ];
  const outcome = async () => {
    await allCounted();
    return (await ask('SELECT compared::int, differed::int FROM finance.shadow_read WHERE query = $1', [RECORDS]))[0];
  };
  const queue = (payment: Awaited<ReturnType<typeof booked>>, key: string) => queueGatewayRefund({ payment, amount: 499.99, key, source: 'BACKOUT', reason: 'Left', initiatedBy: 'SYSTEM' });

  it('goes through and is written down while MongoDB decides alone', async () => {
    await turn(false);
    const payment = await booked();
    await refund(payment, 499.99);
    await refund(payment, 499.99);
    expect(await refunded(payment)).toEqual([999.98, 99_998]);
    expect(await outcome()).toEqual({ compared: 2, differed: 1 });
    expect((await ask('SELECT fields FROM finance.shadow_difference'))[0].fields).toBe(`${payment._id}: more was refunded than was paid`);
  });

  it('happens in neither database once PostgreSQL decides', async () => {
    await turn(true);
    const payment = await booked();
    await refund(payment, 499.99);
    await expect(refund(payment, 499.99)).rejects.toMatchObject(REFUSED);
    expect(await refunded(payment)).toEqual([499.99, 49_999]);
    expect(await outcome()).toEqual({ compared: 2, differed: 1 });
  }, 20_000);

  it('does not happen when a record does not fit its table', async () => {
    await turn(true);
    const [withdrawal] = await WalletWithdrawalModel.create([{ withdrawal_id: 'W1', user_id: new Types.ObjectId(), amount: 100, scheduled_for: new Date() }]);
    await allCopied();
    await expect(withTransaction((session) => WalletWithdrawalModel.updateOne({ _id: withdrawal._id }, { $set: { amount: -1 } }, { session }))).rejects.toMatchObject(REFUSED);
    expect((await WalletWithdrawalModel.findById(withdrawal._id))?.amount).toBe(100);
    expect(await ask('SELECT amount_paise::int AS paise FROM finance.withdrawal')).toEqual([{ paise: 10_000 }]);
  }, 20_000);

  it('lets one of two refunds asked for at the same moment through', async () => {
    await turn(true);
    const payment = await booked();
    const asked = await Promise.allSettled([queue(payment, 'pod_cancel:1'), queue(payment, 'backout:1')]);
    expect(asked.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
    expect(asked.find(({ status }) => status === 'rejected')).toMatchObject({ reason: REFUSED });
    expect(await PaymentGatewayRefundModel.countDocuments()).toBe(1);
    expect(await ask('SELECT amount_paise::int AS paise FROM finance.gateway_refund')).toEqual([{ paise: 49_999 }]);
    expect(await broken()).toEqual([]);
  }, 20_000);

  it('goes through in MongoDB while PostgreSQL is away', async () => {
    await turn(true);
    const payment = await booked();
    jest.spyOn(paymentsDb(), 'connect').mockImplementationOnce((() => Promise.reject(new Error('gone'))) as never);
    await refund(payment, 100);
    expect(await refunded(payment)).toEqual([100, undefined]);
  });
});
