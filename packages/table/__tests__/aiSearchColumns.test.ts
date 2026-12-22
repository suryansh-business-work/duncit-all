import { describe, expect, it } from 'vitest';
import { fallbackT } from '../src/i18n';
import { tableFilterFromServer } from '../src/search/aiSearchContext';
import { aiSearchColumns, mergeAiFilters } from '../src/search/useTableSearch';
import type { DuncitColumn, TableFilterValue } from '../src/types';

type Row = { id: string };

describe('aiSearchColumns', () => {
  it('describes every filterable column, an enum with its options and everything else without', () => {
    const columns: DuncitColumn<Row>[] = [
      { field: 'name', headerName: 'Name', type: 'text' },
      { field: 'amount', headerName: 'Amount', type: 'number' },
      {
        field: 'status',
        headerName: 'Status',
        type: 'enum',
        options: [
          { value: 'PAID', label: 'Paid' },
          { value: 'PENDING', label: 'Pending' },
        ],
      },
    ];
    expect(aiSearchColumns(columns, fallbackT)).toEqual([
      { field: 'name', label: 'Name', type: 'text' },
      { field: 'amount', label: 'Amount', type: 'number' },
      {
        field: 'status',
        label: 'Status',
        type: 'enum',
        options: [
          { value: 'PAID', label: 'Paid' },
          { value: 'PENDING', label: 'Pending' },
        ],
      },
    ]);
  });

  it('leaves out the actions column and any column that opted out of filtering', () => {
    const columns: DuncitColumn<Row>[] = [
      { field: 'name', headerName: 'Name', type: 'text' },
      { field: 'children', headerName: 'Children', type: 'number', filterable: false },
      { field: 'menu', headerName: 'Menu', type: 'actions' },
    ];
    expect(aiSearchColumns(columns, fallbackT).map((column) => column.field)).toEqual(['name']);
  });

  it('names a column by its translated header key, as the reader sees it', () => {
    const columns: DuncitColumn<Row>[] = [{ field: 'q', headerKey: 'shell.table.search', type: 'text' }];
    expect(aiSearchColumns(columns, fallbackT)[0].label).toBe('Search…');
  });
});

describe('mergeAiFilters', () => {
  const status: TableFilterValue = { field: 'status', op: 'in', values: ['PAID'] };
  const name: TableFilterValue = { field: 'name', op: 'contains', value: 'asha' };

  it('lays the interpreted filters over the current ones, keeping every column they do not touch', () => {
    const next: TableFilterValue = { field: 'status', op: 'in', values: ['PENDING'] };
    expect(mergeAiFilters([status, name], [next])).toEqual([name, next]);
  });

  it('adds filters on columns that had none and changes nothing when there is nothing to add', () => {
    expect(mergeAiFilters([name], [status])).toEqual([name, status]);
    expect(mergeAiFilters([name], [])).toEqual([name]);
    expect(mergeAiFilters([], [])).toEqual([]);
  });
});

describe('tableFilterFromServer', () => {
  it('turns a server filter into the table’s own, leaving out the parts the server sent as null', () => {
    expect(tableFilterFromServer({ field: 'name', op: 'contains', value: 'asha', values: null })).toEqual({ field: 'name', op: 'contains', value: 'asha' });
    expect(tableFilterFromServer({ field: 'status', op: 'in', value: null, values: ['PAID'] })).toEqual({ field: 'status', op: 'in', values: ['PAID'] });
    expect(tableFilterFromServer({ field: 'verified', op: 'is_true' })).toEqual({ field: 'verified', op: 'is_true' });
  });

  it('keeps an empty text value, and drops an operator the table does not know', () => {
    expect(tableFilterFromServer({ field: 'name', op: 'eq', value: '' })).toEqual({ field: 'name', op: 'eq', value: '' });
    expect(tableFilterFromServer({ field: 'name', op: 'regex', value: '.*' })).toBeNull();
  });
});
