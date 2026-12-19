import type { ReactNode, RefObject } from 'react';
import { vi } from 'vitest';
import type { DuncitColumn, DuncitTableSelection } from '@duncit/table';
import type { AnchorRow } from '../queries';

// Apart from kit.tsx: the mock is loaded while the packages kit.tsx needs are still loading.
interface TableProps {
  tableId: string;
  ariaLabel: string;
  emptyText: string;
  searchPlaceholder: string;
  columns: DuncitColumn<AnchorRow>[];
  toolbarActions?: ReactNode;
  getRowId: (row: AnchorRow) => string;
  onRowClick: (row: AnchorRow) => void;
  selection?: DuncitTableSelection<AnchorRow>;
  refetchRef?: RefObject<(() => void) | null>;
}

export const rows: { current: AnchorRow[] } = { current: [] };
export const reloadRows = vi.fn();
export const clearTicks = vi.fn();
export const fetchArgs = vi.fn();

/** The shared table as plain rows: this page's own columns, menu and callbacks, without the grid. */
function FakeTable({ selection, refetchRef, columns, getRowId, ...props }: Readonly<TableProps>) {
  if (refetchRef) refetchRef.current = reloadRows;
  if (selection?.clearRef) selection.clearRef.current = clearTicks;
  return (
    <section aria-label={props.ariaLabel} data-table-id={props.tableId}>
      <input aria-label={props.searchPlaceholder} />
      {props.toolbarActions}
      {rows.current.length === 0 ? props.emptyText : null}
      <button type="button" onClick={() => selection?.onChange(rows.current)}>
        tick all
      </button>
      {rows.current.map((row) => (
        <div key={getRowId(row)} data-testid={`row-${getRowId(row)}`}>
          <button type="button" onClick={() => props.onRowClick(row)}>
            row {row.name}
          </button>
          {columns.map((column) => (
            <div key={column.field} data-testid={`cell-${column.field}`} data-value={String(column.valueGetter?.(row) ?? '')}>
              {column.cellRenderer?.(row)}
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}

export const tableMock = {
  DuncitTable: FakeTable,
  useApolloTableFetch: (...args: unknown[]) => {
    fetchArgs(...args);
    return vi.fn();
  },
};
