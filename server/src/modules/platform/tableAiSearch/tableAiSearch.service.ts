import { GraphQLError } from 'graphql';
import { fromZonedTime } from 'date-fns-tz';
import type { AuthUser } from '@context';
import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { openaiChat } from '@services/openai/openai.client';
import { openAiGraphQLError, openAiInvalidJsonError } from '@services/openai/openai.errors';
import { appFormat, getAppTimeZone } from '@utils/app-time';

/**
 * AI search for a portal table: what a person typed becomes the table's own
 * column filters plus a leftover keyword.
 *
 * The model never sees a row. It is handed only the column list the grid sent
 * and what was typed, and what it answers is cut back to that same column list
 * before it leaves here, so a model talked into naming a column, an operator or
 * a value the table does not offer changes nothing. The filters then run
 * through the table's own `<name>Table` query, whose access rules decide what
 * rows the person sees — this module reads no data and grants none.
 */

export const TABLE_AI_SEARCH_TASK = 'table.ai_search';
export const MAX_TEXT_CHARS = 300;
export const MIN_TEXT_CHARS = 2;
export const MAX_COLUMNS = 60;
export const MAX_OPTIONS = 50;
const MAX_LABEL_CHARS = 80;
const MAX_VALUE_CHARS = 200;
const MAX_FILTERS = 8;
const MAX_SUMMARY_CHARS = 200;

const FIELD = /^[A-Za-z0-9_.]{1,120}$/;
const TABLE = /^[A-Za-z0-9_.:-]{1,120}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const NUMBER = /^-?\d+(\.\d+)?$/;

type ColumnType = 'text' | 'number' | 'date' | 'boolean' | 'enum';
const COLUMN_TYPES: readonly string[] = ['text', 'number', 'date', 'boolean', 'enum'];

export interface TableAiSearchColumnInput {
  field: string;
  label: string;
  type: string;
  options?: { value: string; label: string }[] | null;
}

export interface TableAiSearchArgs {
  input: { table: string; text: string; columns: TableAiSearchColumnInput[] };
}

export interface TableAiSearchFilter {
  field: string;
  op: string;
  value?: string;
  values?: string[];
}

export interface TableAiSearchResult {
  search: string;
  filters: TableAiSearchFilter[];
  summary: string;
}

interface CleanColumn {
  field: string;
  label: string;
  type: ColumnType;
  options: { value: string; label: string }[];
}

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
const oneLine = (value: unknown, max: number): string =>
  (typeof value === 'string' ? value : '').replace(/\s+/g, ' ').trim().slice(0, max);

/** What the person typed, within bounds. Kept as written: the model reads it as data. */
export function cleanText(raw: string | null | undefined): string {
  const text = oneLine(raw, MAX_TEXT_CHARS + 1);
  if (text.length < MIN_TEXT_CHARS) throw badInput(`Type at least ${MIN_TEXT_CHARS} characters to search`);
  if (text.length > MAX_TEXT_CHARS) throw badInput(`Keep the search under ${MAX_TEXT_CHARS} characters`);
  return text;
}

/** The columns the grid sent, minus any that cannot be filtered or are malformed. */
export function cleanColumns(raw: readonly TableAiSearchColumnInput[]): CleanColumn[] {
  const seen = new Set<string>();
  const columns: CleanColumn[] = [];
  for (const column of raw.slice(0, MAX_COLUMNS)) {
    const field = oneLine(column.field, 121);
    if (!FIELD.test(field) || seen.has(field) || !COLUMN_TYPES.includes(column.type)) continue;
    seen.add(field);
    const options = (column.options ?? [])
      .slice(0, MAX_OPTIONS)
      .map((option) => ({ value: oneLine(option.value, MAX_VALUE_CHARS), label: oneLine(option.label, MAX_LABEL_CHARS) }))
      .filter((option) => option.value !== '');
    columns.push({ field, label: oneLine(column.label, MAX_LABEL_CHARS) || field, type: column.type as ColumnType, options });
  }
  if (columns.length === 0) throw badInput('This table has no column that can be searched with AI');
  return columns;
}

/** One line per column, the way the prompt reads them. */
export function columnLines(columns: readonly CleanColumn[]): string {
  return columns
    .map((column) => {
      const allowed = column.type === 'enum' ? column.options.map((o) => `${o.value}=${o.label}`).join('; ') : '';
      return `${column.field} | ${column.label} | ${column.type} | ${allowed}`;
    })
    .join('\n');
}

function jsonObject(content: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(content || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch {
    // falls through to the shared "not valid JSON" error
  }
  throw openAiInvalidJsonError();
}

/** A whole day in the admin's zone: its first or last instant, as the ISO text the table query takes. */
function dayBound(day: string, edge: 'start' | 'end'): string | null {
  if (!DAY.test(day)) return null;
  const instant = fromZonedTime(`${day}T${edge === 'start' ? '00:00:00.000' : '23:59:59.999'}`, getAppTimeZone());
  return Number.isNaN(instant.getTime()) ? null : instant.toISOString();
}

const asText = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? oneLine(String(value), MAX_VALUE_CHARS) : '');
const asList = (value: unknown): string[] => (Array.isArray(value) ? value.map(asText).filter((item) => item !== '') : []);

function textFilter(field: string, op: string, value: string): TableAiSearchFilter | null {
  return ['contains', 'eq', 'ne'].includes(op) && value ? { field, op, value } : null;
}

function numberFilter(field: string, op: string, value: string, values: string[]): TableAiSearchFilter | null {
  if (op === 'between') return values.length === 2 && values.every((v) => NUMBER.test(v)) ? { field, op, values } : null;
  return ['eq', 'ne', 'gte', 'lte'].includes(op) && NUMBER.test(value) ? { field, op, value } : null;
}

function dateFilter(field: string, op: string, value: string, values: string[]): TableAiSearchFilter | null {
  if (op === 'between') {
    const from = dayBound(values[0] ?? '', 'start');
    const to = dayBound(values[1] ?? '', 'end');
    return from && to ? { field, op, values: [from, to] } : null;
  }
  if (op !== 'gte' && op !== 'lte') return null;
  const bound = dayBound(value, op === 'gte' ? 'start' : 'end');
  return bound ? { field, op, value: bound } : null;
}

function enumFilter(column: CleanColumn, op: string, values: string[]): TableAiSearchFilter | null {
  const allowed = new Set(column.options.map((option) => option.value));
  const kept = [...new Set(values.filter((v) => allowed.has(v)))];
  return op === 'in' && kept.length > 0 ? { field: column.field, op, values: kept } : null;
}

function filterFor(column: CleanColumn, entry: Record<string, unknown>): TableAiSearchFilter | null {
  const op = asText(entry.op);
  const value = asText(entry.value);
  const values = asList(entry.values);
  switch (column.type) {
    case 'text':
      return textFilter(column.field, op, value);
    case 'number':
      return numberFilter(column.field, op, value, values);
    case 'date':
      return dateFilter(column.field, op, value, values);
    case 'boolean':
      return op === 'is_true' || op === 'is_false' ? { field: column.field, op } : null;
    default:
      return enumFilter(column, op, values);
  }
}

/**
 * The model's answer, kept only as far as the table can take it: a listed
 * column, an operator its type offers, a value of the right shape (an enum value
 * from its options, dates as whole days in the app's zone), one filter per
 * column and at most a handful in all. Anything else is dropped.
 */
export function parseAnswer(content: string, columns: readonly CleanColumn[]): TableAiSearchResult {
  const answer = jsonObject(content);
  const byField = new Map(columns.map((column) => [column.field, column]));
  const filters = new Map<string, TableAiSearchFilter>();
  for (const item of Array.isArray(answer.filters) ? answer.filters : []) {
    if (filters.size >= MAX_FILTERS) break;
    const entry = (item ?? {}) as Record<string, unknown>;
    const column = byField.get(asText(entry.field));
    const filter = column ? filterFor(column, entry) : null;
    if (filter && !filters.has(filter.field)) filters.set(filter.field, filter);
  }
  return {
    search: asText(answer.search),
    filters: [...filters.values()],
    summary: oneLine(answer.summary, MAX_SUMMARY_CHARS),
  };
}

export const tableAiSearchService = {
  async interpret(user: AuthUser, args: TableAiSearchArgs): Promise<TableAiSearchResult> {
    const { input } = args;
    const table = oneLine(input.table, 121);
    if (!TABLE.test(table)) throw badInput('Unknown table');
    const text = cleanText(input.text);
    const columns = cleanColumns(input.columns);
    const system = await resolvePrompt('table.ai_search', {
      columns: columnLines(columns),
      today: appFormat(new Date(), 'yyyy-MM-dd'),
    });
    const res = await openaiChat({
      task: TABLE_AI_SEARCH_TASK,
      detail: table,
      model: system.model,
      temperature: 0,
      json: true,
      user_id: user.id,
      messages: [
        { role: 'system', content: system.content },
        { role: 'user', content: JSON.stringify({ text }) },
      ],
    });
    if (!res.ok) throw openAiGraphQLError(res);
    return parseAnswer(res.content, columns);
  },
};
