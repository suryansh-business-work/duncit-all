import { act, renderHook, waitFor } from '@testing-library/react-native';
import { BRAND_ORDERS_PAGE_SIZE } from '@duncit/utils';

import { TableSortDir } from '@/generated/graphql/graphql';
import { usePagedTable } from '@/hooks/usePagedTable';

jest.mock('@/hooks/useDebouncedValue', () => ({ useDebouncedValue: (value: string) => value }));

interface Row {
  id: string;
  name: string;
}
const A = { id: 'a', name: 'Alpha' };
const B = { id: 'b', name: 'Beta' };

const pageOf = (rows: Row[], total = rows.length) => ({
  rows,
  total,
  page_size: BRAND_ORDERS_PAGE_SIZE,
});

describe('usePagedTable', () => {
  it('asks for page one, newest first, and counts the pages', async () => {
    const fetchPage = jest.fn().mockResolvedValue(pageOf([A, B], BRAND_ORDERS_PAGE_SIZE * 2 + 1));
    const { result } = renderHook(() =>
      usePagedTable<Row>({ fetchPage, sortBy: 'created_at', loadFailed: 'Could not load' }),
    );
    await waitFor(() => expect(result.current.rows).toEqual([A, B]));
    expect(fetchPage).toHaveBeenCalledWith({
      page: 1,
      page_size: BRAND_ORDERS_PAGE_SIZE,
      sort_by: 'created_at',
      sort_dir: TableSortDir.Desc,
    });
    expect(result.current).toMatchObject({
      page: 1,
      pages: 3,
      isLoading: false,
      error: null,
      searching: false,
    });
  });

  it('moves between pages and searches from page one again', async () => {
    const fetchPage = jest.fn().mockResolvedValue(pageOf([A], 30));
    const { result } = renderHook(() =>
      usePagedTable<Row>({ fetchPage, sortBy: 'created_at', loadFailed: 'x' }),
    );
    await waitFor(() => expect(result.current.rows).toEqual([A]));
    act(() => result.current.setPage(2));
    await waitFor(() =>
      expect(fetchPage).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })),
    );
    act(() => result.current.setSearch('  beta '));
    await waitFor(() =>
      expect(fetchPage).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 1, search: 'beta' }),
      ),
    );
    expect(result.current).toMatchObject({ page: 1, searching: true, search: '  beta ' });
  });

  it('keeps the rows shown when a reload fails, and says why', async () => {
    const fetchPage = jest
      .fn()
      .mockResolvedValueOnce(pageOf([A]))
      .mockRejectedValueOnce(new Error('Network down'));
    const { result } = renderHook(() =>
      usePagedTable<Row>({ fetchPage, sortBy: 'created_at', loadFailed: 'Could not load' }),
    );
    await waitFor(() => expect(result.current.rows).toEqual([A]));
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.error).toBe('Network down'));
    expect(result.current.rows).toEqual([A]);
  });

  it('falls back to its own words for a failure with none', async () => {
    const fetchPage = jest.fn().mockRejectedValue({});
    const { result } = renderHook(() =>
      usePagedTable<Row>({ fetchPage, sortBy: 'created_at', loadFailed: 'Could not load' }),
    );
    await waitFor(() => expect(result.current.error).toBe('Could not load'));
  });

  it('puts back one row as the server now has it', async () => {
    const fetchPage = jest.fn().mockResolvedValue(pageOf([A, B]));
    const { result } = renderHook(() =>
      usePagedTable<Row>({ fetchPage, sortBy: 'created_at', loadFailed: 'x' }),
    );
    await waitFor(() => expect(result.current.rows).toHaveLength(2));
    act(() => result.current.replaceRow((row) => row.id === 'b', { id: 'b', name: 'Beta 2' }));
    expect(result.current.rows).toEqual([A, { id: 'b', name: 'Beta 2' }]);
  });

  it('starts again from page one when its fetcher changes', async () => {
    const first = jest.fn().mockResolvedValue(pageOf([A], 30));
    const second = jest.fn().mockResolvedValue(pageOf([B]));
    const { result, rerender } = renderHook(
      ({ fetchPage }: { fetchPage: jest.Mock }) =>
        usePagedTable<Row>({ fetchPage, sortBy: 'created_at', loadFailed: 'x' }),
      { initialProps: { fetchPage: first } },
    );
    await waitFor(() => expect(result.current.rows).toEqual([A]));
    act(() => result.current.setPage(3));
    rerender({ fetchPage: second });
    await waitFor(() => expect(result.current.rows).toEqual([B]));
    expect(second).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 }));
  });
});
