import { useEffect, useState, type MutableRefObject, type ReactNode } from 'react';

interface StubColumn<T> {
  field: string;
  headerName?: string;
  valueGetter?: (row: T) => unknown;
  cellRenderer?: (row: T) => ReactNode;
}

interface StubProps<T> {
  ariaLabel?: string;
  columns: readonly StubColumn<T>[];
  fetchRows: (query: { search: string; page: number; pageSize: number; sortBy: string | null; sortDir: 'asc' | 'desc'; filters: [] }) => Promise<{ rows: T[] }>;
  getRowId: (row: T) => string;
  onRowClick?: (row: T) => void;
  toolbarActions?: ReactNode;
  emptyText?: string;
  refetchRef?: MutableRefObject<(() => void) | null>;
  updateRowRef?: MutableRefObject<((row: T) => void) | null>;
}

/** The variables `tableQueryToGql` makes of the stub's one query, for the Apollo mocks. */
export const STUB_PAGE_VARIABLES = { query: { search: null, page: 1, page_size: 100, sort_by: null, sort_dir: 'asc', filters: [] } };

/**
 * Stands in for DuncitTable in the HR specs: AG Grid draws nothing in jsdom.
 * It asks `fetchRows` for one page (again when the fetch changes, the "Search
 * rows" box changes or a reload is asked for, as the real grid does), prints
 * each column's renderer (or its getter's text, which every cell also carries
 * as `data-value`) in a plain
 * <table>, opens a row through a button named after its id, and fills the
 * reload and replace-one-row hooks a page hands it.
 */
export function StubTable<T>(props: Readonly<StubProps<T>>) {
  const { ariaLabel, columns, fetchRows, getRowId, onRowClick, toolbarActions, emptyText, refetchRef, updateRowRef } = props;
  const [rows, setRows] = useState<T[] | null>(null);
  const [reloads, setReloads] = useState(0);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (refetchRef) refetchRef.current = () => setReloads((count) => count + 1);
    if (updateRowRef) updateRowRef.current = (next) => setRows((current) => current?.map((row) => (getRowId(row) === getRowId(next) ? next : row)) ?? null);
  });

  useEffect(() => {
    let live = true;
    fetchRows({ search, page: 1, pageSize: 100, sortBy: null, sortDir: 'asc', filters: [] })
      .then((page) => {
        if (live) setRows(page.rows);
      })
      .catch(() => {
        if (live) setRows([]);
      });
    return () => {
      live = false;
    };
  }, [fetchRows, reloads, search]);

  return (
    <div>
      <input aria-label="Search rows" value={search} onChange={(event) => setSearch(event.target.value)} />
      {toolbarActions}
      {rows?.length === 0 && <p>{emptyText}</p>}
      {rows && rows.length > 0 && (
        <table aria-label={ariaLabel}>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.field}>{column.headerName}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={getRowId(row)}>
                {columns.map((column) => {
                  // The grid reads the getter for sorting, filtering and export even when a renderer draws the cell.
                  const text = String(column.valueGetter?.(row) ?? '');
                  return (
                    <td key={column.field} data-value={text}>
                      {column.cellRenderer ? column.cellRenderer(row) : text}
                    </td>
                  );
                })}
                {onRowClick && (
                  <td>
                    <button type="button" onClick={() => onRowClick(row)}>
                      {`open ${getRowId(row)}`}
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
