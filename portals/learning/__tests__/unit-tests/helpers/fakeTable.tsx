import { useEffect, useState } from 'react';
import type { DuncitColumn, TableFetch } from '@duncit/table';

interface FakeTableProps<T> {
  columns: readonly DuncitColumn<T>[];
  fetchRows: TableFetch<T>;
  getRowId: (row: T) => string;
  onRowClick?: (row: T) => void;
  emptyText?: string;
  ariaLabel?: string;
}

const FIRST_PAGE = { search: '', page: 1, pageSize: 10, sortBy: null, sortDir: 'asc', filters: [] } as const;

/**
 * A stand-in for the grid (AG Grid does not lay out in jsdom): it asks the
 * screen's own fetch for the first page and prints each column's real cell,
 * so the screen's columns, its query variables and its row click are all
 * exercised.
 */
export default function FakeTable<T>({ columns, fetchRows, getRowId, onRowClick, emptyText, ariaLabel }: Readonly<FakeTableProps<T>>) {
  const [rows, setRows] = useState<T[] | null>(null);
  useEffect(() => {
    let live = true;
    void fetchRows({ ...FIRST_PAGE, filters: [] }).then((page) => live && setRows(page.rows));
    return () => {
      live = false;
    };
  }, [fetchRows]);

  if (!rows) return <p role="status">table loading</p>;
  if (rows.length === 0) return <p>{emptyText}</p>;
  return (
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
          <tr key={getRowId(row)} data-testid={`row-${getRowId(row)}`} onClick={() => onRowClick?.(row)}>
            {columns.map((column) => (
              <td key={column.field} data-field={column.field}>
                {column.cellRenderer ? column.cellRenderer(row) : String(column.valueGetter ? column.valueGetter(row) : (row as Record<string, unknown>)[column.field])}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
