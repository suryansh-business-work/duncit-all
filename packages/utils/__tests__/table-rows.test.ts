import { describe, expect, it, vi } from 'vitest';
import { csvField, csvText, fetchEveryRow, rowsToJson, tableApiUrl } from '../src';

describe('fetchEveryRow', () => {
  it('walks every page at the server ceiling and stops at the total', async () => {
    const fetchPage = vi.fn(async (page: number) => ({
      rows: Array.from({ length: page === 3 ? 5 : 100 }, (_, i) => `${page}-${i}`),
    }));
    expect(await fetchEveryRow(fetchPage, 205)).toHaveLength(205);
    expect(fetchPage).toHaveBeenCalledTimes(3);
    expect(fetchPage).toHaveBeenLastCalledWith(3, 100);
  });

  it('stops early when a page comes back empty, and asks for nothing when there is nothing', async () => {
    const fetchPage = vi.fn(async (page: number) => ({ rows: page === 1 ? ['a'] : [] }));
    expect(await fetchEveryRow(fetchPage, 300)).toEqual(['a']);
    expect(fetchPage).toHaveBeenCalledTimes(2);
    fetchPage.mockClear();
    expect(await fetchEveryRow(fetchPage, 0)).toEqual([]);
    expect(fetchPage).not.toHaveBeenCalled();
  });
});

describe('CSV', () => {
  it('writes every kind of value, quoting what must be quoted', () => {
    expect(csvField(null)).toBe('');
    expect(csvField(undefined)).toBe('');
    expect(csvField('Grand, "Hall"')).toBe('"Grand, ""Hall"""');
    expect(csvField('two\nlines')).toBe('"two\nlines"');
    expect(csvField(12.5)).toBe('12.5');
    expect(csvField(true)).toBe('true');
    expect(csvField(10n)).toBe('10');
    expect(csvField(new Date('2026-12-01T10:00:00.000Z'))).toBe('2026-12-01T10:00:00.000Z');
    expect(csvField({ a: 1 })).toBe('"{""a"":1}"');
    expect(csvField(() => 'code')).toBe('');
  });

  it('never lets a spreadsheet run a cell as a formula', () => {
    expect(csvField('=1+1')).toBe("'=1+1");
    expect(csvField('@cmd')).toBe("'@cmd");
  });

  it('opens in Excel in the right encoding, a line per row', () => {
    expect(csvText(['Name', 'City'], [['Hall', 'Pune'], ['Lawn', null]])).toBe('﻿Name,City\r\nHall,Pune\r\nLawn,');
  });
});

describe('rowsToJson', () => {
  it('drops the client bookkeeping and keeps the data', () => {
    expect(JSON.parse(rowsToJson([{ __typename: 'Lead', id: 'l1', owner: { __typename: 'User', name: 'Asha' } }]))).toEqual([
      { id: 'l1', owner: { name: 'Asha' } },
    ]);
  });
});

describe('tableApiUrl', () => {
  it('spreads the query, keeps other variables, and leaves out what is empty', () => {
    const url = new URL(
      tableApiUrl(
        'https://server.duncit.com/table-api',
        'venueLeadsTable',
        {
          query: { search: 'hall', page: 1, sort_by: null, filters: [], sort_dir: '' },
          near: { lat: 1, lng: 2 },
          id: undefined,
        },
        'tok',
      ),
    );
    expect(url.pathname).toBe('/table-api/venueLeadsTable');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      token: 'tok',
      search: 'hall',
      page: '1',
      near: '{"lat":1,"lng":2}',
    });
  });

  it('keeps a query that is not an object under its own name', () => {
    expect(tableApiUrl('https://s.com/t', 'x', { query: 'plain' }, 'k')).toBe('https://s.com/t/x?token=k&query=plain');
  });
});
