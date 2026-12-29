/** Every total of financial records is the same whether MongoDB or PostgreSQL adds it up. */
import mongoose, { Types, type PipelineStage } from 'mongoose';
import { useFinancePostgres } from '@test/finance-postgres';
import { requestIdentity } from '@observability/requestIdentity';
import { logs } from '@observability/log';
import { storeAdminCatalogService } from '@modules/commerce/store/store.admin.catalog.service';
import { storeDashboardService } from '@modules/commerce/store/store.dashboard.service';
import { smartIncentiveAdminService } from '@modules/engagement/smartIncentive/smartIncentive.admin.service';
import { salesByBrand } from '@modules/engagement/partnerEngagement/partnerEngagement.metrics';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { coinAdminService } from '@modules/finance/coin/coin.admin.service';
import { coinPayoutConversionService } from '@modules/finance/coin/coin.payoutConversion.service';
import { CouponModel } from '@modules/finance/coupon/coupon.model';
import { couponService } from '@modules/finance/coupon/coupon.service';
import { employeeExpenseService } from '@modules/finance/employeeExpense/employeeExpense.service';
import { expenseDashboard } from '@modules/finance/expense/expense.dashboard';
import { expenseService } from '@modules/finance/expense/expense.service';
import { breakdownService } from '@modules/finance/finance/breakdown.service';
import { paymentReleaseGroupService } from '@modules/finance/finance/paymentReleaseGroup.service';
import { podCancellationService } from '@modules/finance/finance/podCancellation.service';
import { giftCardAdminService } from '@modules/finance/giftcard/giftcard.admin.service';
import { FailedPaymentCaseModel } from '@modules/finance/failedPayment/failedPaymentCase.model';
import { GiftCardOrderModel } from '@modules/finance/giftcardOrder/giftCardOrder.model';
import { giftCardOrderAdminService } from '@modules/finance/giftcardOrder/giftCardOrder.admin.service';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { orderRefundService } from '@modules/finance/payment/payment.orderRefund.service';
import { paymentRoundOffService } from '@modules/finance/payment/payment.roundoff.service';
import { paymentService } from '@modules/finance/payment/payment.service';
import { paymentFiguresInMongo } from '@modules/finance/payment/payment.userSummary.service';
import { physicalGiftCardAdminService } from '@modules/finance/physicalGiftCard/physicalGiftCard.admin.service';
import { podExpenseService } from '@modules/finance/podExpense/podExpense.service';
import { loadIncentiveDays, loadIncentiveMix, loadIncentivesNow } from '@modules/platform/analytics/entity/incentives.data';
import { loadPodDays, loadPodPeriod } from '@modules/platform/analytics/entity/pods.data';
import { loadRewardsDays } from '@modules/platform/analytics/entity/rewards.data';
import { loadShopPeriod } from '@modules/platform/analytics/entity/shop.data';
import { PodModel } from '@modules/pods/pod/pod.model';
import { podDashboardService } from '@modules/pods/pod/pod.dashboard';
import { brandAnalytics } from '@modules/venues/ecommBrand/ecommBrand.analytics';
import { copyCollection } from '../../financeDb.copy';
import { recordsOf, sayInSql } from '../../financeDb.list';
import '../../financeDb.look';
import { migrateFinanceDb } from '../../financeDb.migrate';
import { askForReportsAgain } from '../../financeDb.reports';
import { COPY_SOURCES } from '../../financeDb.sources';
import { sayTotals } from '../../financeDb.totals';
import { askTheSwitchAgain } from '../../financeDb.together';
import { PEOPLE, seedAll, turnReports, wipe } from './financeDb.seed';

const { ask } = useFinancePostgres();
const [ONE] = PEOPLE;
const FROM = new Date('2026-11-01T00:00:00Z');
const TO = new Date('2026-12-01T00:00:00Z');
const COUPON = new Types.ObjectId();
const WINDOW = { days: 30, from: FROM, to: TO, prevFrom: new Date('2026-10-01T00:00:00Z'), prevTo: FROM, compare: 'previous', zone: 'Asia/Kolkata', city: null } as never;
const COPIED = new Set(COPY_SOURCES.map(({ collection }) => collection));
let warn: jest.SpyInstance;

/** Numbers to a millionth, and lists in an order of their own: groups come in none. */
const plain = (value: unknown): unknown =>
  JSON.parse(JSON.stringify(value ?? null), (_, one: unknown) => {
    if (typeof one === 'number') return Math.round(one * 1e6) / 1e6;
    return Array.isArray(one) ? [...one].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))) : one;
  });

/** The answer, or why there is none, and the records MongoDB was asked to add up for it. */
async function request(work: () => PromiseLike<unknown>) {
  const spy = jest.spyOn(mongoose.mongo.Collection.prototype, 'aggregate');
  const answer = await requestIdentity.run({ only_looks: true }, async () => work()).then(plain, (error: Error) => error.message);
  const mongo = spy.mock.contexts.map((collection) => (collection as mongoose.mongo.Collection).collectionName).filter((name) => COPIED.has(name));
  spy.mockRestore();
  return { answer, mongo };
}

/** The same answer from both, and MongoDB is not asked for what PostgreSQL has. */
async function compare(work: () => PromiseLike<unknown>) {
  await turnReports(ask, false);
  const before = await request(work);
  expect(before.mongo.length).toBeGreaterThan(0);
  await turnReports(ask, true);
  expect(await request(work)).toEqual({ answer: before.answer, mongo: [] });
  return before.answer;
}

beforeAll(() => migrateFinanceDb(), 30_000);
beforeEach(async () => {
  await CouponModel.collection.insertOne({ _id: COUPON, code: 'coupon_code-1' } as never);
  await PodModel.collection.insertOne({ _id: ONE, pod_title: 'Dog walk', deleted_at: FROM, created_at: FROM } as never);
  warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
  jest.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 11, 1));
});
afterEach(async () => {
  jest.restoreAllMocks();
  await wipe(ask);
  askForReportsAgain();
  askTheSwitchAgain();
});

/** Wallets, coins and gift cards have their movements in one table, and their balances in another. */
it('counts and shows only its own of what shares a table with others', async () => {
  const shared = ['wallets', 'coinbalances', 'giftcards', 'wallettransactions', 'cointransactions', 'giftcardtransactions'];
  for (const collection of shared) await seedAll(ask, collection);
  for (const collection of shared) {
    const source = COPY_SOURCES.find((one) => one.collection === collection)!;
    const { collection: mongo, schema } = Object.values(mongoose.models).find((one) => one.collection.name === collection)!;
    const total = sayTotals(source, schema, [{ $group: { _id: null, total: { $sum: 1 } } }])!;
    const { page, count } = sayInSql(source, schema, {}, { sort: { _id: 1 }, skip: 0, limit: null })!;
    const own = (await mongo.find({}).sort({ _id: 1 }).toArray()).map(({ _id }) => String(_id));
    expect([collection, own.length]).toEqual([collection, 8]);
    expect([collection, (await ask(total.sql, total.values)).map((row) => total.read(row))]).toEqual([collection, [{ _id: null, total: 8 }]]);
    expect([collection, Number((await ask(count.sql, count.values))[0].total)]).toEqual([collection, 8]);
    expect([collection, recordsOf((await ask(page.sql, page.values)) as { doc: string }[]).map(({ _id }) => String(_id))]).toEqual([collection, own]);
  }
}, 60_000);

const SERVICES: [string, string[], () => PromiseLike<unknown>][] = [
  ['the store', ['productorders', 'storereturns'], () => storeDashboardService.overview(365)],
  ['customers of the store', ['productorders'], () => storeAdminCatalogService.customersTable()],
  ['sales of brands', ['productorders'], async () => [...(await salesByBrand(PEOPLE))]],
  ['sales of one brand', ['productorders'], () => brandAnalytics(String(ONE), 90)],
  ['smart incentives', ['payments'], () => smartIncentiveAdminService.stats()],
  ['coins paid out', ['paymentreleases'], () => coinPayoutConversionService.stats()],
  ['a coupon', ['payments'], () => couponService.stats(String(COUPON))],
  ['the expense dashboard', ['expenses'], () => expenseDashboard()],
  ['expenses', ['expenses'], () => expenseService.summary()],
  ['the finance dashboard', ['payments', 'paymentreleases', 'podexpenses'], () => breakdownService.dashboardStats()],
  ['what a host earned', ['paymentreleases'], () => breakdownService.hostEarningsSummary(String(ONE))],
  ['tickets of cancelled pods', ['payments'], () => podCancellationService.stats()],
  ['gift cards', ['giftcards', 'giftcardtransactions'], () => giftCardAdminService.stats()],
  ['gift card orders', ['giftcardorders'], () => giftCardOrderAdminService.stats()],
  ['printed cards', ['physicalgiftcards', 'physicalgiftcardevents', 'physicalgiftcardbatches'], () => physicalGiftCardAdminService.stats()],
  ['round-offs', ['payments'], () => paymentRoundOffService.table()],
  ['payments', ['payments'], () => paymentService.totals()],
  ['payments that match', ['payments'], () => paymentService.totals({ search: 'asha' } as never)],
  ['payments of a member', ['payments'], () => paymentFiguresInMongo(ONE, null)],
  ['pod expenses', ['podexpenses'], () => podExpenseService.summary()],
  ['days of incentives', ['payments', 'commissionofferusages', 'giftcardorders', 'physicalgiftcardevents'], () => loadIncentiveDays(WINDOW)],
  ['incentives now', ['physicalgiftcards', 'commissionofferusages'], () => loadIncentivesNow(TO)],
  ['kinds of incentives', ['commissionofferusages', 'giftcardorders', 'physicalgiftcardbatches'], () => loadIncentiveMix(FROM, TO)],
  ['a month of pods', ['payments'], () => loadPodPeriod(FROM, TO)],
  ['days of pods', ['payments'], () => loadPodDays(FROM, TO, 'Asia/Kolkata')],
  ['a month of the shop', ['productorders'], () => loadShopPeriod(FROM, TO)],
  ['claims of employees', ['employeeexpenses'], () => employeeExpenseService.financeTable()],
  ['requests to be paid', ['paymentreleases'], () => paymentReleaseGroupService.table({ sort_by: 'total_requested' })],
  ['refunds of the pod shop', ['productorders', 'podshopreturns'], () => orderRefundService.table('POD_SHOP')],
  ['refunds of the store', ['productorders', 'storereturns'], () => orderRefundService.table('ECOMM')],
  ['what pods cost', ['podexpenses'], () => podExpenseService.podsTable()],
  ['what one pod cost', ['podexpenses'], () => podExpenseService.podSummary(String(ONE))],
  ['coins', ['coinbalances', 'cointransactions'], () => coinAdminService.stats()],
  ['days of rewards', ['cointransactions', 'giftcardtransactions'], () => loadRewardsDays(FROM, TO, 'Asia/Kolkata')],
  ['the pod dashboard', ['payments'], () => podDashboardService.load(90)],
];

it.each(SERVICES)('%s', async (_, collections, work) => {
  for (const source of COPY_SOURCES) if (collections.includes(source.collection)) await copyCollection(source);
  const empty = await compare(work);
  for (const collection of collections) await seedAll(ask, collection);
  expect(await compare(work)).not.toEqual(empty);
  expect(warn).not.toHaveBeenCalled();
}, 30_000);

describe('one pipeline', () => {
  /** What both databases say, and whether PostgreSQL was the one that answered. */
  const both = async (model: mongoose.Model<never>, stages: unknown[], options?: object) => {
    const work = () => model.aggregate(stages as PipelineStage[], options as never);
    await turnReports(ask, false);
    const { answer: mongo } = await request(work);
    await turnReports(ask, true);
    const { answer, mongo: asked } = await request(work);
    expect(answer).toEqual(mongo);
    return { answer: answer as Record<string, unknown>[], left: asked.length > 0 };
  };
  const group = (total: unknown, _id: unknown = null) => [{ $group: { _id, total } }];
  const YES_NO = (test: unknown) => group({ $sum: { $cond: [test, 1, 0] } });

  beforeEach(async () => {
    await seedAll(ask, 'payments');
    await seedAll(ask, 'productorders');
    await seedAll(ask, 'giftcardorders');
    await seedAll(ask, 'failedpaymentcases');
  });

  const SAID: [string, mongoose.Model<never>, unknown[]][] = [
    ['equal to null', PaymentModel, YES_NO({ $eq: ['$paid_at', null] })],
    ['not equal to null', PaymentModel, YES_NO({ $ne: [{ $ifNull: ['$paid_at', null] }, null] })],
    ['less than, where there is nothing', PaymentModel, YES_NO({ $lt: ['$paid_at', TO] })],
    ['no more than', PaymentModel, YES_NO({ $lte: ['$total', 12.01] })],
    ['more than', PaymentModel, YES_NO({ $or: [{ $gt: ['$total', 12.01] }, { $eq: ['$user_name', ''] }] })],
    ['a blank text and none', PaymentModel, group({ $sum: 1 }, '$user_name')],
    ['small letters', PaymentModel, group({ $sum: 1 }, { $toLower: '$user_name' })],
    ['one of several', PaymentModel, YES_NO({ $in: ['$status', ['SUCCESS', 'FAILED', null]] })],
    ['by more than one', PaymentModel, group({ $sum: '$total' }, { status: '$status', day: { $dateToString: { format: '%Y-%m', date: '$created_at' } } })],
    ['sets', PaymentModel, group({ $addToSet: '$user_id' })],
    ['a set of texts', PaymentModel, group({ $addToSet: '$user_name' })],
    ['the least and the most', PaymentModel, [{ $group: { _id: null, low: { $min: '$user_name' }, high: { $max: '$total' }, first: { $min: '$created_at' }, id: { $max: '$user_id' } } }]],
    ['the first and the last', PaymentModel, [{ $sort: { created_at: -1 } }, { $group: { _id: null, a: { $first: '$total' }, b: { $last: '$user_id' } } }]],
    ['a constant and what is missing', PaymentModel, group({ $sum: { $subtract: [100.5, { $ifNull: ['$coins_redeemed', 0] }] } })],
    ['three numbers', PaymentModel, group({ $sum: { $multiply: ['$total', 2, { $add: ['$gst_amount', 1] }] } })],
    ['a group and nothing of it', PaymentModel, [{ $group: { _id: null } }]],
    ['a set of numbers', PaymentModel, group({ $addToSet: '$total' })],
    ['groups of nobody', PaymentModel, [...group({ $sum: 1 }, '$user_name'), { $match: { _id: null } }]],
    ['yes, no and nothing', GiftCardOrderModel, YES_NO({ $and: ['$stock_short', { $gt: ['$paid_at', null] }] })],
    ['always nothing', PaymentModel, group({ $max: { $ifNull: [null, null] } })],
    ['nobody', PaymentModel, [{ $match: { total: 123_456 } }, ...group({ $sum: 1 })]],
    ['groups that fit, sorted, some of them', PaymentModel, [...group({ $sum: '$total' }, '$status'), { $match: { total: { $gte: 1 } } }, { $sort: { total: -1, _id: 1 } }, { $limit: 2 }]],
    ['how many groups', PaymentModel, [...group({ $sum: 1 }, '$user_id'), { $match: { _id: { $ne: null } } }, { $count: 'n' }]],
    ['no groups to count', PaymentModel, [{ $match: { total: 123_456 } }, ...group({ $sum: 1 }, '$user_id'), { $count: 'n' }]],
    ['groups in the order of a part', PaymentModel, [...group({ $sum: 1 }, { status: '$status' }), { $sort: { '_id.status': 1 } }]],
    ['every entry of a list', ProductOrderModel, [{ $unwind: '$line_items' }, { $match: { 'line_items.qty': { $gt: 1 } } }, { $group: { _id: '$line_items.brand_id', units: { $sum: '$line_items.qty' }, name: { $first: '$line_items.name' } } }, { $sort: { units: 1, _id: 1 } }]],
    ['a list added up', ProductOrderModel, [{ $addFields: { units: { $sum: '$line_items.qty' }, who: '$buyer_name' } }, { $match: { units: { $gte: 2 } } }, { $group: { _id: '$who', units: { $sum: '$units' } } }]],
    ['parts of records', ProductOrderModel, [{ $unwind: '$line_items' }, { $project: { _id: 0, at: '$created_at', what: '$line_items.product_id' } }]],
    ['how many a set has', ProductOrderModel, [{ $group: { _id: '$channel', orders: { $addToSet: '$_id' }, total: { $sum: '$total' }, other: { $sum: 1 } } }, { $project: { total: 1, orders: { $size: '$orders' } } }]],
    ['several at once', ProductOrderModel, [{ $match: { total: { $gt: 0 } } }, { $facet: { all: group({ $sum: '$total' }), by: group({ $sum: 1 }, '$channel') } }]],
  ];
  it.each(SAID)('%s', async (_, model, stages) => {
    expect((await both(model, stages)).left).toBe(false);
    expect(warn).not.toHaveBeenCalled();
  });

  it('says nothing of a request that is no GraphQL query', async () => {
    await turnReports(ask, true);
    const spy = jest.spyOn(mongoose.mongo.Collection.prototype, 'aggregate');
    await PaymentModel.aggregate(group({ $sum: 1 }));
    expect(spy).toHaveBeenCalledTimes(1);
  });

  /** Not said in SQL: MongoDB works it out from the records PostgreSQL has. */
  const CARRIED: [string, mongoose.Model<never>, unknown[]][] = [
    ['no groups', PaymentModel, [{ $match: { status: 'SUCCESS' } }]],
    ['a text that looks like a field', PaymentModel, [{ $addFields: { a: '$user_name' } }, { $project: { a: 1, 'metadata.note': 1 } }]],
    ['a stage nobody expects before', PaymentModel, [{ $limit: 3 }, ...group({ $sum: 1 })]],
    ['a stage nobody expects after', PaymentModel, [...group({ $sum: 1 }), { $unwind: '$total' }]],
    ['two lists taken apart', ProductOrderModel, [{ $unwind: '$line_items' }, { $unwind: '$tracking_events' }, ...group({ $sum: 1 })]],
    ['a field that is nothing', PaymentModel, [{ $addFields: { a: null } }, ...group({ $sum: 1 }, '$a')]],
    ['whether a total is there', PaymentModel, [...group({ $sum: 1 }), { $match: { total: { $exists: true } } }]],
    ['a total nobody made', PaymentModel, [...group({ $sum: 1 }), { $sort: { other: 1 } }]],
    ['records with their id', PaymentModel, [{ $project: { total: '$total' } }]],
    ['a total made of others', PaymentModel, [...group({ $sum: 1 }), { $project: { total: { $add: ['$total', 1] } } }]],
    ['the most of yes and no', ProductOrderModel, group({ $max: '$refund.finance_recorded' })],
    ['an average', PaymentModel, group({ $avg: '$total' })],
    ['a sum of words', PaymentModel, group({ $sum: '$user_name' })],
    ['a sum of several', PaymentModel, group({ $sum: { $sum: ['$total', 1] } })],
    ['a sum of words in a list', ProductOrderModel, group({ $sum: { $sum: '$line_items.name' } })],
    ['a constant that is yes', PaymentModel, group({ $sum: 1 }, { a: true })],
    ['a list of ids', GiftCardOrderModel, group({ $sum: 1 }, '$gift_card_ids')],
    ['no less than nothing', PaymentModel, YES_NO({ $gte: ['$paid_at', null] })],
    ['a list', PaymentModel, group({ $sum: 1 }, '$steps')],
    ['small letters of a number', PaymentModel, group({ $sum: 1 }, { $toLower: '$total' })],
    ['values of several kinds', PaymentModel, group({ $sum: 1 }, { $ifNull: ['$paid_at', 'never'] })],
    ['a choice said another way', PaymentModel, group({ $sum: { $cond: { if: { $eq: ['$status', 'FAILED'] }, then: 1, else: 0 } } })],
    ['a choice that was made already', PaymentModel, group({ $sum: { $cond: [true, 1, 0] } })],
    ['a choice by a field', PaymentModel, group({ $sum: { $cond: ['$total', 1, 0] } })],
    ['time between two moments', PaymentModel, group({ $sum: { $subtract: ['$paid_at', '$created_at'] } })],
    ['a day written another way', PaymentModel, group({ $sum: 1 }, { $dateToString: { format: '%d', date: '$created_at' } })],
    ['a day of a number', PaymentModel, [{ $match: { total: 123_456 } }, ...group({ $sum: 1 }, { $dateToString: { format: '%Y-%m', date: '$total' } })]],
    ['the other way round', PaymentModel, YES_NO({ $not: '$total' })],
    ['a sign nobody knows', PaymentModel, YES_NO({ $cmp: ['$total', 1] })],
    ['two fields', PaymentModel, YES_NO({ $eq: ['$total', '$subtotal'] })],
    ['words in order', PaymentModel, YES_NO({ $gt: ['$user_name', 'b'] })],
    ['one of several that cannot be said', PaymentModel, [{ $facet: { a: group({ $sum: 1 }), b: group({ $avg: '$total' }) } }]],
  ];
  it.each(CARRIED)('has %s worked out from what PostgreSQL has', async (_, model, stages) => {
    await model.collection.updateMany({}, { $set: { metadata: { note: '$total off' } } });
    for (const { collection } of [model]) await copyCollection(COPY_SOURCES.find((one) => one.collection === collection.name)!);
    expect((await both(model, stages)).left).toBe(false);
    expect(warn).not.toHaveBeenCalled();
  });

  const united = (coll: string, pipeline?: unknown[]) => [{ $match: { total: { $gt: 1 } } }, { $unionWith: pipeline ? { coll, pipeline } : coll }, { $sort: { _id: 1 } }, { $project: { total: 1 } }];
  it('unites records of two collections, all of them or some', async () => {
    expect((await both(PaymentModel, united('giftcardorders', [{ $match: { total: { $gt: 1 } } }]))).left).toBe(false);
    expect((await both(PaymentModel, united('giftcardorders'))).left).toBe(false);
  });

  it.each<[string, () => object[]]>([
    ['too many', () => Array.from({ length: 5_001 }, (__, no) => ({ payment_id: `P-${no}`, invoice_no: `I-${no}`, created_at: FROM }))],
    ['too large', () => [{ created_at: FROM, note: 'x'.repeat(8 * 1024 * 1024) }]],
  ])('does not carry records that are %s', async (_, records) => {
    await wipe(ask);
    await PaymentModel.collection.deleteMany({});
    await PaymentModel.collection.insertMany(records() as never[]);
    await copyCollection(COPY_SOURCES.find(({ collection }) => collection === 'payments')!);
    expect((await both(PaymentModel, group({ $avg: { $ifNull: ['$total', 1] } }))).left).toBe(true);
  }, 60_000);

  const LEFT: [string, mongoose.Model<never>, unknown[]][] = [
    ['an id as text', PaymentModel, [{ $match: { user_id: { $in: [String(ONE)] } } }, ...group({ $sum: 1 })]],
    ['a field in a list of words', FailedPaymentCaseModel, [{ $match: { 'sources.kind': 'x' } }, ...group({ $sum: 1 })]],
    ['records united with what stays there', PaymentModel, united('pods')],
    ['records united with what has no model', PaymentModel, united('nobody', [])],
  ];
  it.each(LEFT)('leaves %s to MongoDB', async (_, model, stages) => {
    expect((await both(model, stages)).left).toBe(true);
    expect(warn).not.toHaveBeenCalled();
  });

  it('looks at the originals alone where only some records make a row', () => {
    const source = COPY_SOURCES.find(({ collection }) => collection === 'payments')!;
    const [main] = source.tables;
    const some = { ...source, tables: [{ ...main, rows: () => [] }] };
    const said = sayTotals(some, PaymentModel.schema, [{ $match: { status: 'FAILED' } }, { $group: { _id: null, last: { $last: '$user_id' } } }]);
    expect(said?.sql).toBe(
      "SELECT (array_agg((s.doc #>> '{user_id,$oid}') ORDER BY s.id))[count(*)::int] AS c0 FROM restricted.source_document s " +
        "WHERE s.collection = 'payments' AND true AND (s.doc #> '{status}')::jsonb @> to_jsonb($1::text) HAVING count(*) > 0"
    );
  });

  it('leaves the order of a language to MongoDB, and not whether it may use the disk', async () => {
    expect((await both(PaymentModel, group({ $sum: 1 }), { collation: { locale: 'en' } })).left).toBe(true);
    expect((await both(PaymentModel, group({ $sum: 1 }), { allowDiskUse: true })).left).toBe(false);
  });

  it('has every different value of a field', async () => {
    const work = () => PaymentModel.distinct('user_id', { total: { $gte: 0 } });
    await turnReports(ask, true);
    const spy = jest.spyOn(PaymentModel.collection, 'distinct');
    const { answer } = await request(work);
    expect([spy.mock.calls.length, (answer as string[]).length]).toEqual([0, 3]);
    expect((await request(() => PaymentModel.distinct('user_id', { total: 123_456 }))).answer).toEqual([]);
    await turnReports(ask, false);
    expect((await request(work)).answer).toEqual(answer);
    expect((await request(() => PaymentModel.distinct('user_id').collation({ locale: 'en' }))).answer).toHaveLength(3);
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
