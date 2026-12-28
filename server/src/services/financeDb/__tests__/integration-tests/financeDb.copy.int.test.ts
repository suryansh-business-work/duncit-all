/** MongoDB's financial records copied into a real PostgreSQL 19: whole, exact, and in step. */
import mongoose, { Types } from 'mongoose';
import { useFinancePostgres } from '@test/finance-postgres';
import { closeFinanceDb, financeDb, financeDbConfigured, inFinanceTransaction } from '../../financeDb.client';
import { SQL_TYPE } from '../../financeDb.columns';
import { copyCollection, copyRecords } from '../../financeDb.copy';
import { migrateFinanceDb } from '../../financeDb.migrate';
import { FINANCE_DB_MIGRATIONS } from '../../migrations';
import { COPY_SOURCES } from '../../financeDb.sources';
import type { CopySource } from '../../financeDb.table';
import { seedCase, seedEvent, seedPayment, wipe } from './financeDb.seed';

const { ask } = useFinancePostgres();
const source = (collection: string): CopySource => COPY_SOURCES.find((each) => each.collection === collection) as CopySource;
const payments = source('payments');
const oid = (id: string) => new Types.ObjectId(id);
const mongo = (collection: string) => mongoose.connection.collection(collection);

beforeAll(async () => {
  await migrateFinanceDb();
}, 30_000);
afterEach(() => wipe(ask));

describe('the tables', () => {
  it('are made once, whoever starts first', async () => {
    await expect(Promise.all([migrateFinanceDb(), migrateFinanceDb()])).resolves.toEqual([[], []]);
    expect(await ask('SELECT name FROM finance.schema_migration ORDER BY name')).toEqual(FINANCE_DB_MIGRATIONS.map(({ name }) => ({ name })));
  });

  it('refuse a migration that was changed after it ran, and keep nothing of one that fails', async () => {
    const [first] = FINANCE_DB_MIGRATIONS;
    await expect(migrateFinanceDb([{ ...first, sql: `${first.sql} ` }])).rejects.toThrow('was changed after it was applied');
    await expect(migrateFinanceDb([...FINANCE_DB_MIGRATIONS, { name: '9999-broken', sql: 'CREATE TABLE finance.half (id int); SELECT nothing' }])).rejects.toThrow();
    expect(await ask(`SELECT to_regclass('finance.half') AS half`)).toEqual([{ half: null }]);
    expect(await ask('SELECT count(*)::int AS applied FROM finance.schema_migration')).toEqual([{ applied: FINANCE_DB_MIGRATIONS.length }]);
  });

  it('have every column the copy writes, of the type it writes', async () => {
    const rows = await ask<{ at: string; type: string }>(
      `SELECT table_schema || '.' || table_name || '.' || column_name AS at,
              CASE WHEN data_type = 'ARRAY' THEN 'text[]' WHEN data_type = 'timestamp with time zone' THEN 'timestamptz' ELSE data_type END AS type
       FROM information_schema.columns WHERE table_schema IN ('finance', 'restricted')`
    );
    const actual = new Map(rows.map(({ at, type }) => [at, type]));
    for (const { tables } of COPY_SOURCES) {
      for (const { name, columns, key, parent } of tables) {
        for (const [column, [kind]] of Object.entries(columns)) expect([`${name}.${column}`, actual.get(`${name}.${column}`)]).toEqual([`${name}.${column}`, SQL_TYPE[kind]]);
        expect(Object.keys(columns)).toEqual(expect.arrayContaining([...key, parent]));
      }
    }
  });

  it('cannot lose a row to the server itself, nor show contact details to the web view', async () => {
    await copyRecords(payments, [oid(await seedPayment())]);
    await expect(financeDb().query('DELETE FROM finance.payment')).rejects.toThrow('permission denied');
    await expect(financeDb().query('DROP TABLE finance.payment')).rejects.toThrow('must be owner');
    await expect(ask('SELECT * FROM restricted.payment_billing', [], 'viewer')).rejects.toThrow('permission denied');
    expect(await ask('SELECT buyer FROM finance.payment_log', [], 'viewer')).toEqual([{ buyer: 'Asha' }]);
  });
});

describe('one payment', () => {
  it('counts a coupon as used only when the money arrived', async () => {
    const ids = [await seedPayment({ coupon_code: 'WELCOME', status: 'FAILED' }), await seedPayment({ coupon_code: 'WELCOME', status: 'REFUNDED' })];
    await copyRecords(payments, ids.map(oid));
    expect(await ask('SELECT paid FROM finance.coupon_redemption ORDER BY paid')).toEqual([{ paid: false }, { paid: true }]);
  });

  it('becomes rows that say the same thing, to the paisa', async () => {
    const id = await seedPayment({ coupon_code: 'WELCOME', coupon_discount: 50, ticket_discount_amount: 20.5, metadata: { ticket_amount: 1.15, shipping: { total: 30 } } });
    expect(await copyRecords(payments, [oid(id)])).toBeGreaterThan(0);
    const [row] = await ask('SELECT * FROM finance.payment');
    expect(row).toMatchObject({ id, status: 'SUCCESS', sold_by: 'POD_BOOKING', total_paise: '49999', subtotal_paise: '48475', gst_paise: '1524', ticket_paise: '115', ticket_discount_paise: '2050', shipping_paise: '3000', invoice_no: expect.stringMatching(/^INV-/), created_at: new Date('2026-12-01T09:59:00Z') });
    expect(await ask('SELECT key, position, status, detail, refs FROM finance.payment_step ORDER BY position')).toEqual([
      { key: 'TICKET', position: '0', status: 'DONE', detail: null, refs: ['T-1'] },
      { key: 'RECEIPT_EMAIL', position: '1', status: 'FAILED', detail: 'Mailbox full', refs: [] },
    ]);
    expect(await ask('SELECT code, discount_paise, paid FROM finance.coupon_redemption')).toEqual([{ code: 'WELCOME', discount_paise: '5000', paid: true }]);
    expect(await ask('SELECT amount_paise FROM finance.payment_capture')).toEqual([{ amount_paise: '49999' }]);
    expect(await ask('SELECT email, phone, user_email, line1 FROM restricted.payment_billing')).toEqual([{ email: null, phone: null, user_email: 'asha@x.com', line1: '12 Park Road' }]);
    expect(await ask('SELECT * FROM finance.payment_refund')).toEqual([]);
    expect(await ask('SELECT * FROM finance.migration_exception')).toEqual([]);
  });

  it('keeps its original beside them, with every field', async () => {
    const id = await seedPayment({ something_new: { deep: [1, 'two'] } });
    await copyRecords(payments, [oid(id)]);
    const [{ doc }] = await ask('SELECT doc::text AS doc FROM restricted.source_document');
    expect(mongoose.mongo.BSON.EJSON.parse(doc)).toEqual(await mongo('payments').findOne({ _id: oid(id) }));
  });

  it('reads in rupees in the log, with its refund, its failure and its history', async () => {
    const whole = await seedPayment({ status: 'REFUNDED', metadata: { refunded_at: '2026-12-03T10:00:00.000Z', refund_reason: 'Pod cancelled', razorpay_refund_ids: ['rfnd_1'] } });
    const part = await seedPayment({ metadata: { refunded_at: '2026-12-04T10:00:00.000Z', refunded_amount: 100.5 } });
    const failed = await seedPayment({ status: 'FAILED', paid_at: null, steps: undefined, coupon_code: 'LATE', metadata: { razorpay_payment_id: undefined } });
    await seedEvent(whole);
    await seedCase(failed, { refund: { status: 'DONE', amount_paise: 49_999, attempts: 1 } });
    for (const each of COPY_SOURCES) await copyCollection(each);
    const log = await ask('SELECT id, status, amount, refunded, refund_reason, failed_case, failure, coupon, razorpay_payment_id FROM finance.payment_log ORDER BY payment_no');
    expect(log).toEqual([
      expect.objectContaining({ id: whole, amount: '499.99', refunded: '499.99', refund_reason: 'Pod cancelled', failed_case: null }),
      expect.objectContaining({ id: part, status: 'SUCCESS', refunded: '100.50' }),
      expect.objectContaining({ id: failed, status: 'FAILED', refunded: null, failed_case: 'OPEN', failure: 'Bank declined', coupon: 'LATE', razorpay_payment_id: null }),
    ]);
    expect(await ask('SELECT paid FROM finance.coupon_redemption')).toEqual([{ paid: false }]);
    expect(await ask('SELECT amount_paise, status FROM finance.case_refund')).toEqual([{ amount_paise: '49999', status: 'DONE' }]);
    const history = await ask('SELECT kind, what, detail FROM finance.payment_timeline WHERE id = $1 ORDER BY at', [whole]);
    expect(history).toEqual([
      { kind: 'EVENT', what: 'CAPTURED', detail: 'Money arrived' },
      { kind: 'STEP', what: 'TICKET', detail: null },
      { kind: 'STEP', what: 'RECEIPT_EMAIL', detail: 'Mailbox full' },
    ]);
  });
});

describe('a record that changed', () => {
  it('is updated, and one that did not costs nothing', async () => {
    const id = await seedPayment({ status: 'PENDING' });
    await copyRecords(payments, [oid(id)]);
    expect(await copyRecords(payments, [oid(id)])).toBe(0);
    await mongo('payments').updateOne({ _id: oid(id) }, { $set: { status: 'SUCCESS' } });
    expect(await copyRecords(payments, [oid(id)])).toBeGreaterThan(0);
    expect(await ask('SELECT status FROM finance.payment')).toEqual([{ status: 'SUCCESS' }]);
  });

  const loseOneStepAndOnePayment = async () => {
    const gone = await seedPayment({ paid_at: 'soon' });
    const shorter = await seedPayment();
    await copyCollection(payments);
    await mongo('payments').updateOne({ _id: oid(shorter) }, { $pop: { steps: 1 } } as never);
    await mongo('payments').deleteOne({ _id: oid(gone) });
    return { gone, shorter };
  };
  const expectOnly = async (shorter: string) => {
    expect(await ask('SELECT id FROM finance.payment')).toEqual([{ id: shorter }]);
    expect(await ask('SELECT key FROM finance.payment_step')).toEqual([{ key: 'TICKET' }]);
    expect(await ask('SELECT needs_copy, records FROM finance.copy_state WHERE collection = $1', ['payments'])).toEqual([{ needs_copy: false, records: '1' }]);
    expect(await ask('SELECT * FROM finance.migration_exception')).toEqual([]);
  };

  it('loses the rows it no longer has, and so does one that was deleted; nothing else is touched', async () => {
    const { gone, shorter } = await loseOneStepAndOnePayment();
    expect(await copyRecords(payments, [oid(gone), oid(shorter)])).toBeGreaterThan(0);
    await copyCollection(payments);
    await expectOnly(shorter);
  });

  it('loses a table it is no longer about', async () => {
    const id = await seedPayment({ coupon_code: 'WELCOME' });
    await copyRecords(payments, [oid(id)]);
    await mongo('payments').updateOne({ _id: oid(id) }, { $set: { coupon_code: null } });
    await copyRecords(payments, [oid(id)]);
    expect(await ask('SELECT * FROM finance.coupon_redemption')).toEqual([]);
    expect(await ask('SELECT id FROM finance.payment')).toEqual([{ id }]);
  });

  it('is put right by the daily check in the same way', async () => {
    const { shorter } = await loseOneStepAndOnePayment();
    expect(await copyCollection(payments)).toBeGreaterThan(0);
    await expectOnly(shorter);
    expect(await copyCollection(payments)).toBe(0);
  });

  it('is found by the daily check even when nobody said so', async () => {
    const id = await seedPayment();
    await seedPayment();
    expect(await copyCollection(payments)).toBeGreaterThan(0);
    expect(await copyCollection(payments)).toBe(0);
    await ask('UPDATE finance.payment SET total_paise = 1 WHERE id = $1', [id]);
    expect(await copyCollection(payments)).toBe(1);
    expect(await ask('SELECT DISTINCT total_paise FROM finance.payment')).toEqual([{ total_paise: '49999' }]);
    expect(await ask('SELECT changed_in_last_copy FROM finance.copy_state WHERE collection = $1', ['payments'])).toEqual([{ changed_in_last_copy: '1' }]);
  });
});

describe('a record that does not fit', () => {
  it('is reported by itself, without its value, and holds nothing else back', async () => {
    const good = await seedPayment();
    const bad = await seedPayment({ status: 'LOST' });
    const nameless = await seedPayment({ payment_id: undefined });
    await copyCollection(payments);
    expect(await ask('SELECT id FROM finance.payment')).toEqual([{ id: good }]);
    expect(await ask('SELECT record_id, field, problem, resolved_at FROM finance.migration_exception ORDER BY record_id')).toEqual([
      { record_id: bad, field: 'payment.payment_status_check', problem: 'PostgreSQL refused the record (23514)', resolved_at: null },
      { record_id: nameless, field: 'payment.payment_no', problem: 'PostgreSQL refused the record (23502)', resolved_at: null },
    ]);
    await mongo('payments').updateOne({ _id: oid(bad) }, { $set: { status: 'FAILED' } });
    await copyRecords(payments, [oid(bad)]);
    expect(await ask('SELECT record_id FROM finance.migration_exception WHERE resolved_at IS NOT NULL')).toEqual([{ record_id: bad }]);
    expect(await ask('SELECT count(*)::int AS n FROM finance.payment')).toEqual([{ n: 2 }]);
  });

  it('is copied without the one value that is wrong, which is noted and noted once', async () => {
    const id = await seedPayment({ paid_at: 'soon' });
    await copyRecords(payments, [oid(id)]);
    await copyRecords(payments, [oid(id)]);
    expect(await ask('SELECT paid_at FROM finance.payment')).toEqual([{ paid_at: null }]);
    expect(await ask('SELECT field, problem FROM finance.migration_exception ORDER BY field')).toEqual([
      { field: 'finance.payment.paid_at', problem: 'Expected a date' },
      { field: 'finance.payment_capture.captured_at', problem: 'Expected a date' },
    ]);
  });

  it('says only that the record was refused when PostgreSQL names no column', async () => {
    const id = await seedPayment({ steps: [{ key: 'TICKET', status: 'DONE' }, { key: 'TICKET', status: 'DONE' }] });
    await copyRecords(payments, [oid(id)]);
    expect(await ask('SELECT field, problem FROM finance.migration_exception')).toEqual([{ field: 'record', problem: 'PostgreSQL refused the record (21000)' }]);
  });
});

describe('many records', () => {
  it('are copied in batches, all of them', async () => {
    const { insertedIds } = await mongo('paymentevents').insertMany(
      Array.from({ length: 450 }, (_unused, index) => ({ payment_doc_id: new Types.ObjectId(), type: 'NOTE', source: 'STAFF', data: { message: `n${index}` }, created_at: new Date() }))
    );
    await copyCollection(source('paymentevents'));
    expect(await ask('SELECT count(*)::int AS n FROM finance.payment_event')).toEqual([{ n: 450 }]);
    await mongo('paymentevents').updateMany({}, { $set: { type: 'READ' } });
    await copyRecords(source('paymentevents'), Object.values(insertedIds));
    expect(await ask('SELECT DISTINCT type FROM finance.payment_event')).toEqual([{ type: 'READ' }]);
  });

  it('stop when asked to, and are not called complete', async () => {
    await seedPayment();
    expect(await copyCollection(payments, () => false)).toBe(0);
    expect(await ask('SELECT needs_copy FROM finance.copy_state WHERE collection = $1', ['payments'])).toEqual([]);
  });
});

describe('when something is down', () => {
  it('nothing is written down as a bad record: it is tried again', async () => {
    const id = await seedPayment();
    await ask('REVOKE INSERT ON finance.payment FROM finance_app', [], 'owner');
    await expect(copyRecords(payments, [oid(id)])).rejects.toThrow('permission denied');
    await ask('GRANT INSERT ON finance.payment TO finance_app', [], 'owner');
    expect(await ask('SELECT * FROM finance.migration_exception')).toEqual([]);
    expect(await ask('SELECT * FROM restricted.source_document')).toEqual([]);
  });

  it('says so when MongoDB is not connected', async () => {
    const connection = jest.spyOn(mongoose, 'connection', 'get').mockReturnValue({ db: undefined } as never);
    await expect(copyRecords(payments, [new Types.ObjectId()])).rejects.toThrow('MongoDB is not connected');
    connection.mockRestore();
  });

  it('a lost connection is not used again', async () => {
    await expect(
      inFinanceTransaction(async (db) => {
        const [{ pid }] = (await db.query('SELECT pg_backend_pid() AS pid')).rows;
        await ask('SELECT pg_terminate_backend($1)', [pid]);
        await db.query('SELECT 1');
      })
    ).rejects.toThrow();
    expect((await financeDb().query('SELECT 1 AS one')).rows).toEqual([{ one: 1 }]);
  });

  it('a connection closed while idle does not end the process', async () => {
    await financeDb().query('SELECT 1');
    await ask(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename = 'finance_app'`);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect((await financeDb().query('SELECT 1 AS one')).rows).toEqual([{ one: 1 }]);
  });
});

it('reads a big number exactly or not at all', async () => {
  expect((await financeDb().query(`SELECT 9007199254740991::bigint AS n, 'x' AS t, 1.50::numeric AS r`)).rows).toEqual([{ n: 9007199254740991, t: 'x', r: '1.50' }]);
  await expect(financeDb().query('SELECT 9007199254740992::bigint')).rejects.toThrow('too large');
});

it('is only there when both addresses are', async () => {
  expect(financeDbConfigured()).toBe(true);
  const { POSTGRES_MIGRATE_URL } = process.env;
  delete process.env.POSTGRES_MIGRATE_URL;
  expect(financeDbConfigured()).toBe(false);
  process.env.POSTGRES_MIGRATE_URL = POSTGRES_MIGRATE_URL;
  await closeFinanceDb();
  await expect(closeFinanceDb()).resolves.toBeUndefined();
});
