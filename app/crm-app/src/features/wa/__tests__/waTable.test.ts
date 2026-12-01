import { act, renderHook } from '@testing-library/react-native';

import { useSelection } from '../useSelection';
import { fileColumns, useWaTable, type WaColumn } from '../useWaTable';

/** How a WhatsApp list is ordered and filtered, and which of its rows an action covers. */

describe('useWaTable', () => {
  it('keeps the set it shows apart from its order', () => {
    const { result } = renderHook(() => useWaTable({ field: 'seen', dir: 'desc' }));
    expect(result.current.set).toEqual({ search: null, filters: [] });
    expect(result.current.order).toEqual({ sort_by: 'seen', sort_dir: 'desc' });
    const before = result.current.set;
    act(() => result.current.controls.setSort({ field: 'name', dir: 'asc' }));
    expect(result.current.order).toEqual({ sort_by: 'name', sort_dir: 'asc' });
    // Another order is the same set: "every match" chosen on it still holds.
    expect(result.current.set).toBe(before);
    act(() => {
      result.current.controls.setSearch('  pune ');
      result.current.controls.setFilters([{ field: 'hidden', op: 'is_true' }]);
    });
    expect(result.current.set).toEqual({
      search: 'pune',
      filters: [{ field: 'hidden', op: 'is_true' }],
    });
  });

  it('leaves the order to the server without a sort', () => {
    const { result } = renderHook(() => useWaTable());
    expect(result.current.order).toEqual({ sort_by: null, sort_dir: null });
  });
});

describe('fileColumns', () => {
  it('writes each column by its own value under its header', () => {
    const columns: WaColumn<{ n: number }>[] = [
      { field: 'n', label: 'Times', type: 'number', value: (row) => row.n * 2 },
    ];
    const [column] = fileColumns(columns);
    expect(column?.header).toBe('Times');
    expect(column?.value({ n: 2 })).toBe(4);
  });
});

describe('useSelection', () => {
  const QUERY = { search: null };

  it('ticks exactly the rows it is given, and lets them go with the view', () => {
    const { result, rerender } = renderHook(
      ({ query }: { query: { search: string | null } }) => useSelection(query, 40),
      { initialProps: { query: QUERY as { search: string | null } } },
    );
    act(() => result.current.toggle('z'));
    act(() => result.current.selectIds(['a', 'b']));
    expect(result.current.ids).toEqual(['a', 'b']);
    expect(result.current.input()).toEqual({ ids: ['a', 'b'] });
    rerender({ query: { search: 'x' } });
    expect(result.current.count).toBe(0);
  });

  it('counts a row range in the order it was picked in, and drops it in another', () => {
    const { result, rerender } = renderHook(
      ({ sort }: { sort: string }) => useSelection(QUERY, 40, { sort_by: sort, sort_dir: 'asc' }),
      { initialProps: { sort: 'name' } },
    );
    act(() => result.current.selectRows({ from: 2, to: 6 }));
    expect(result.current.count).toBe(5);
    expect(result.current.input()).toEqual({
      query: { search: null, sort_by: 'name', sort_dir: 'asc' },
      row_from: 2,
      row_to: 6,
    });
    rerender({ sort: 'city' });
    expect(result.current.count).toBe(0);
    // Every match is the same set in any order.
    act(() => result.current.selectAll());
    rerender({ sort: 'name' });
    expect(result.current.input()).toEqual({ all_matching: true, query: { search: null } });
    expect(result.current.count).toBe(40);
  });
});
