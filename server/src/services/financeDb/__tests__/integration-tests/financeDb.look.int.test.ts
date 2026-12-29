/** A request that only looks gets the same financial records from PostgreSQL as from MongoDB; every other request gets them from MongoDB. */
import mongoose, { Types } from 'mongoose';
import { useFinancePostgres } from '@test/finance-postgres';
import { requestIdentity } from '@observability/requestIdentity';
import { logs } from '@observability/log';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { RazorpayWebhookEventModel } from '@modules/finance/failedPayment/razorpayWebhookEvent.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { looksDb } from '../../financeDb.client';
import { copyCollection } from '../../financeDb.copy';
import { onlyLooksPlugin } from '../../financeDb.look';
import { migrateFinanceDb } from '../../financeDb.migrate';
import { askForReportsAgain } from '../../financeDb.reports';
import { COPY_SOURCES } from '../../financeDb.sources';
import { allCopied, askTheSwitchAgain } from '../../financeDb.together';
import { seedPayment, wipe } from './financeDb.seed';

const { ask } = useFinancePostgres();
const user = new Types.ObjectId();
const pod = new Types.ObjectId();
let first: string;
let warn: jest.SpyInstance;

const turn = async (on: boolean) => {
  await ask(
    `INSERT INTO finance.write_switch (flow, together, decides) SELECT flow, $1, $1 AND flow = 'reports' FROM unnest(ARRAY['reports', 'records']) flow
     ON CONFLICT (flow) DO UPDATE SET together = excluded.together, decides = excluded.decides`,
    [on]
  );
  askForReportsAgain();
  askTheSwitchAgain();
};
/** What a request reads, and how often it asked MongoDB for financial records. */
async function request<T>(work: () => PromiseLike<T>, only_looks: boolean | null = true) {
  const { collection } = PaymentModel;
  const read = jest.spyOn(Object.getPrototypeOf(mongoose.mongo.FindCursor.prototype), 'toArray');
  const spies = [read, jest.spyOn(collection, 'findOne'), jest.spyOn(collection, 'countDocuments')];
  const answer = await requestIdentity.run({ only_looks: only_looks ?? undefined }, async () => work());
  const mongo = spies.reduce((sum, spy) => sum + spy.mock.calls.length, 0);
  spies.forEach((spy) => spy.mockRestore());
  return { answer: JSON.parse(JSON.stringify(answer ?? null)), mongo };
}

beforeAll(() => migrateFinanceDb(), 30_000);
beforeEach(async () => {
  warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
  await turn(true);
  await PodModel.collection.insertOne({ _id: pod, pod_title: 'Dog walk' } as never);
  const at = (day: number) => ({ created_at: new Date(Date.UTC(2026, 10, day)) });
  first = await seedPayment({ user_id: user, pod_id: pod, total: 499.99, ...at(3) });
  await seedPayment({ user_id: user, total: 20, status: 'FAILED', metadata: { note: null, list: [1, { a: 1, b: 2 }, [{ a: 3 }]] }, ...at(1) });
  await seedPayment({ total: 7.5, ...at(2) });
  await copyCollection(COPY_SOURCES.find(({ collection }) => collection === 'payments')!);
});
afterEach(async () => {
  await allCopied();
  jest.restoreAllMocks();
  await wipe(ask);
  askForReportsAgain();
  askTheSwitchAgain();
});

const QUESTIONS: [string, () => PromiseLike<unknown>][] = [
  ['one by its id', () => PaymentModel.findById(first)],
  ['one as plain data', () => PaymentModel.findById(first).lean()],
  ['one that is not there', () => PaymentModel.findById(new Types.ObjectId())],
  ['the latest of a member', () => PaymentModel.findOne({ user_id: String(user) }).sort({ created_at: -1 })],
  ['some, sorted another way', () => PaymentModel.find({ user_id: user }).sort([['created_at', 1]]).skip(1).limit(1)],
  ['all of them', () => PaymentModel.find()],
  ['only some fields', () => PaymentModel.find().select('total billing.city metadata.razorpay_order_id steps.key').lean()],
  ['fields without the id', () => PaymentModel.find().select({ total: 1, _id: 0 }).lean()],
  ['only the ids', () => PaymentModel.find({}, { _id: 1 }).lean()],
  ['all fields but some', () => PaymentModel.find().select({ steps: 0, 'billing.line1': 0, 'metadata.list.a': 0, _id: 0 }).lean()],
  ['two parts of one object', () => PaymentModel.find().select('billing.city billing.name metadata.list.b user_name.first').lean()],
  ['an object after a part of it', () => PaymentModel.find().select({ 'metadata.note': 1, 'metadata.list': 1 }).lean()],
  ['whether there is one', () => PaymentModel.exists({ user_id: user })],
  ['how many', () => PaymentModel.countDocuments({ total: { $gte: 20 } })],
];

it.each(QUESTIONS)('reads %s', async (_, work) => {
  const before = await request(work, false);
  expect(before.mongo).toBeGreaterThan(0);
  expect(await request(work)).toEqual({ answer: before.answer, mongo: 0 });
  expect(warn).not.toHaveBeenCalled();
});

it('looks up what a record refers to, which stays in MongoDB', async () => {
  const work = () => PaymentModel.findById(first).populate({ path: 'pod_id', model: PodModel, select: 'pod_title' });
  const { answer, mongo } = await request(work);
  expect([answer?.pod_id, mongo]).toMatchObject([{ pod_title: 'Dog walk' }, 1]);
  expect((await request(work, false)).answer).toEqual(answer);
});

it('says so when there has to be one', async () => {
  const work = () => PaymentModel.findById(new Types.ObjectId()).orFail(new Error('No such payment'));
  await expect(request(work)).rejects.toThrow('No such payment');
});

it.each<[string, () => PromiseLike<unknown>]>([
  ['what cannot be said in SQL', () => PaymentModel.find({ $expr: { $gt: ['$total', 10] } })],
  ['a piece of a list', () => PaymentModel.find({}, { steps: { $slice: 1 } })],
  ['in the order of a language', () => PaymentModel.find().collation({ locale: 'en' })],
  ['how many after the first', () => PaymentModel.countDocuments().skip(1)],
  ['how many, up to two', () => PaymentModel.countDocuments().limit(2)],
])('leaves %s to MongoDB', async (_, work) => {
  const before = await request(work, false);
  expect(await request(work)).toEqual(before);
  expect(before.mongo).toBeGreaterThan(0);
});

it('leaves everything to MongoDB for a request that changes something, and outside any request', async () => {
  const look = () => PaymentModel.findById(first).lean();
  expect((await request(look, null)).mongo).toBe(1);
  const spy = jest.spyOn(PaymentModel.collection, 'findOne');
  await look();
  expect(spy).toHaveBeenCalledTimes(1);
});

it('never takes the place of a write, a read inside a transaction, or a plan', async () => {
  const session = await mongoose.startSession();
  const { answer, mongo } = await request(async () => {
    await PaymentModel.updateOne({ _id: first }, { $set: { total: 5 } });
    await PaymentModel.find().session(session).lean();
    await PaymentModel.find().explain();
    return PaymentModel.findById(first).lean();
  });
  await session.endSession();
  expect([answer?.total, mongo]).toEqual([5, 2]);
});

it('reads them one after another from MongoDB', async () => {
  const { answer } = await request(async () => {
    const totals: number[] = [];
    for await (const { total } of PaymentModel.find().sort({ total: 1 }).cursor()) totals.push(total);
    return totals;
  });
  expect(answer).toEqual([7.5, 20, 499.99]);
});

it('leaves records PostgreSQL gets only with the copy to MongoDB', async () => {
  await RazorpayWebhookEventModel.collection.insertOne({ event_id: 'evt_1' } as never);
  expect((await request(() => RazorpayWebhookEventModel.countDocuments({ event_id: 'evt_1' }))).answer).toBe(1);
});

it('does not join a long line for a connection, nor ask where there is no PostgreSQL', async () => {
  const look = () => PaymentModel.countDocuments();
  expect((await request(look)).mongo).toBe(0);
  const taken = jest.spyOn(looksDb(), 'waitingCount', 'get').mockReturnValue(20);
  expect(await request(look)).toEqual({ answer: 3, mongo: 1 });
  taken.mockRestore();
  const url = process.env.POSTGRES_URL;
  process.env.POSTGRES_URL = '';
  const without = await request(look);
  process.env.POSTGRES_URL = url;
  expect(without).toEqual({ answer: 3, mongo: 1 });
});

it('gets the answer from MongoDB when PostgreSQL fails, and says so', async () => {
  jest.spyOn(looksDb(), 'query').mockImplementationOnce((() => Promise.reject(new Error('gone'))) as never);
  const look = () => PaymentModel.findById(first).lean();
  expect(await request(look)).toMatchObject({ answer: { total: 499.99 }, mongo: 1 });
  expect(warn).toHaveBeenCalledTimes(1);
});

it('never has what a record hides, unless it is asked for by name', async () => {
  await ProductOrderModel.collection.insertOne({ order_no: 'O-1', access_key: 'secret', total: 5 } as never);
  await copyCollection(COPY_SOURCES.find(({ collection }) => collection === 'productorders')!);
  const spy = jest.spyOn(ProductOrderModel.collection, 'findOne');
  const plain = await request(() => ProductOrderModel.findOne({ order_no: 'O-1' }).lean());
  const asked = await request(() => ProductOrderModel.findOne({ order_no: 'O-1' }).select('+access_key').lean());
  expect([plain.answer.access_key, asked.answer.access_key]).toEqual([undefined, 'secret']);
  expect(spy).not.toHaveBeenCalled();
});

describe('a GraphQL request', () => {
  const tell = async (operation: string | undefined) => {
    const hooks = await onlyLooksPlugin.requestDidStart!({} as never);
    await (hooks as { didResolveOperation(context: unknown): Promise<void> }).didResolveOperation({ operation: operation && { operation } });
    return requestIdentity.current()?.only_looks;
  };

  it.each([['query', true], ['mutation', false], [undefined, false]])('of the kind %s only looks: %s', async (operation, looks) => {
    expect(await requestIdentity.run({}, () => tell(operation))).toBe(looks);
  });

  it('that nobody is known to have sent changes nothing', async () => {
    expect(await tell('query')).toBeUndefined();
  });
});
