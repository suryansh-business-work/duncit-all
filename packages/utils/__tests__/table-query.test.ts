import { describe, expect, it } from 'vitest';
import {
  TABLE_NUMBER_OPS,
  TABLE_OPERATOR_KEYS,
  TABLE_TEXT_OPS,
  emptyTableDraft,
  queryTableRows,
  readTableField,
  tableDraftToFilter,
  tableFilterLabel,
  tableFilterToDraft,
  tableFirstSortDir,
  type TableColumnType,
  type TableFilterDraft,
  type TableFilterValue,
  type TableRowsQuery,
} from '../src';

/** A table's filters and in-memory query: what the portals' grid and the CRM app's lists both send and show. */

const draft = (type: TableColumnType, patch: Partial<TableFilterDraft> = {}): TableFilterDraft => ({
  ...emptyTableDraft(type),
  ...patch,
});

describe('operators', () => {
  it('has copy for every comparison a text or number column offers', () => {
    for (const op of [...TABLE_TEXT_OPS, ...TABLE_NUMBER_OPS]) {
      expect(TABLE_OPERATOR_KEYS[op]).toContain('shell.table.opLabel');
    }
  });

  it('sorts dates and numbers newest and largest first, words A to Z', () => {
    expect(tableFirstSortDir('date')).toBe('desc');
    expect(tableFirstSortDir('number')).toBe('desc');
    expect(tableFirstSortDir('text')).toBe('asc');
  });
});

describe('tableDraftToFilter', () => {
  it('applies text as typed, trimmed, and nothing when blank', () => {
    expect(tableDraftToFilter('name', 'text', draft('text', { value: ' cafe ' }))).toEqual({
      field: 'name',
      op: 'contains',
      value: 'cafe',
    });
    expect(tableDraftToFilter('name', 'text', draft('text', { op: 'eq', value: 'Cafe' }))).toEqual({
      field: 'name',
      op: 'eq',
      value: 'Cafe',
    });
    expect(tableDraftToFilter('name', 'text', draft('text', { value: '  ' }))).toBeNull();
  });

  it('applies a number comparison, a closed range, and an open one', () => {
    const number = (patch: Partial<TableFilterDraft>) => tableDraftToFilter('score', 'number', draft('number', patch));
    expect(number({ op: 'gte', value: '49' })).toEqual({ field: 'score', op: 'gte', value: '49' });
    expect(number({ op: 'between', value: '10', valueTo: '20' })).toEqual({ field: 'score', op: 'between', values: ['10', '20'] });
    expect(number({ op: 'between', value: '10' })).toEqual({ field: 'score', op: 'gte', value: '10' });
    expect(number({ op: 'between', valueTo: '20' })).toEqual({ field: 'score', op: 'lte', value: '20' });
    expect(number({ op: 'between' })).toBeNull();
    expect(number({})).toBeNull();
  });

  it('applies whole days, and treats an unreadable day as not picked', () => {
    const from = new Date(2026, 8, 1, 15, 30);
    const to = new Date(2026, 8, 8, 9, 0);
    const start = new Date(2026, 8, 1, 0, 0, 0, 0).toISOString();
    const end = new Date(2026, 8, 8, 23, 59, 59, 999).toISOString();
    expect(tableDraftToFilter('created_at', 'date', draft('date', { from, to }))).toEqual({
      field: 'created_at',
      op: 'between',
      values: [start, end],
    });
    expect(tableDraftToFilter('created_at', 'date', draft('date', { from: new Date('x'), to }))).toEqual({
      field: 'created_at',
      op: 'lte',
      value: end,
    });
    expect(tableDraftToFilter('created_at', 'date', draft('date'))).toBeNull();
  });

  it('applies a yes / no and the picked options', () => {
    const flag = (bool: TableFilterDraft['bool']) => tableDraftToFilter('is_active', 'boolean', draft('boolean', { bool }));
    expect(flag('true')).toEqual({ field: 'is_active', op: 'is_true' });
    expect(flag('false')).toEqual({ field: 'is_active', op: 'is_false' });
    expect(flag('')).toBeNull();
    const picked = (selected: string[]) => tableDraftToFilter('status', 'enum', draft('enum', { selected }));
    expect(picked(['NEW', 'ADDED'])).toEqual({ field: 'status', op: 'in', values: ['NEW', 'ADDED'] });
    expect(picked([])).toBeNull();
  });
});

describe('tableFilterToDraft', () => {
  it('opens empty when nothing is applied', () => {
    expect(tableFilterToDraft('number', undefined)).toEqual(emptyTableDraft('number'));
    expect(tableFilterToDraft('enum', { field: 'status', op: 'in' }).selected).toEqual([]);
  });

  const DAY_START = new Date(2026, 1, 1).toISOString();
  const DAY_END = new Date(2026, 1, 2, 23, 59, 59, 999).toISOString();
  it.each<[TableColumnType, TableFilterValue]>([
    ['text', { field: 'f', op: 'ne', value: 'x' }],
    ['number', { field: 'f', op: 'between', values: ['1', '2'] }],
    ['boolean', { field: 'f', op: 'is_true' }],
    ['boolean', { field: 'f', op: 'is_false' }],
    ['enum', { field: 'f', op: 'in', values: ['A'] }],
    ['date', { field: 'f', op: 'between', values: [DAY_START, DAY_END] }],
    ['date', { field: 'f', op: 'gte', value: DAY_START }],
    ['date', { field: 'f', op: 'lte', value: DAY_END }],
  ])('reopens a %s filter on what it applies', (type, filter) => {
    expect(tableDraftToFilter('f', type, tableFilterToDraft(type, filter))).toEqual(filter);
  });

  it('leaves an unreadable or missing date and value empty', () => {
    expect(tableFilterToDraft('date', { field: 'f', op: 'gte', value: 'soon' }).from).toBeNull();
    expect(tableFilterToDraft('text', { field: 'f', op: 'eq' })).toMatchObject({ value: '', valueTo: '' });
  });
});

describe('tableFilterLabel', () => {
  const label = (filter: TableFilterValue) =>
    tableFilterLabel({ header: 'Score', filter, display: (value) => `<${value}>`, t: (key) => key });

  it('words each kind of filter', () => {
    expect(label({ field: 'f', op: 'is_true' })).toBe('Score: shell.table.yes');
    expect(label({ field: 'f', op: 'is_false' })).toBe('Score: shell.table.no');
    expect(label({ field: 'f', op: 'in', values: ['a', 'b'] })).toBe('Score: <a>, <b>');
    expect(label({ field: 'f', op: 'between', values: ['1', '2'] })).toBe('Score: <1> – <2>');
    expect(label({ field: 'f', op: 'gte', value: '49' })).toBe('Score ≥ <49>');
    expect(label({ field: 'f', op: 'contains', value: 'x' })).toBe('Score shell.table.opContains <x>');
    expect(label({ field: 'f', op: 'eq' })).toBe('Score = <>');
  });
});

interface Row {
  id: string;
  name: string;
  score: number | null;
  active: boolean;
  at: string | null;
  meta: { kind: string } | null;
}
const ROWS: Row[] = [
  { id: '1', name: 'Blue Cafe', score: 40, active: true, at: '2026-03-10T00:00:00.000Z', meta: { kind: 'Cafe' } },
  { id: '2', name: 'araku', score: null, active: false, at: null, meta: null },
  { id: '3', name: 'Zoe Cafe', score: 60, active: true, at: 'not-a-date', meta: { kind: 'Bistro' } },
  { id: '4', name: 'Third Wave', score: 25, active: false, at: '2026-01-05T00:00:00.000Z', meta: { kind: 'Cafe' } },
];
const TYPES: Record<string, TableColumnType> = { score: 'number', active: 'boolean', at: 'date' };
const run = (query: Partial<TableRowsQuery> = {}) =>
  queryTableRows(
    ROWS,
    { search: '', sortBy: null, sortDir: 'asc', filters: [], ...query },
    (row) => row.name,
    (field) => TYPES[field] ?? 'text',
  ).map((row) => row.id);
const filtered = (...filters: TableFilterValue[]) => run({ filters });

describe('queryTableRows', () => {
  it('keeps the given order unsorted, searches ignoring case, and never reorders the caller list', () => {
    expect(run()).toEqual(['1', '2', '3', '4']);
    expect(run({ search: ' CAFE ' })).toEqual(['1', '3']);
    expect(run({ sortBy: 'name', sortDir: 'desc' })).toEqual(['3', '4', '1', '2']);
    expect(ROWS[0]?.id).toBe('1');
  });

  it('sorts numbers, flags and dates by value with an empty or unreadable cell first', () => {
    expect(run({ sortBy: 'score' })).toEqual(['2', '4', '1', '3']);
    expect(run({ sortBy: 'score', sortDir: 'desc' })).toEqual(['3', '1', '4', '2']);
    expect(run({ sortBy: 'active' })).toEqual(['2', '4', '1', '3']);
    expect(run({ sortBy: 'at' })).toEqual(['2', '3', '4', '1']);
    expect(run({ sortBy: 'meta.kind' })).toEqual(['2', '3', '1', '4']);
    expect(run({ sortBy: 'meta.kind', sortDir: 'desc' })).toEqual(['1', '4', '3', '2']);
  });

  it('answers every operator the server does', () => {
    expect(filtered({ field: 'name', op: 'eq', value: 'zoe cafe' })).toEqual(['3']);
    expect(filtered({ field: 'name', op: 'ne', value: 'zoe cafe' })).toEqual(['1', '2', '4']);
    expect(filtered({ field: 'name', op: 'contains', value: 'CAFE' })).toEqual(['1', '3']);
    expect(filtered({ field: 'meta.kind', op: 'contains' })).toEqual(['1', '3', '4']);
    expect(filtered({ field: 'score', op: 'gte', value: '40' })).toEqual(['1', '3']);
    expect(filtered({ field: 'score', op: 'lte', value: '40' })).toEqual(['1', '4']);
    expect(filtered({ field: 'score', op: 'between', values: ['20', '40'] })).toEqual(['1', '4']);
    expect(filtered({ field: 'score', op: 'between', values: ['20'] })).toEqual([]);
    expect(filtered({ field: 'score', op: 'between' })).toEqual([]);
    expect(filtered({ field: 'score', op: 'eq', value: 'forty' })).toEqual(['2']);
    expect(filtered({ field: 'active', op: 'is_true' })).toEqual(['1', '3']);
    expect(filtered({ field: 'active', op: 'is_false' })).toEqual(['2', '4']);
    expect(filtered({ field: 'meta.kind', op: 'in', values: ['Bistro', 'Pub'] })).toEqual(['3']);
    expect(filtered({ field: 'at', op: 'gte', value: '2026-02-01T00:00:00.000Z' })).toEqual(['1']);
    expect(run({ search: 'cafe', filters: [{ field: 'score', op: 'lte', value: '50' }] })).toEqual(['1']);
  });

  it('compares objects, numbers and anything else in a text column by its text', () => {
    const odd = [{ v: true }, { v: 12 }, { v: () => 'x' }, { v: 7n }, { v: { a: 1 } }];
    const texts = queryTableRows(
      odd,
      { search: '', sortBy: null, sortDir: 'asc', filters: [{ field: 'v', op: 'ne', value: '' }] },
      () => '',
      () => 'text',
    );
    // A function reads as blank text, the others as what they print.
    expect(texts).toHaveLength(5);
    const numeric = queryTableRows(
      odd,
      { search: '', sortBy: null, sortDir: 'asc', filters: [{ field: 'v', op: 'in', values: ['12', '7', 'true', '{"a":1}'] }] },
      () => '',
      () => 'text',
    );
    expect(numeric).toHaveLength(4);
  });
});

describe('queryTableRows with its own reading of a field', () => {
  it('filters and sorts on what readValue answers instead of the row field', () => {
    const rows = [{ paise: 100000 }, { paise: 4000 }, { paise: null }];
    const rupees = (row: { paise: number | null }) => (row.paise === null ? null : row.paise / 100);
    const read = (query: Partial<TableRowsQuery>) =>
      queryTableRows(
        rows,
        { search: '', sortBy: null, sortDir: 'asc', filters: [], ...query },
        () => '',
        () => 'number',
        rupees,
      ).map((row) => row.paise);
    expect(read({ sortBy: 'total' })).toEqual([null, 4000, 100000]);
    expect(read({ filters: [{ field: 'total', op: 'gte', value: '500' }] })).toEqual([100000]);
    expect(read({ filters: [{ field: 'total', op: 'eq', value: '40' }] })).toEqual([4000]);
  });
});

describe('readTableField', () => {
  it('follows a dotted path and stops at a missing step', () => {
    expect(readTableField({ a: { b: 1 } }, 'a.b')).toBe(1);
    expect(readTableField({ a: null }, 'a.b')).toBeUndefined();
    expect(readTableField(null, 'a')).toBeUndefined();
  });
});
