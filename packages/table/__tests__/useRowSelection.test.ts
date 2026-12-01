import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

import { useRowSelection } from '../src';

interface Row {
  id: string;
}

type Props = { setQuery: { search: string }; sortBy: string | null; total: number };
const start: Props = { setQuery: { search: '' }, sortBy: 'name', total: 840 };
const rowId = (row: Row) => row.id;

const render = () =>
  renderHook(
    ({ setQuery, sortBy, total }: Props) =>
      useRowSelection<Row, Props['setQuery']>({ setQuery, snapshot: { query: { sortBy, sortDir: 'asc' }, total }, getRowId: rowId }),
    { initialProps: start }
  );

describe('useRowSelection', () => {
  it('counts the ticked rows, by id', () => {
    const { result } = render();
    act(() => result.current.onSelect([{ id: 'a' }, { id: 'b' }]));
    expect(result.current).toMatchObject({ ids: ['a', 'b'], count: 2, all: false, range: null, total: 840 });
  });

  it('covers every match until the set itself changes, not the order', () => {
    const { result, rerender } = render();
    act(() => result.current.selectAll());
    rerender({ ...start, sortBy: 'city' });
    expect(result.current).toMatchObject({ all: true, count: 840 });
    rerender({ ...start, setQuery: { search: 'ravi' }, total: 12 });
    expect(result.current).toMatchObject({ all: false, count: 0, total: 12 });
  });

  it('covers rows From to To in the order shown, and unticks the grid', () => {
    const { result } = render();
    const untick = vi.fn();
    result.current.clearRef.current = untick;
    act(() => result.current.selectRows({ from: 51, to: 400 }));
    expect(untick).toHaveBeenCalledTimes(1);
    expect(result.current).toMatchObject({ range: { from: 51, to: 400 }, count: 350 });
    expect(result.current.rowsQuery).toEqual({ search: '', sort_by: 'name', sort_dir: 'asc' });
  });

  it('drops a row range for a new order or a tick, but not for the empty tick of a page turn', () => {
    const { result, rerender } = render();
    act(() => result.current.selectRows({ from: 1, to: 10 }));
    act(() => result.current.onSelect([]));
    expect(result.current.count).toBe(10);
    rerender({ ...start, sortBy: 'city' });
    expect(result.current).toMatchObject({ range: null, count: 0 });
    act(() => result.current.selectRows({ from: 1, to: 10 }));
    act(() => result.current.onSelect([{ id: 'a' }]));
    expect(result.current).toMatchObject({ range: null, count: 1 });
  });

  it('keeps one of "all matching" and a row range at a time, and clears both', () => {
    const { result } = render();
    act(() => result.current.selectRows({ from: 1, to: 10 }));
    act(() => result.current.selectAll());
    expect(result.current).toMatchObject({ all: true, range: null });
    act(() => result.current.selectRows({ from: 3, to: 3 }));
    expect(result.current).toMatchObject({ all: false, count: 1 });
    act(() => result.current.clear());
    expect(result.current).toMatchObject({ all: false, range: null, count: 0 });
  });
});
