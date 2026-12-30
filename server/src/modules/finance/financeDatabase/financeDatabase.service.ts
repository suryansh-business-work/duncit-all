import { GraphQLError } from 'graphql';
import type { PoolClient } from 'pg';
import { logs } from '@observability/log';
import { financeDbConfigured, inFinanceTransaction } from '@services/financeDb/financeDb.client';
import { clampPage, type TableFilterInput, type TableQueryInput } from '@utils/table-query';

export interface DatabaseColumn {
  name: string;
  type: string;
}

interface DatabaseTable {
  name: string;
  about: string | null;
  is_view: boolean;
  columns: DatabaseColumn[];
}

/** The order rows come in when nobody asks for one: newest first, by the first of these the table has. */
const TIME_COLUMNS = ['created_at', 'received_at', 'at', 'refunded_at', 'last_seen_at', 'last_change_at', 'applied_at'];
/** PostgreSQL's class of errors for a value that is not what its column holds. */
const BAD_VALUE = '22';

const refuse = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
const unavailable = () =>
  new GraphQLError('The PostgreSQL database cannot be read right now. Try again in a minute.', { extensions: { code: 'SERVICE_UNAVAILABLE' } });

/** A name from PostgreSQL's own catalogue, made safe to put in a statement. */
const quoted = (name: string): string => `"${name.replaceAll('"', '""')}"`;
const likeText = (text: string): string => `%${text.trim().replaceAll(/[\\%_]/g, String.raw`\$&`)}%`;

/** Read, and nothing but read: PostgreSQL itself refuses a write in here. */
async function reading<T>(work: (db: PoolClient) => Promise<T>): Promise<T> {
  try {
    return await inFinanceTransaction(async (db) => {
      await db.query('SET TRANSACTION READ ONLY');
      return work(db);
    });
  } catch (error) {
    if (error instanceof GraphQLError) throw error;
    if ((error as { code?: string }).code?.startsWith(BAD_VALUE)) throw refuse('A filter value does not fit its column');
    logs.server.error('financeDatabase', 'read', { error });
    throw unavailable();
  }
}

/** What there is to read: schema `finance` alone. Contact details and originals are in `restricted`, which nothing here can name. */
async function tablesOf(db: PoolClient): Promise<DatabaseTable[]> {
  const { rows } = await db.query<DatabaseTable>(
    `SELECT c.relname AS name, obj_description(c.oid, 'pg_class') AS about, c.relkind = 'v' AS is_view,
            json_agg(json_build_object('name', a.attname, 'type', format_type(coalesce(nullif(t.typbasetype, 0), a.atttypid), NULL)) ORDER BY a.attnum) AS columns
     FROM pg_class c
     JOIN pg_namespace n ON n.oid = c.relnamespace
     JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
     JOIN pg_type t ON t.oid = a.atttypid
     WHERE n.nspname = 'finance' AND c.relkind IN ('r', 'v')
     GROUP BY c.oid
     ORDER BY c.relkind = 'v' DESC, c.relname`
  );
  return rows;
}

const COMPARISONS = { eq: '=', gte: '>=', lte: '<=' } as const;

/** One filter as SQL. `value` puts a value aside as a parameter and answers its placeholder. */
function condition(filter: TableFilterInput, column: DatabaseColumn, value: (raw: string) => string): string {
  const name = quoted(column.name);
  const typed = (raw: string) => `${value(raw)}::text::${column.type}`;
  const one = filter.value ?? '';
  const many = filter.values ?? [];
  switch (filter.op) {
    case 'is_true':
      return `${name} IS TRUE`;
    case 'is_false':
      return `${name} IS NOT TRUE`;
    case 'contains':
      return `${name}::text ILIKE ${value(likeText(one))}`;
    case 'ne':
      return `${name} IS DISTINCT FROM ${typed(one)}`;
    case 'in':
      if (many.length === 0) throw refuse(`Give the values "${column.name}" may have`);
      return `${name} IN (${many.map(typed).join(', ')})`;
    case 'between':
      if (many.length !== 2) throw refuse(`Give the lowest and the highest value of "${column.name}"`);
      return `${name} BETWEEN ${typed(many[0])} AND ${typed(many[1])}`;
    default:
      return `${name} ${COMPARISONS[filter.op]} ${typed(one)}`;
  }
}

function columnNamed(table: DatabaseTable, name: string): DatabaseColumn {
  const column = table.columns.find((candidate) => candidate.name === name);
  if (!column) throw refuse(`${table.name} has no column "${name}". It has: ${table.columns.map((each) => each.name).join(', ')}`);
  return column;
}

/** The WHERE of a request, with its values kept apart from the statement. */
function whereOf(table: DatabaseTable, query: TableQueryInput): { sql: string; values: string[] } {
  const values: string[] = [];
  const value = (raw: string) => `$${values.push(raw)}`;
  const all = (query.filters ?? []).map((filter) => condition(filter, columnNamed(table, filter.field), value));
  if (query.search?.trim()) {
    const sought = likeText(query.search);
    const texts = table.columns.filter(({ type }) => type === 'text');
    all.push(texts.length === 0 ? 'false' : `(${texts.map(({ name }) => `${quoted(name)} ILIKE ${value(sought)}`).join(' OR ')})`);
  }
  return { sql: all.length === 0 ? '' : `WHERE ${all.join(' AND ')}`, values };
}

/** The asked order, or the newest first, then by id so that pages never overlap. */
function orderOf(table: DatabaseTable, query: TableQueryInput): string {
  const has = (name: string) => table.columns.some((column) => column.name === name);
  const by = query.sort_by ? columnNamed(table, query.sort_by).name : TIME_COLUMNS.find(has);
  const direction = query.sort_dir === 'asc' ? 'ASC NULLS FIRST' : 'DESC NULLS LAST';
  return [...(by ? [`${quoted(by)} ${direction}`] : []), ...table.columns.filter(({ name }) => name !== by && name.endsWith('id')).map(({ name }) => quoted(name)), '1'].join(', ');
}

const asText = (value: unknown): string | null => {
  if (value === null) return null;
  if (value instanceof Date) return value.toISOString();
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
};

const copiesSql = `SELECT s.collection, s.records, NOT s.needs_copy AS complete, s.changed_in_last_copy AS corrected_in_last_check,
    s.last_full_copy_at AS last_full_check_at, s.last_change_at, count(e.record_id) AS open_problems
  FROM finance.copy_state s
  LEFT JOIN finance.migration_exception e ON e.collection = s.collection AND e.resolved_at IS NULL
  GROUP BY s.collection ORDER BY s.collection`;

export const financeDatabaseService = {
  async overview() {
    if (!financeDbConfigured()) return { available: false, tables: [], copies: [] };
    return reading(async (db) => {
      const tables = await tablesOf(db);
      const counted = new Map<string, number>();
      for (const { name, is_view } of tables) {
        if (is_view) continue;
        const { rows } = await db.query<{ records: number }>(`SELECT count(*) AS records FROM finance.${quoted(name)}`);
        counted.set(name, rows[0].records);
      }
      const { rows: copies } = await db.query<Record<string, unknown>>(copiesSql);
      return {
        available: true,
        tables: tables.map((table) => ({ ...table, records: counted.get(table.name) ?? null })),
        copies: copies.map((copy) => ({ ...copy, last_full_check_at: asText(copy.last_full_check_at), last_change_at: asText(copy.last_change_at) })),
      };
    });
  },

  async rows(name: string, input: TableQueryInput | null | undefined) {
    if (!financeDbConfigured()) throw refuse('This environment has no PostgreSQL database yet. Use the payments tools instead.');
    const query = input ?? {};
    const { page, pageSize } = clampPage(query);
    return reading(async (db) => {
      const tables = await tablesOf(db);
      const table = tables.find((candidate) => candidate.name === name);
      if (!table) throw refuse(`There is no table "${name}". There are: ${tables.map((each) => each.name).join(', ')}`);
      const where = whereOf(table, query);
      const from = `FROM finance.${quoted(table.name)} ${where.sql}`;
      const { rows: counted } = await db.query<{ total: number }>(`SELECT count(*) AS total ${from}`, where.values);
      const columns = table.columns.map((column) => column.name);
      const { rows } = await db.query<Record<string, unknown>>(
        `SELECT ${columns.map(quoted).join(', ')} ${from} ORDER BY ${orderOf(table, query)} LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
        where.values
      );
      return {
        table: table.name,
        columns,
        rows: rows.map((row) => columns.map((column) => asText(row[column]))),
        total: counted[0].total,
        page,
        page_size: pageSize,
      };
    });
  },
};
