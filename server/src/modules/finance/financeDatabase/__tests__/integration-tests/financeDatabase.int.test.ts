/** The PostgreSQL financial records as the console and MCP read them: complete, only for Finance, and never writable. */
import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { closeFinanceDb } from '@services/financeDb/financeDb.client';
import { copyCollection } from '@services/financeDb/financeDb.copy';
import { migrateFinanceDb } from '@services/financeDb/financeDb.migrate';
import { COPY_SOURCES } from '@services/financeDb/financeDb.sources';
import { seedPayment } from '@services/financeDb/__tests__/integration-tests/financeDb.seed';
import { useFinancePostgres } from '@test/finance-postgres';
import { makeContext } from '@test/harness';
import type { TableQueryInput } from '@utils/table-query';
import { financeDatabaseResolvers } from '../../financeDatabase.resolver';

const { ask } = useFinancePostgres();
const { financeDatabase, financeDatabaseRows } = financeDatabaseResolvers.Query;
const as = (...roles: string[]) => makeContext({ roles });
const rows = (query?: TableQueryInput, table = 'payment_log') => financeDatabaseRows(null, { table, query }, as('FINANCE_MANAGER'));
/** One column of an answer. */
const column = (page: Awaited<ReturnType<typeof rows>>, name: string) => page.rows.map((row) => row[page.columns.indexOf(name)]);
const pod = new Types.ObjectId();

beforeAll(async () => {
  await migrateFinanceDb();
}, 30_000);

/** Three payments, a day apart; setup-db empties MongoDB after each test, PostgreSQL keeps them. */
beforeAll(async () => {
  await seedPayment({ payment_id: 'DPAY-A', total: 100, created_at: new Date('2026-12-01T10:00:00Z') });
  await seedPayment({ payment_id: 'DPAY-B', total: 250.5, pod_id: pod, user_name: '100% Ravi', created_at: new Date('2026-12-02T10:00:00Z') });
  await seedPayment({ payment_id: 'DPAY-C', total: 900, status: 'FAILED', needs_refund: true, invoice_no: undefined, created_at: new Date('2026-12-03T10:00:00Z') });
  for (const source of COPY_SOURCES) await copyCollection(source);
}, 30_000);

describe('who may look', () => {
  it.each([[[]], [['USER']], [['HOST']], [['CITY_ADMIN']], [['ZONAL_ADMIN']], [['TECH_MANAGER']]])('is not %p', async (roles) => {
    expect(() => financeDatabase(null, {}, as(...roles))).toThrow();
    expect(() => financeDatabaseRows(null, { table: 'payment_log' }, as(...roles))).toThrow();
  });

  it.each(['SUPER_ADMIN', 'FINANCE_MANAGER'])('is %s', async (role) => {
    await expect(financeDatabase(null, {}, as(role))).resolves.toMatchObject({ available: true });
  });
});

describe('the overview', () => {
  it('lists what can be read, what each row is, and how far the copy is', async () => {
    const { tables, copies } = await financeDatabase(null, {}, as('SUPER_ADMIN'));
    expect(tables.find(({ name }) => name === 'payment_log')).toMatchObject({ is_view: true, records: null, about: expect.stringContaining('one row per payment') });
    expect(tables.find(({ name }) => name === 'payment')).toMatchObject({ is_view: false, records: 3, columns: expect.arrayContaining([{ name: 'id', type: 'text' }, { name: 'total_paise', type: 'bigint' }]) });
    expect(tables.map(({ name }) => name)).not.toEqual(expect.arrayContaining(['payment_billing']));
    expect(copies.find(({ collection }) => collection === 'payments')).toMatchObject({ records: 3, complete: true, open_problems: 0, last_full_check_at: expect.stringMatching(/Z$/), last_change_at: null });
  });
});

describe('rows', () => {
  it('are the newest first, with amounts in rupees, a page at a time', async () => {
    const first = await rows({ page_size: 2 });
    expect(first).toMatchObject({ table: 'payment_log', total: 3, page: 1, page_size: 2 });
    expect(column(first, 'payment_no')).toEqual(['DPAY-C', 'DPAY-B']);
    expect(column(first, 'amount')).toEqual(['900.00', '250.50']);
    expect(column(first, 'created_at')).toEqual(['2026-12-03T10:00:00.000Z', '2026-12-02T10:00:00.000Z']);
    expect(column(first, 'invoice_no')[0]).toBeNull();
    expect(column(await rows({ page_size: 2, page: 2 }), 'payment_no')).toEqual(['DPAY-A']);
    expect(column(await rows({ sort_by: 'amount', sort_dir: 'asc' }), 'payment_no')).toEqual(['DPAY-A', 'DPAY-B', 'DPAY-C']);
    expect((await financeDatabaseRows(null, { table: 'payment_step', query: null }, as('SUPER_ADMIN'))).total).toBe(6);
  });

  it.each<[string, TableQueryInput, string[]]>([
    ['equal', { filters: [{ field: 'status', op: 'eq', value: 'FAILED' }] }, ['DPAY-C']],
    ['not equal, empty ones too', { filters: [{ field: 'failed_case', op: 'ne', value: 'OPEN' }, { field: 'payment_no', op: 'ne', value: 'DPAY-A' }] }, ['DPAY-C', 'DPAY-B']],
    ['from', { filters: [{ field: 'amount', op: 'gte', value: '250.5' }] }, ['DPAY-C', 'DPAY-B']],
    ['up to', { filters: [{ field: 'created_at', op: 'lte', value: '2026-12-02T10:00:00Z' }] }, ['DPAY-B', 'DPAY-A']],
    ['between', { filters: [{ field: 'created_at', op: 'between', values: ['2026-12-02', '2026-12-03'] }] }, ['DPAY-B']],
    ['one of', { filters: [{ field: 'payment_no', op: 'in', values: ['DPAY-A', 'DPAY-C'] }] }, ['DPAY-C', 'DPAY-A']],
    ['containing', { filters: [{ field: 'pod_id', op: 'contains', value: String(pod).slice(4, 20) }] }, ['DPAY-B']],
    ['yes', { filters: [{ field: 'needs_refund', op: 'is_true' }] }, ['DPAY-C']],
    ['no', { filters: [{ field: 'needs_refund', op: 'is_false' }] }, ['DPAY-B', 'DPAY-A']],
    ['searched, a % being only a %', { search: '0% r' }, ['DPAY-B']],
    ['searched and not found', { search: '%' + '%' }, []],
  ])('can be narrowed: %s', async (_what, query, expected) => {
    const page = await rows(query);
    expect(column(page, 'payment_no')).toEqual(expected);
    expect(page.total).toBe(expected.length);
  });

  it('show a list or an object as text', async () => {
    expect(column(await rows({ filters: [{ field: 'key', op: 'eq', value: 'TICKET' }], page_size: 1 }, 'payment_step'), 'refs')).toEqual(['["T-1"]']);
  });

  it('of a table with no text are found by nothing', async () => {
    await ask('CREATE TABLE finance.numbers (n int)', [], 'owner');
    await ask('INSERT INTO finance.numbers VALUES (1)', [], 'owner');
    expect(await rows({}, 'numbers')).toMatchObject({ rows: [['1']], total: 1 });
    expect(await rows({ search: '1' }, 'numbers')).toMatchObject({ rows: [], total: 0 });
    await ask('DROP TABLE finance.numbers', [], 'owner');
  });
});

describe('what is refused, and why', () => {
  const refusal = (query: TableQueryInput, table?: string) => rows(query, table).then(() => 'nothing', (error) => [error.extensions.code, error.message]);

  it.each<[string, TableQueryInput, string | undefined, RegExp]>([
    ['a table that is not there', {}, 'users', /no table "users".*payment_log/],
    ['a table that is not for looking at', {}, 'payment_billing', /no table/],
    ['a statement for a name', {}, 'payment; DROP TABLE finance.payment', /no table/],
    ['a column that is not there', { filters: [{ field: 'city', op: 'eq', value: 'x' }] }, undefined, /no column "city". It has: payment_no/],
    ['an order that is not there', { sort_by: '1; SELECT 1' }, undefined, /no column/],
    ['a value of the wrong kind', { filters: [{ field: 'amount', op: 'eq', value: "1' OR '1'='1" }] }, undefined, /does not fit/],
    ['no values to choose from', { filters: [{ field: 'status', op: 'in' }] }, undefined, /Give the values/],
    ['half a range', { filters: [{ field: 'amount', op: 'between', values: ['1'] }] }, undefined, /lowest and the highest/],
    ['a comparison with nothing', { filters: [{ field: 'amount', op: 'gte' }] }, undefined, /does not fit/],
  ])('%s', async (_what, query, table, message) => {
    expect(await refusal(query, table)).toEqual(['BAD_USER_INPUT', expect.stringMatching(message)]);
  });
});

describe('when there is no database to read', () => {
  it('says so where this environment has none', async () => {
    const { POSTGRES_URL } = process.env;
    delete process.env.POSTGRES_URL;
    await expect(financeDatabase(null, {}, as('SUPER_ADMIN'))).resolves.toEqual({ available: false, tables: [], copies: [] });
    await expect(rows()).rejects.toThrow('no PostgreSQL database yet');
    process.env.POSTGRES_URL = POSTGRES_URL;
  });

  it('says to try again when it is down, and keeps the reason for us', async () => {
    const error = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    const { POSTGRES_URL } = process.env;
    await closeFinanceDb();
    process.env.POSTGRES_URL = 'postgres://finance_app:x@127.0.0.1:1/finance';
    await expect(rows()).rejects.toMatchObject({ extensions: { code: 'SERVICE_UNAVAILABLE' } });
    expect(error).toHaveBeenCalledWith('financeDatabase', 'read', { error: expect.anything() });
    await closeFinanceDb();
    process.env.POSTGRES_URL = POSTGRES_URL;
  });
});
