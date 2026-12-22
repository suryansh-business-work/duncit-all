import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTableQuery, type UseTableQueryOptions } from '../src/useTableQuery';
import type { TablePage, TableQueryState } from '../src/types';

type Row = { id: string };

const okFetch = () => vi.fn(async (_q: TableQueryState): Promise<TablePage<Row>> => ({ rows: [], total: 0 }));

async function mountSettled(options: Partial<UseTableQueryOptions<Row>> = {}) {
  const fetchRows = okFetch();
  const rendered = renderHook(() => useTableQuery({ fetchRows, ...options }));
  await act(async () => {
    await vi.runOnlyPendingTimersAsync();
  });
  return { fetchRows, ...rendered };
}

const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

describe('useTableQuery search timing', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('waits the delay it is given, not the default', async () => {
    const { fetchRows, result } = await mountSettled({ searchDebounceMs: 2000 });
    act(() => result.current.setSearchInput('asha'));
    await advance(1999);
    expect(fetchRows).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(fetchRows).toHaveBeenCalledTimes(2);
    expect(fetchRows).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'asha', page: 1 }));
  });

  it('applies a changed delay to typing that is still waiting', async () => {
    let delay = 3000;
    const fetchRows = okFetch();
    const { result, rerender } = renderHook(() => useTableQuery({ fetchRows, searchDebounceMs: delay }));
    await act(async () => {
      await vi.runOnlyPendingTimersAsync();
    });
    act(() => result.current.setSearchInput('asha'));
    delay = 300;
    rerender();
    await advance(300);
    expect(fetchRows).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'asha' }));
  });

  it('never searches by itself when it only searches on submit', async () => {
    const { fetchRows, result } = await mountSettled({ searchOnSubmit: true });
    act(() => result.current.setSearchInput('asha'));
    await advance(60_000);
    expect(fetchRows).toHaveBeenCalledTimes(1);
    expect(result.current.query.search).toBe('');
    expect(result.current.searchInput).toBe('asha');
  });

  it('submitSearch applies what is typed at once and goes back to page 1', async () => {
    const { fetchRows, result } = await mountSettled({ searchOnSubmit: true });
    act(() => result.current.setPage(3));
    await advance(0);
    act(() => result.current.setSearchInput('asha'));
    act(() => result.current.submitSearch());
    await advance(0);
    expect(fetchRows).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'asha', page: 1 }));
  });

  it('submitSearch with nothing new typed neither refetches nor moves the page', async () => {
    const { fetchRows, result } = await mountSettled({ searchOnSubmit: true });
    act(() => result.current.setPage(2));
    await advance(0);
    const calls = fetchRows.mock.calls.length;
    act(() => result.current.submitSearch());
    await advance(0);
    expect(fetchRows).toHaveBeenCalledTimes(calls);
    expect(result.current.query.page).toBe(2);
  });

  it('clearSearch empties the box and drops the applied search without waiting', async () => {
    const { fetchRows, result } = await mountSettled();
    act(() => result.current.setSearchInput('asha'));
    await advance(800);
    expect(result.current.query.search).toBe('asha');

    act(() => result.current.clearSearch());
    await advance(0);
    expect(result.current.searchInput).toBe('');
    expect(result.current.query.search).toBe('');
    expect(fetchRows).toHaveBeenLastCalledWith(expect.objectContaining({ search: '', page: 1 }));
  });

  it('applySearchResult searches the keyword and sets the filters, leaving the typed words in the box', async () => {
    const { fetchRows, result } = await mountSettled({ searchOnSubmit: true });
    act(() => result.current.setSearchInput('pending orders of asha'));
    act(() =>
      result.current.applySearchResult('asha', [{ field: 'status', op: 'in', values: ['PENDING'] }]),
    );
    await advance(0);
    expect(result.current.searchInput).toBe('pending orders of asha');
    expect(result.current.query.search).toBe('asha');
    expect(result.current.query.filters).toEqual([{ field: 'status', op: 'in', values: ['PENDING'] }]);
    expect(fetchRows).toHaveBeenLastCalledWith(
      expect.objectContaining({ search: 'asha', filters: [{ field: 'status', op: 'in', values: ['PENDING'] }] }),
    );
  });

  it('does not fire a second search for the words an interpreted search already applied', async () => {
    const { fetchRows, result } = await mountSettled();
    act(() => result.current.setSearchInput('pending orders'));
    act(() => result.current.applySearchResult('', [{ field: 'status', op: 'in', values: ['PENDING'] }]));
    await advance(0);
    const calls = fetchRows.mock.calls.length;
    await advance(5000);
    expect(fetchRows).toHaveBeenCalledTimes(calls);
    expect(result.current.query.search).toBe('');
  });
});
