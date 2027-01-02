/**
 * The rules of a table's column filters and of a query run over rows already in
 * hand. Shared by the portals' DuncitTable (@duncit/table) and the Duncit CRM
 * app's lists, so both send the server the same filters, word an applied filter
 * the same way and order rows alike.
 */

export type TableFilterOp = 'eq' | 'ne' | 'in' | 'contains' | 'gte' | 'lte' | 'between' | 'is_true' | 'is_false';

/** What a column holds: its filter control, its operators and how it compares all follow from this. */
export type TableColumnType = 'text' | 'number' | 'date' | 'boolean' | 'enum' | 'actions';

/** One applied filter, as the server's `TableFilterInput` takes it (ISO dates, numbers as text). */
export interface TableFilterValue {
  field: string;
  op: TableFilterOp;
  value?: string;
  /** `in`, and `between` as [min, max]. */
  values?: string[];
}

/** The comparisons a text / number column offers. */
export const TABLE_TEXT_OPS: readonly TableFilterOp[] = ['contains', 'eq', 'ne'];
export const TABLE_NUMBER_OPS: readonly TableFilterOp[] = ['eq', 'ne', 'gte', 'lte', 'between'];

/** Each operator's copy, written out whole: a composed key is invisible to the translation gate. */
export const TABLE_OPERATOR_KEYS: Readonly<Partial<Record<TableFilterOp, string>>> = {
  contains: 'shell.table.opLabelContains',
  eq: 'shell.table.opLabelEquals',
  ne: 'shell.table.opLabelNotEquals',
  gte: 'shell.table.opLabelAtLeast',
  lte: 'shell.table.opLabelAtMost',
  between: 'shell.table.opLabelBetween',
};

/**
 * The direction a column sorts in first. A reader sorting a date or an amount
 * almost always wants the newest / largest first; a name or a status, A to Z.
 */
export const tableFirstSortDir = (type: TableColumnType): 'asc' | 'desc' =>
  type === 'number' || type === 'date' ? 'desc' : 'asc';

/**
 * One column's filter while it is being edited. Only the slots its type reads
 * are ever filled: `op` + `value` (+ `valueTo`) for text and number, `from` /
 * `to` for a date, `bool` for a boolean, `selected` for an enum.
 */
export interface TableFilterDraft {
  op: TableFilterOp;
  value: string;
  valueTo: string;
  from: Date | null;
  to: Date | null;
  bool: '' | 'true' | 'false';
  selected: string[];
}

/** The draft a column opens with when nothing is applied to it. */
export const emptyTableDraft = (type: TableColumnType): TableFilterDraft => ({
  op: type === 'number' ? 'eq' : 'contains',
  value: '',
  valueTo: '',
  from: null,
  to: null,
  bool: '',
  selected: [],
});

const isRealDate = (date: Date | null): date is Date => date !== null && !Number.isNaN(date.getTime());

function rangeFilter(field: string, min: string, max: string): TableFilterValue | null {
  if (min && max) return { field, op: 'between', values: [min, max] };
  if (min) return { field, op: 'gte', value: min };
  if (max) return { field, op: 'lte', value: max };
  return null;
}

/** The first or last instant of a picked day, '' when unset or half-typed. */
function dayBound(date: Date | null, edge: 'start' | 'end'): string {
  if (!isRealDate(date)) return '';
  const bound = new Date(date);
  if (edge === 'start') bound.setHours(0, 0, 0, 0);
  else bound.setHours(23, 59, 59, 999);
  return bound.toISOString();
}

function numberFilter(field: string, draft: TableFilterDraft): TableFilterValue | null {
  const value = draft.value.trim();
  if (draft.op === 'between') return rangeFilter(field, value, draft.valueTo.trim());
  return value ? { field, op: draft.op, value } : null;
}

function booleanFilter(field: string, draft: TableFilterDraft): TableFilterValue | null {
  if (draft.bool === '') return null;
  return { field, op: draft.bool === 'true' ? 'is_true' : 'is_false' };
}

/**
 * The filter a column's draft applies, or `null` when it is left empty.
 *
 * A date range is whole days: `from` starts at local midnight and `to` ends at
 * the last millisecond of its day, so "to 8 Sep" includes rows written on 8 Sep.
 */
export function tableDraftToFilter(field: string, type: TableColumnType, draft: TableFilterDraft): TableFilterValue | null {
  if (type === 'number') return numberFilter(field, draft);
  if (type === 'date') return rangeFilter(field, dayBound(draft.from, 'start'), dayBound(draft.to, 'end'));
  if (type === 'boolean') return booleanFilter(field, draft);
  if (type === 'enum') return draft.selected.length > 0 ? { field, op: 'in', values: [...draft.selected] } : null;
  const value = draft.value.trim();
  return value ? { field, op: draft.op, value } : null;
}

function parseIsoDate(value: string | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return isRealDate(date) ? date : null;
}

/** Reopens a column's filter control on the filter it already has. */
export function tableFilterToDraft(type: TableColumnType, filter: TableFilterValue | undefined): TableFilterDraft {
  const draft = emptyTableDraft(type);
  if (!filter) return draft;
  const [low, high] = filter.values ?? [];
  if (type === 'date') {
    draft.from = parseIsoDate(filter.op === 'lte' ? undefined : (filter.value ?? low));
    draft.to = parseIsoDate(filter.op === 'lte' ? filter.value : high);
    return draft;
  }
  if (type === 'boolean') {
    draft.bool = filter.op === 'is_true' ? 'true' : 'false';
    return draft;
  }
  if (type === 'enum') {
    draft.selected = filter.values ?? [];
    return draft;
  }
  draft.op = filter.op;
  draft.value = filter.value ?? low ?? '';
  draft.valueTo = high ?? '';
  return draft;
}

/** Only `contains` is a word; the rest are symbols that read the same in every language. */
const OP_SYMBOLS: Readonly<Record<string, string>> = { eq: '=', ne: '≠', gte: '≥', lte: '≤' };

interface FilterLabelInput {
  /** The column's name. */
  header: string;
  filter: TableFilterValue;
  /** A raw value as the reader knows it: a formatted date, an option's label. */
  display: (value: string) => string;
  t: (key: string) => string;
}

/** An applied filter in words, for its chip ("Score ≥ 49"). */
export function tableFilterLabel({ header, filter, display, t }: FilterLabelInput): string {
  const shown = (filter.values ?? []).map(display);
  if (filter.op === 'is_true') return `${header}: ${t('shell.table.yes')}`;
  if (filter.op === 'is_false') return `${header}: ${t('shell.table.no')}`;
  if (filter.op === 'in') return `${header}: ${shown.join(', ')}`;
  if (filter.op === 'between') return `${header}: ${shown.join(' – ')}`;
  const op = OP_SYMBOLS[filter.op] ?? t('shell.table.opContains');
  return `${header} ${op} ${display(filter.value ?? '')}`.trim();
}

/** Reads `field` off a row, following a dotted path into nested objects. */
export function readTableField(row: unknown, field: string): unknown {
  let value: unknown = row;
  for (const key of field.split('.')) {
    if (typeof value !== 'object' || value === null) return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}

/** A cell reduced to what its type compares: a number (amounts, epoch ms), text, a flag, or null. */
type Comparable = number | string | boolean | null;

const numberOrNull = (value: number): Comparable => (Number.isNaN(value) ? null : value);

function textComparable(raw: unknown): Comparable {
  if (typeof raw === 'string') return raw;
  if (typeof raw === 'number' || typeof raw === 'boolean' || typeof raw === 'bigint') return String(raw);
  return typeof raw === 'object' ? JSON.stringify(raw) : '';
}

function toComparable(raw: unknown, type: TableColumnType): Comparable {
  if (raw === null || raw === undefined || raw === '') return null;
  if (type === 'number') return numberOrNull(Number(raw));
  if (type === 'date') return numberOrNull(new Date(raw as string | number | Date).getTime());
  if (type === 'boolean') return Boolean(raw);
  return textComparable(raw);
}

/** Empty first, then numerically, or as text ignoring case, like the server's sort. */
function compare(a: Comparable, b: Comparable): number {
  if (a === b) return 0;
  if (a === null) return -1;
  if (b === null) return 1;
  if (typeof a === 'string' || typeof b === 'string') {
    return String(a).localeCompare(String(b), undefined, { sensitivity: 'base', numeric: true });
  }
  return Number(a) - Number(b);
}

const inRange = (cell: Comparable, low: Comparable, high: Comparable): boolean =>
  cell !== null && compare(cell, low) >= 0 && compare(cell, high) <= 0;

function matchesComparison(cell: Comparable, filter: TableFilterValue, type: TableColumnType): boolean {
  const target = toComparable(filter.value, type);
  if (filter.op === 'eq') return compare(cell, target) === 0;
  if (filter.op === 'ne') return compare(cell, target) !== 0;
  if (cell === null) return false;
  if (filter.op === 'gte') return compare(cell, target) >= 0;
  return compare(cell, target) <= 0;
}

/** One filter against one row, with the operators the server's table engine answers. */
function matchesFilter(raw: unknown, filter: TableFilterValue, type: TableColumnType): boolean {
  const cell = toComparable(raw, type);
  const values = (filter.values ?? []).map((value) => toComparable(value, type));
  if (filter.op === 'is_true') return cell === true;
  if (filter.op === 'is_false') return cell === false;
  if (filter.op === 'in') return values.some((value) => compare(cell, value) === 0);
  if (filter.op === 'between') return inRange(cell, values[0] ?? null, values[1] ?? null);
  if (filter.op === 'contains') {
    return cell !== null && String(cell).toLowerCase().includes((filter.value ?? '').toLowerCase());
  }
  return matchesComparison(cell, filter, type);
}

export interface TableRowsQuery {
  search: string;
  sortBy: string | null;
  sortDir: 'asc' | 'desc';
  filters: readonly TableFilterValue[];
}

/**
 * Rows already in hand, searched, filtered and ordered as the server would.
 * With no sort column the given order is kept. `searchOf` is the text one row
 * is matched against; `typeOf` says how a field compares. `readValue` is what a
 * row holds for a field — `row[field]` unless the caller's column shows
 * something the row does not hold there (a computed word, paise shown as money).
 */
export function queryTableRows<T>(
  rows: readonly T[],
  query: TableRowsQuery,
  searchOf: (row: T) => string,
  typeOf: (field: string) => TableColumnType,
  readValue: (row: T, field: string) => unknown = readTableField,
): T[] {
  const term = query.search.trim().toLowerCase();
  const filters = query.filters.map((filter) => ({ filter, type: typeOf(filter.field) }));
  const matched = rows.filter(
    (row) =>
      (!term || searchOf(row).toLowerCase().includes(term)) &&
      filters.every(({ filter, type }) => matchesFilter(readValue(row, filter.field), filter, type)),
  );
  const field = query.sortBy;
  if (!field) return matched;
  const type = typeOf(field);
  const dir = query.sortDir === 'desc' ? -1 : 1;
  const valueOf = (row: T) => toComparable(readValue(row, field), type);
  matched.sort((a, b) => dir * compare(valueOf(a), valueOf(b)));
  return matched;
}
