/** Every list of financial records says the same whether MongoDB or PostgreSQL answers it, however it is searched, filtered and sorted. */
import mongoose, { Types, type Model, type SchemaType } from 'mongoose';
import { useFinancePostgres } from '@test/finance-postgres';
import { logs } from '@observability/log';
import * as tables from '@utils/table-query';
import type { TableEntityConfig, TableFieldType, TableFilterInput, TableQueryInput } from '@utils/table-query';
import { podShopReturnService } from '@modules/commerce/podShopReturn/podShopReturn.service';
import { productOrderService } from '@modules/commerce/productOrder/productOrder.service';
import { storeOrderService } from '@modules/commerce/store/store.order.service';
import { storeReturnService } from '@modules/commerce/store/store.return.service';
import { commissionOfferService } from '@modules/engagement/commissionOffer/commissionOffer.service';
import { bankChecksTable } from '@modules/finance/bankCheck/bankCheck.queries';
import { coinPayoutConversionService } from '@modules/finance/coin/coin.payoutConversion.service';
import { expenseService } from '@modules/finance/expense/expense.service';
import { failedPaymentsTable } from '@modules/finance/failedPayment/failedPayment.read';
import { FailedPaymentCaseModel } from '@modules/finance/failedPayment/failedPaymentCase.model';
import { paymentReleaseService } from '@modules/finance/finance/paymentRelease.service';
import { giftCardAdminService } from '@modules/finance/giftcard/giftcard.admin.service';
import { giftCardOrderAdminService } from '@modules/finance/giftcardOrder/giftCardOrder.admin.service';
import { paymentRefundService } from '@modules/finance/payment/payment.refund.service';
import { paymentRoundOffService } from '@modules/finance/payment/payment.roundoff.service';
import { paymentService } from '@modules/finance/payment/payment.service';
import { payoutAuditTable, sendMoneyTransfersTable } from '@modules/finance/payout/payout.queries';
import { physicalGiftCardAdminService } from '@modules/finance/physicalGiftCard/physicalGiftCard.admin.service';
import { podExpenseService } from '@modules/finance/podExpense/podExpense.service';
import { walletService } from '@modules/finance/wallet/wallet.service';
import { HrPayrollLineModel, HrPayrollRunModel } from '@modules/hr/payroll/payroll.model';
import { LINE_TABLE_CONFIG, RUN_TABLE_CONFIG } from '@modules/hr/payroll/payroll.mapper';
import { podMemberService } from '@modules/pods/podMember/podMember.service';
import { rentalBookingTableService } from '@modules/venues/venueRental/rentalBookingTable.service';
import { copyCollection } from '../../financeDb.copy';
import { migrateFinanceDb } from '../../financeDb.migrate';
import { askForReportsAgain } from '../../financeDb.reports';
import { COPY_SOURCES } from '../../financeDb.sources';
import type { CopySource } from '../../financeDb.table';
import { allCopied, allCounted, askTheSwitchAgain } from '../../financeDb.together';
import { financeDb } from '../../financeDb.client';
import { pageFromPostgres } from '../../financeDb.list';
import { touch } from '@utils/mongoTransaction';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { ExpenseModel } from '@modules/finance/expense/expense.model';
import { CouponModel } from '@modules/finance/coupon/coupon.model';
import { GiftCardOrderModel } from '@modules/finance/giftcardOrder/giftCardOrder.model';
import type { Column } from '../../financeDb.columns';
import { wipe } from './financeDb.seed';

jest.mock('@utils/table-query', () => {
  const actual = jest.requireActual('@utils/table-query');
  return { ...actual, runTableQuery: jest.fn(actual.runTableQuery) };
});

const { ask } = useFinancePostgres();
const { runTableQuery } = jest.requireActual<typeof tables>('@utils/table-query');

const POD = new Types.ObjectId();
const PEOPLE = [POD, new Types.ObjectId(), new Types.ObjectId()];
const STAFF = { kind: 'PRODUCTS', userId: String(PEOPLE[1]) } as never;
const LISTS: [string, () => Promise<unknown>][] = [
  ['payments', () => paymentService.table()],
  ['payments of one shop', () => paymentService.tableForShop('ECOMM', null, null)],
  ['payments of the store', () => paymentService.tableForStore()],
  ['payments of a pod', () => paymentService.tableForPod(String(POD))],
  ['refunds', () => paymentRefundService.table()],
  ['refunds of some cities', () => paymentRefundService.table(null, { pod_id: { $in: PEOPLE } })],
  ['round-offs', () => paymentRoundOffService.table()],
  ['releases', () => paymentReleaseService.table()],
  ['coin payouts', () => coinPayoutConversionService.table()],
  ['withdrawals', () => walletService.withdrawalsTable()],
  ['transfers', () => sendMoneyTransfersTable()],
  ['payout log', () => payoutAuditTable('WITHDRAWAL')],
  ['bank checks', () => bankChecksTable()],
  ['failed payments', () => failedPaymentsTable(null)],
  ['expenses', () => expenseService.table()],
  ['expenses of a pod', () => podExpenseService.podExpensesTable(String(POD))],
  ['gift cards', () => giftCardAdminService.cardsTable()],
  ['gift card orders', () => giftCardOrderAdminService.table()],
  ['printed cards', () => physicalGiftCardAdminService.cardsTable()],
  ['printed card events', () => physicalGiftCardAdminService.eventsTable()],
  ['orders', () => productOrderService.table()],
  ['orders of a member', () => productOrderService.tableForUser(String(PEOPLE[1]))],
  ['orders of a brand', () => productOrderService.tableForBrands([POD])],
  ['store orders', () => storeOrderService.table()],
  ['store returns', () => storeReturnService.table()],
  ['pod shop returns', () => podShopReturnService.table(STAFF)],
  ['rentals', () => rentalBookingTableService.financeTable()],
  ['backouts', () => podMemberService.tableBackoutRefunds()],
  ['commission waivers', () => commissionOfferService.usagesTable(null)],
];

type Asked = Parameters<typeof runTableQuery>;
const asked = async (work: () => Promise<unknown>): Promise<Asked> => {
  const run = jest.mocked(tables.runTableQuery);
  run.mockClear();
  // What the page adds to its rows afterwards is not what is looked at here.
  await work().catch(() => undefined);
  return run.mock.calls[0] as Asked;
};

const TEXTS = ['Asha Rao', 'asha@x.com', '', null, undefined, 'zed (50%) off', 'Ärger', 'asha rao'];
const NUMBERS = [0, 12, 499, null, undefined, 7, 12, 100];
const ids = (row: number) => PEOPLE[row % 3];
/** A value a field of this kind may have, another for each row. */
function valueOf(path: string, type: SchemaType, column: Column | undefined, row: number): unknown {
  const { options } = type as { options: { enum?: unknown; unique?: boolean } };
  const allowed = ((type as { enumValues?: unknown[] }).enumValues ?? []).filter(Boolean);
  if (type.instance === 'ObjectId') return options.unique || /_doc_id$|^(order|line|target)_id$/.test(path) ? new Types.ObjectId() : ids(row);
  if (type.instance === 'Date') return row === 3 ? null : new Date(Date.UTC(2026, 10, 1 + ((row * 5) % 28), 18, 45, row, 7));
  if (type.instance === 'Boolean') return row % 2 === 0;
  if (type.instance === 'Number') return column?.[0] === 'paise' ? (NUMBERS[row] ?? 1) + row / 100 : (NUMBERS[row] ?? row);
  if (allowed.length > 0) return allowed[row % allowed.length];
  const names = /(^|[._])(id|no|ref|key|code|number|month)$/.test(path);
  return names ? `${path}-${row}` : TEXTS[row];
}

const at = (record: Record<string, unknown>, path: string, value: unknown) => {
  const steps = path.split('.');
  const last = steps.pop() as string;
  const inside = steps.reduce((object, step) => (object[step] ??= {}) as Record<string, unknown>, record);
  if (value !== undefined) inside[last] = value;
};

const EXTRA: Record<string, (row: number) => Record<string, unknown>> = {
  payments: (row) => ({
    metadata: {
      razorpay_order_id: `order_${row}`,
      razorpay_payment_id: row % 2 ? `pay_${row}` : undefined,
      ...(row % 3 ? {} : { refunded_at: `2026-11-1${row}T10:00:00.000Z`, refund_reason: TEXTS[row], refunded_amount: 1 }),
      ...(row % 2 ? { store: { channel: 'PET_STORE', order_no: `S-${row}` } } : {}),
    },
  }),
  productorders: (row) => ({ line_items: [{ brand_id: ids(row), product_name: TEXTS[row] ?? 'x', quantity: 1 }] }),
  paymentreleases: (row) => ({ breakdown: { version: 2, coins_converted: row * 5 } }),
  physicalgiftcardevents: () => ({ card_id: new Types.ObjectId() }),
  commissionofferusages: () => ({ pod_id: new Types.ObjectId() }),
  hr_payroll_lines: () => ({ employee_id: new Types.ObjectId() }),
  hr_payroll_runs: () => ({ live: true }),
};

/** The fields a table does not let be empty. */
async function neverEmpty({ tables }: CopySource): Promise<Set<string>> {
  const never = await ask("SELECT table_schema || '.' || table_name AS name, column_name FROM information_schema.columns WHERE is_nullable = 'NO' AND table_schema IN ('finance', 'restricted')");
  return new Set(never.flatMap(({ name, column_name }) => tables.filter((table) => table.name === name).flatMap(({ columns }) => columns[String(column_name)]?.[1] ?? [])));
}

async function seed(collection: string) {
  const model = Object.values(mongoose.models).find((one) => one.collection.name === collection) as Model<unknown>;
  const source = COPY_SOURCES.find((one) => one.collection === collection)!;
  const columns = new Map(source.tables.flatMap((table) => Object.values(table.columns)).map((column) => [column[1], column]));
  const needed = await neverEmpty(source);
  const rows = TEXTS.map((_, row) => {
    const record: Record<string, unknown> = { _id: new Types.ObjectId() };
    for (const [path, type] of Object.entries(model.schema.paths)) {
      if (path !== '_id' && path !== '__v' && ['String', 'Number', 'Date', 'Boolean', 'ObjectId'].includes(type.instance)) {
        const value = valueOf(path, type, columns.get(path), row);
        const always = needed.has(path) || Boolean((type.options as { default?: unknown }).default);
        at(record, path, always && !value && value !== 0 && value !== false ? valueOf(path, type, columns.get(path), 0) : value);
      }
    }
    return { ...record, ...EXTRA[collection]?.(row) };
  });
  await model.collection.insertMany(rows as never);
  await copyCollection(source);
}

const turn = async (on: boolean) => {
  await ask(
    `INSERT INTO finance.write_switch (flow, together, decides) SELECT flow, $1, $1 AND flow = 'reports' FROM unnest(ARRAY['reports', 'records']) flow
     ON CONFLICT (flow) DO UPDATE SET together = excluded.together, decides = excluded.decides`,
    [on]
  );
  askForReportsAgain();
  askTheSwitchAgain();
};

const FILTERS: Record<TableFieldType, (samples: unknown[]) => Omit<TableFilterInput, 'field'>[]> = {
  string: (samples) => [...enumLike(samples), { op: 'contains', value: 'ASHA' }, { op: 'contains', value: '(50%)' }, { op: 'eq', value: '' }],
  enum: (samples) => enumLike(samples),
  number: () => [{ op: 'eq', value: '12' }, { op: 'ne', value: '12' }, { op: 'gte', value: '7.01' }, { op: 'between', values: ['1', '100.5'] }, { op: 'in', values: ['0', '7'] }],
  date: () => [{ op: 'gte', value: '2026-11-10T18:45:02.007Z' }, { op: 'between', values: ['2026-11-02', '2026-11-12T23:59:59Z'] }],
  boolean: () => [{ op: 'is_true' }, { op: 'is_false' }],
} as never;
const enumLike = (samples: unknown[]): Omit<TableFilterInput, 'field'>[] => {
  const [one, two] = samples.map(String);
  return one ? [{ op: 'eq', value: one }, { op: 'ne', value: one }, { op: 'in', values: [one, two ?? one] }] : [];
};

/** Everything somebody can ask of a list. */
async function questions([model, , , config]: Asked): Promise<TableQueryInput[]> {
  const fields = Object.entries((config as TableEntityConfig).filterFields);
  const filters = await Promise.all(
    fields.map(async ([field, { path, paths, type }]) => {
      const samples = (await (model as unknown as Model<unknown>).collection.distinct(paths?.[0] ?? path ?? field)).filter(Boolean);
      return FILTERS[type](samples).map((filter): TableQueryInput => ({ filters: [{ field, ...filter } as TableFilterInput] }));
    })
  );
  const sorts = Object.keys((config as TableEntityConfig).sortFields).flatMap((sort_by) => ['asc', 'desc'].map((sort_dir) => ({ sort_by, sort_dir })));
  return [{}, { page: 2, page_size: 3 }, { search: 'aSHa' }, { search: '(50%)' }, { search: 'pay_1' }, { search: 'nobody at all' }, ...sorts, ...filters.flat()];
}

type Row = Record<string, unknown>;
const plain = (docs: unknown[]): Row[] => docs.map((doc) => JSON.parse(JSON.stringify((doc as { toObject(): object }).toObject())));
/** The total and the rows, or why it could not be asked. */
const answerOf = (work: Promise<{ docs: unknown[]; total: number }>) => work.then(({ docs, total }) => ({ total, rows: plain(docs) }), (error: Error) => ({ total: 0, rows: [], error: error.message }));

/** A blank text and none at all come in either order among themselves: then only what was sorted by is looked at, and that the same rows are there. */
function sorted(answer: Awaited<ReturnType<typeof answerOf>>, path: string | undefined) {
  const by = answer.rows.map((row) => path?.split('.').reduce<unknown>((value, step) => (value as Row | undefined)?.[step], row) || '');
  return by.includes('') && by.some((value) => typeof value === 'string' && value) ? { ...answer, by, rows: [...answer.rows].sort((a, b) => String(a._id).localeCompare(String(b._id))) } : answer;
}

let warn: jest.SpyInstance;
beforeAll(() => migrateFinanceDb(), 30_000);
beforeEach(() => {
  warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
});
afterEach(async () => {
  jest.restoreAllMocks();
  await wipe(ask);
  askForReportsAgain();
  askTheSwitchAgain();
});

/** Compares every answer; tells which questions were left to MongoDB, and how many rows PostgreSQL gave in all. */
async function compare(call: Asked) {
  const [model, base, , config, options] = call;
  const left = new Set<string>();
  let rows = 0;
  const count = jest.spyOn(model as unknown as Model<unknown>, 'countDocuments');
  const list = await questions(call);
  await turn(false);
  const mongo: Awaited<ReturnType<typeof answerOf>>[] = [];
  for (const query of list) mongo.push(await answerOf(runTableQuery(model, base, query, config, options)));
  await turn(true);
  for (const [index, query] of list.entries()) {
    count.mockClear();
    const answer = await answerOf(runTableQuery(model, base, query, config, options));
    const by = query.sort_by ? (config as TableEntityConfig).sortFields[query.sort_by] : undefined;
    if (count.mock.calls.length > 0) left.add(query.filters?.[0].field ?? query.sort_by ?? query.search ?? 'all');
    else rows += answer.rows.length;
    expect([query, sorted(answer, by)]).toEqual([query, sorted(mongo[index], by)]);
  }
  expect(warn.mock.calls).toEqual([]);
  return { left: [...left], rows };
}

const refused = () => ask("SELECT collection, field, problem FROM finance.migration_exception WHERE resolved_at IS NULL");

it.each(LISTS)('%s', async (name, work) => {
  const call = await asked(work);
  await seed((call[0] as unknown as Model<unknown>).collection.name);
  expect(await refused()).toEqual([]);
  const { left, rows } = await compare(call);
  // The items of an order are a list inside it, which PostgreSQL is not asked about: a brand's orders, and a search that looks at items.
  if (name === 'orders of a brand') expect([left[0], rows]).toEqual(['all', 0]);
  else expect([left, rows > 40]).toEqual([name === 'pod shop returns' ? ['aSHa', '(50%)', 'pay_1', 'nobody at all'] : [], true]);
}, 60_000);

it.each([
  ['payroll runs', HrPayrollRunModel, { live: true }, RUN_TABLE_CONFIG, undefined],
  ['payslips', HrPayrollLineModel, {}, LINE_TABLE_CONFIG, { projection: { 'bank.account_number_sealed': 0 as const } }],
])('%s', async (_, model, base, config, options) => {
  await seed(model.collection.name);
  expect(await refused()).toEqual([]);
  const { left, rows } = await compare([model as never, base, null, config, options]);
  expect([left, rows > 40]).toEqual([[], true]);
}, 60_000);

describe('a list of expenses', () => {
  const list = async (filter: Record<string, unknown> = {}, sort: Record<string, 1 | -1> = { expense_id: 1 }) => {
    const page = await pageFromPostgres<{ expense_id: string; amount: number }>(ExpenseModel, filter, { sort, skip: 0, limit: 50 });
    return page && page.docs.map(({ expense_id }) => expense_id).join(' ');
  };
  const expense = (expense_id: string, over: Record<string, unknown> = {}) => ({ expense_id, date: new Date('2026-12-01'), amount: 10, category: 'Food', payment_method: 'UPI', ...over });

  beforeEach(async () => {
    await turn(true);
    for (const collection of ['expenses', 'productorders']) await copyCollection(COPY_SOURCES.find((one) => one.collection === collection)!);
    await ExpenseModel.create([expense('E1'), expense('E2', { vendor_name: 'Paws & Co', amount: 25.5, created_at: new Date('2026-12-02') })]);
    await allCopied();
  });

  it('has what was written a moment ago', async () => {
    const written = ExpenseModel.create(expense('E3'));
    await written;
    expect(await list()).toBe('E1 E2 E3');
    await ExpenseModel.updateOne({ expense_id: 'E3' }, { $set: { amount: 99 } });
    expect(await list({ amount: { $gt: 25.5 } })).toBe('E3');
  });

  it('is left to MongoDB for a moment when what was written is slow to arrive', async () => {
    await allCounted();
    jest.spyOn(financeDb(), 'query').mockImplementationOnce((() => new Promise((resolve) => setTimeout(resolve, 900)).then(() => Promise.reject(new Error('slow')))) as never);
    await ExpenseModel.create(expense('E4'));
    const started = Date.now();
    expect(await list()).toBeNull();
    expect(Date.now() - started).toBeLessThan(850);
    await allCopied();
    // It failed: the copy that follows MongoDB brings it.
    expect(await list()).toBeNull();
  });

  it.each([
    ['deleted by a filter', () => ExpenseModel.deleteOne({ expense_id: 'E1' })],
    ['deleted as many', () => ExpenseModel.deleteMany({ expense_id: 'E1' })],
    ['found and deleted', () => ExpenseModel.findOneAndDelete({ expense_id: 'E1' })],
    ['deleted by itself', async () => (await ExpenseModel.findOne({ expense_id: 'E1' }))!.deleteOne()],
    ['written with others at once', () => ExpenseModel.bulkWrite([{ updateOne: { filter: { expense_id: 'E1' }, update: { $set: { amount: 1 } } } }])],
  ])('is left to MongoDB after one was %s', async (_, write) => {
    expect(await list()).toBe('E1 E2');
    await write();
    expect(await list()).toBeNull();
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 10_001);
    expect(await list()).not.toBeNull();
  });

  it('is left to MongoDB after a transaction this server does not follow', async () => {
    const session = await mongoose.startSession();
    touch(session, 'expenses', new Types.ObjectId());
    await session.endSession();
    expect(await list()).toBeNull();
  });

  it('is left to MongoDB while a record was refused, and while records are not written together', async () => {
    await ask("INSERT INTO finance.migration_exception (collection, record_id, field, problem) VALUES ('expenses', 'x', 'expense.amount', 'PostgreSQL refused the record (23502)')");
    expect(await list()).toBeNull();
    askForReportsAgain();
    await ask('UPDATE finance.migration_exception SET resolved_at = now()');
    expect(await list()).toBe('E1 E2');
    // It is asked again after a second.
    askForReportsAgain();
    await ask("UPDATE finance.write_switch SET together = false WHERE flow = 'records'");
    expect(await list()).toBeNull();
  });

  it('is left to MongoDB when PostgreSQL is not there, or has no such records', async () => {
    const page = { sort: { _id: 1 as const }, skip: 0, limit: 5 };
    expect(await pageFromPostgres(CouponModel, {}, page)).toBeNull();
    const url = process.env.POSTGRES_URL;
    process.env.POSTGRES_URL = '';
    const without = await list();
    process.env.POSTGRES_URL = url;
    expect(without).toBeNull();
  });

  it.each<[string, Record<string, unknown>, string | null]>([
    ['either of two', { $or: [{ expense_id: 'E1' }, { amount: 25.5 }] }, 'E1 E2'],
    ['more than and less than', { amount: { $gt: 10, $lt: 26 } }, 'E2'],
    ['a text after another', { vendor_name: { $gte: 'P' } }, 'E2'],
    ['a text that is there', { vendor_name: { $exists: true, $nin: [null, ''] } }, 'E2'],
    ['a field that was never written', { compensation_date: { $exists: false } }, ''],
    ['none of no values', { expense_id: { $nin: [] } }, 'E1 E2'],
    ['one of no values', { expense_id: { $in: [] } }, ''],
    ['words in a number', { amount: 5, vendor_name: /paws & co/i }, ''],
    ['a pattern', { vendor_name: /^Paws/i }, null],
    ['words in their own case', { vendor_name: /Paws/ }, null],
    ['neither of two', { $nor: [{ expense_id: 'E1' }] }, null],
    ['a remainder', { amount: { $mod: [5, 0] } }, null],
    ['a field nobody knows', { 'no-such.field': { $exists: true } }, null],
    ['a refund inside', { 'refunds.amount': 5 }, null],
  ])('finds %s, or leaves it to MongoDB', async (_, filter, found) => {
    expect(await list(filter)).toBe(found);
    if (found !== null) expect((await ExpenseModel.find(filter).sort({ expense_id: 1 })).map(({ expense_id }) => expense_id).join(' ')).toBe(found);
  });

  it.each<[string, Model<never>, Record<string, unknown>, number | null]>([
    ['yes or no', GiftCardOrderModel, { stock_short: true }, 4],
    ['not yes', GiftCardOrderModel, { stock_short: { $ne: true } }, 4],
    ['yes or no, inside the record', ProductOrderModel, { 'refund.finance_recorded': false }, 0],
    ['words in a number', GiftCardOrderModel, { $or: [{ quantity: 12 }], order_no: /ORDER_NO-1/i }, 1],
    ['a card among many', GiftCardOrderModel, { gift_card_ids: POD }, null],
    ['words among many', FailedPaymentCaseModel, { sources: /webhook/i }, null],
    ['a number without end', GiftCardOrderModel, { quantity: Number.POSITIVE_INFINITY }, null],
    ['letters with marks', GiftCardOrderModel, { buyer_name: /äRGER/i }, 1],
  ])('finds %s, or leaves it to MongoDB', async (_, model, filter, found) => {
    await seed(model.collection.name);
    const page = await pageFromPostgres(model, filter, { sort: { _id: 1 }, skip: 0, limit: 50 });
    expect(page && page.total).toBe(found);
    if (found !== null) expect(await model.countDocuments(filter)).toBe(found);
  });

  it('cannot be in the order of a list', async () => {
    expect(await list({}, { refunds: 1 })).toBeNull();
    expect(await pageFromPostgres(GiftCardOrderModel, {}, { sort: { gift_card_ids: 1 }, skip: 0, limit: 5 })).toBeNull();
  });

  it('throws what is wrong with the program itself', async () => {
    await expect(list({ $or: null as never })).rejects.toThrow();
  });

  it('never has what a record hides', async () => {
    await ProductOrderModel.collection.insertOne({ order_no: 'O-1', channel: 'POD_SHOP', access_key: 'secret', total: 5, created_at: new Date() } as never);
    await copyCollection(COPY_SOURCES.find((one) => one.collection === 'productorders')!);
    const page = (projection?: Record<string, 0 | 1>) => pageFromPostgres<{ toObject(): Record<string, unknown> }>(ProductOrderModel, {}, { sort: { _id: 1 }, skip: 0, limit: 5, projection });
    const [shown] = (await page())!.docs.map((doc) => doc.toObject());
    expect([shown.order_no, shown.access_key]).toEqual(['O-1', undefined]);
    const [little] = (await page({ order_no: 1 }))!.docs.map((doc) => doc.toObject());
    expect(Object.keys(little).sort((a, b) => a.localeCompare(b))).toEqual(['_id', 'order_no']);
  });
});
