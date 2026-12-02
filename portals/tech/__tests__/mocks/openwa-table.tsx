import { useCallback, useEffect, useState } from 'react';
import type { DuncitColumn } from '@duncit/table';

interface ProbeProps<T> {
  columns: ReadonlyArray<DuncitColumn<T>>;
  fetchRows: (query: never) => Promise<{ rows: T[]; total: number }>;
  getRowId: (row: T) => string;
  onRowClick?: (row: T) => void;
  refetchRef?: { current: (() => void) | null };
  ariaLabel?: string;
  emptyText?: string;
  searchPlaceholder?: string;
}

/**
 * A stand-in for `DuncitTable` for the Tech › OpenWA specs. It drives the page's own `fetchRows` the way
 * the grid does (page, page size, search), renders every column's `valueGetter` as `data-value` and its
 * `cellRenderer` (or the value) as the cell, and wires row clicks and `refetchRef`. AG Grid itself is
 * covered by @duncit/table's suite.
 */
export function OpenWaTableProbe<T>({ columns, fetchRows, getRowId, onRowClick, refetchRef, ariaLabel, emptyText, searchPlaceholder }: Readonly<ProbeProps<T>>) {
  const [rows, setRows] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const load = useCallback(() => {
    const query = { page, pageSize: 50, search, filters: [], sortBy: null, sortDir: 'asc' } as never;
    fetchRows(query).then(
      (answer) => {
        setRows(answer.rows);
        setTotal(answer.total);
        setError('');
      },
      (failure: unknown) => setError(String(failure))
    );
  }, [fetchRows, page, search]);
  useEffect(load, [load]);
  if (refetchRef) refetchRef.current = load;
  return (
    <div role="table" aria-label={ariaLabel} data-total={total} data-page={page}>
      <input aria-label={searchPlaceholder ?? 'search'} value={search} onChange={(event) => setSearch(event.target.value)} />
      <button type="button" onClick={() => setPage((at) => at + 1)}>
        next page
      </button>
      {error ? <p role="alert">{error}</p> : null}
      {rows.length === 0 ? <p>{emptyText}</p> : null}
      {rows.map((row) => (
        <div key={getRowId(row)} role="row" data-id={getRowId(row)} onClick={() => onRowClick?.(row)}>
          {columns.map((column) => {
            const value = String(column.valueGetter?.(row) ?? '');
            return (
              <span key={column.field} role="cell" data-col={column.field} data-value={value}>
                {column.cellRenderer ? column.cellRenderer(row) : value}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}
