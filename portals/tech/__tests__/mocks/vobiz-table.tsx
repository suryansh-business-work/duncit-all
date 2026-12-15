import { useEffect, useState, type ReactNode } from 'react';
import type { DuncitColumn, TableFetch } from '@duncit/table';

/** The search the next fetch runs with; a spec sets it to prove what a row is matched on. */
export const vobizTable = { search: '' };

interface Props<T> {
  columns: ReadonlyArray<DuncitColumn<T>>;
  fetchRows: TableFetch<T>;
  getRowId: (row: T) => string;
  toolbarActions?: ReactNode;
  emptyText?: string;
  ariaLabel?: string;
}

/**
 * A plain stand-in for `DuncitTable` (AG Grid has its own suite): it runs the
 * page's real `fetchRows` and draws each fetched row in order, every cell's
 * renderer as-is and every column's getter as `data-value`.
 */
export function VobizTable<T>({ columns, fetchRows, getRowId, toolbarActions, emptyText, ariaLabel }: Readonly<Props<T>>) {
  const [rows, setRows] = useState<T[] | null>(null);
  useEffect(() => {
    let live = true;
    void fetchRows({ page: 1, pageSize: 25, search: vobizTable.search, filters: [], sortBy: null, sortDir: 'asc' }).then((page) => {
      if (live) setRows(page.rows);
    });
    return () => {
      live = false;
    };
  }, [fetchRows]);

  return (
    <div role="table" aria-label={ariaLabel}>
      <div>{toolbarActions}</div>
      {rows?.length === 0 ? <p>{emptyText}</p> : null}
      {rows?.map((row) => (
        <div key={getRowId(row)} role="row" data-testid={`row-${getRowId(row)}`}>
          {columns.map((column) => (
            <div key={column.field} data-col={column.field} data-value={String(column.valueGetter?.(row) ?? '')}>
              {column.cellRenderer?.(row)}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
