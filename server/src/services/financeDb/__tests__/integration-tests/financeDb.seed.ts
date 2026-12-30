import mongoose, { Types, type Model, type SchemaType } from 'mongoose';
import type { FinancePostgres } from '@test/finance-postgres';
import type { Column } from '../../financeDb.columns';
import { copyCollection } from '../../financeDb.copy';
import { askForReportsAgain } from '../../financeDb.reports';
import { COPY_SOURCES } from '../../financeDb.sources';
import type { CopySource } from '../../financeDb.table';
import { askTheSwitchAgain } from '../../financeDb.together';

type Fields = Record<string, unknown>;
let seq = 0;

const add = async (collection: string, fields: Fields): Promise<string> => {
  const { insertedId } = await mongoose.connection.collection(collection).insertOne(fields as never);
  return String(insertedId);
};

/** A pod booking of ₹499.99 that Razorpay took, as checkout leaves it. */
export function seedPayment({ metadata, ...over }: Fields & { metadata?: Fields } = {}): Promise<string> {
  seq += 1;
  return add('payments', {
    payment_id: `DPAY-${seq}`,
    invoice_no: `INV-${seq}`,
    user_id: new Types.ObjectId(),
    user_name: 'Asha',
    user_email: 'asha@x.com',
    user_phone: '9000000000',
    billing: { name: 'Asha', line1: '12 Park Road', city: 'Lucknow' },
    target_type: 'POD',
    pod_id: new Types.ObjectId(),
    description: 'Dog walk',
    subtotal: 484.75,
    gst_pct: 5,
    gst_amount: 15.24,
    total: 499.99,
    coupon_discount: 0,
    coins_redeemed: 0,
    status: 'SUCCESS',
    gateway: 'RAZORPAY',
    paid_at: new Date('2026-12-01T10:00:00Z'),
    created_at: new Date('2026-12-01T09:59:00Z'),
    updated_at: new Date('2026-12-01T10:00:00Z'),
    metadata: { razorpay_order_id: `order_${seq}`, razorpay_payment_id: `pay_${seq}`, ...metadata },
    steps: [
      { key: 'TICKET', status: 'DONE', detail: '', refs: ['T-1'], at: new Date('2026-12-01T10:00:01Z') },
      { key: 'RECEIPT_EMAIL', status: 'FAILED', detail: 'Mailbox full', refs: [], at: new Date('2026-12-01T10:00:02Z') },
    ],
    ...over,
  });
}

export const seedEvent = (payment: string, over: Fields = {}): Promise<string> =>
  add('paymentevents', {
    payment_doc_id: new Types.ObjectId(payment),
    type: 'CAPTURED',
    source: 'WEBHOOK',
    data: { message: 'Money arrived', amount_paise: 49_999 },
    created_at: new Date('2026-12-01T10:00:00Z'),
    ...over,
  });

export const seedCase = (payment: string, over: Fields = {}): Promise<string> =>
  add('failedpaymentcases', {
    payment_doc_id: new Types.ObjectId(payment),
    amount: 499.99,
    user_phone: '9000000000',
    latest_error: { code: 'BAD_REQUEST_ERROR', description: 'Bank declined' },
    resolution: { state: 'OPEN' },
    refund: { status: '', amount_paise: 0 },
    created_at: new Date('2026-12-02T10:00:00Z'),
    ...over,
  });

/** Empty every table, as if nothing had been copied yet. What was migrated stays. */
export async function wipe(ask: FinancePostgres['ask']): Promise<void> {
  const [{ tables }] = await ask(
    `SELECT string_agg(format('%I.%I', schemaname, tablename), ', ') AS tables FROM pg_tables WHERE schemaname IN ('finance', 'restricted') AND tablename <> 'schema_migration'`
  );
  await ask(`TRUNCATE ${tables}`);
}

/** Who and what the records of `seedAll` are about. */
export const PEOPLE = [new Types.ObjectId(), new Types.ObjectId(), new Types.ObjectId()];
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
    ...(row % 3 ? {} : { target_type: 'POD', status: row ? 'REFUNDED' : 'SUCCESS' }),
    ...(row === 1 ? { status: 'SUCCESS' } : {}),
    metadata: {
      razorpay_order_id: `order_${row}`,
      razorpay_payment_id: row % 2 ? `pay_${row}` : undefined,
      ...(row % 3 ? {} : { refunded_at: `2026-11-1${row}T10:00:00.000Z`, refund_reason: TEXTS[row], refunded_amount: 1 }),
      ...(row % 2 ? { store: { channel: 'PET_STORE', order_no: `S-${row}` } } : {}),
    },
  }),
  productorders: (row) => ({ line_items: row === 5 ? [] : [{ brand_id: ids(row), product_id: ids(row), name: `item ${row % 3}`, qty: 1 + row, gross: row * 10.25 }, { brand_id: ids(row + 1), product_id: ids(row + 1), name: `item ${(row + 1) % 3}`, qty: 2, gross: 99 }] }),
  podshopreturns: (row) => ({ refund: { status: 'PROCESSED', amount: row * 10.5, coins: row } }),
  paymentreleases: (row) => ({ breakdown: { version: 2, coins_converted: row * 5 } }),
  giftcardtransactions: () => ({ gift_card_id: new Types.ObjectId() }),
  physicalgiftcardevents: () => ({ card_id: new Types.ObjectId() }),
  commissionofferusages: () => ({ pod_id: new Types.ObjectId() }),
  hr_payroll_lines: () => ({ employee_id: new Types.ObjectId() }),
  hr_payroll_runs: () => ({ live: true }),
};

/** The fields a table does not let be empty. */
async function neverEmpty(ask: FinancePostgres['ask'], { tables }: CopySource): Promise<Set<string>> {
  const never = await ask("SELECT table_schema || '.' || table_name AS name, column_name FROM information_schema.columns WHERE is_nullable = 'NO' AND table_schema IN ('finance', 'restricted')");
  return new Set(never.flatMap(({ name, column_name }) => tables.filter((table) => table.name === name).flatMap(({ columns }) => columns[String(column_name)]?.[1] ?? [])));
}

/** Eight records of a collection in both databases, with every kind of value its fields may have, and with none. */
export async function seedAll(ask: FinancePostgres['ask'], collection: string): Promise<void> {
  const model = Object.values(mongoose.models).find((one) => one.collection.name === collection) as Model<unknown>;
  const source = COPY_SOURCES.find((one) => one.collection === collection)!;
  const columns = new Map(source.tables.flatMap((table) => Object.values(table.columns)).map((column) => [column[1], column]));
  const needed = await neverEmpty(ask, source);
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

/** Whether what only looks is answered by PostgreSQL. */
export const turnReports = async (ask: FinancePostgres['ask'], on: boolean): Promise<void> => {
  await ask(
    `INSERT INTO finance.write_switch (flow, together, decides) SELECT flow, $1, $1 AND flow = 'reports' FROM unnest(ARRAY['reports', 'records']) flow
     ON CONFLICT (flow) DO UPDATE SET together = excluded.together, decides = excluded.decides`,
    [on]
  );
  askForReportsAgain();
  askTheSwitchAgain();
};
