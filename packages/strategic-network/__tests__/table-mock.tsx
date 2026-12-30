import type { CSSProperties, ReactNode, RefObject } from 'react';
import { vi } from 'vitest';
import type { DuncitColumn, DuncitTableSelection, TableQuerySnapshot } from '@duncit/table';
import type { Result } from '../src/types';

/** The part of the shared table's props this package sets. */
interface TableProps {
  tableId: string;
  ariaLabel: string;
  emptyText: string;
  columns: DuncitColumn<Result>[];
  toolbarActions?: ReactNode;
  getRowId: (row: Result) => string;
  getRowStyle?: (row: Result) => CSSProperties | undefined;
  onRowClick?: (row: Result) => void;
  refetchRef?: RefObject<(() => void) | null>;
  selection?: DuncitTableSelection<Result>;
  externalFilters?: Array<{ field: string; op: string; value?: string; values?: string[] }>;
  onQueryChange?: (snapshot: TableQuerySnapshot) => void;
}

/**
 * The shared table as plain rows, so a test drives this package's real columns
 * and callbacks without the grid. `seen` holds the props it was last given.
 *   vi.mock('@duncit/table', async (load) => ({ ...(await load<object>()), ...(await import('./table-mock')).tableMock }));
 */
export const rows: { current: Result[] } = { current: [] };
/** Rows for one table alone, by its id, where a screen holds more than one. */
export const rowsOf: Record<string, Result[]> = {};
export const seen: { current: TableProps | null } = { current: null };
export const reloadRows = vi.fn();
export const clearTicks = vi.fn();
export const fetchArgs = vi.fn();

const cell = (column: DuncitColumn<Result>, row: Result): ReactNode => (column.cellRenderer ? column.cellRenderer(row) : String(column.valueGetter?.(row) ?? ''));

function FakeTable(props: Readonly<TableProps>) {
  seen.current = props;
  const listed = rowsOf[props.tableId] ?? rows.current;
  if (props.refetchRef) props.refetchRef.current = reloadRows;
  if (props.selection?.clearRef) props.selection.clearRef.current = clearTicks;
  return (
    <section aria-label={props.ariaLabel} data-testid="table">
      {props.toolbarActions}
      {listed.length === 0 ? props.emptyText : null}
      {listed.map((row) => (
        <div key={props.getRowId(row)} data-testid={`row-${props.getRowId(row)}`} style={props.getRowStyle?.(row)}>
          <button type="button" onClick={() => props.onRowClick?.(row)}>
            open row
          </button>
          {props.columns.map((column) => (
            <div key={column.field} data-testid={`cell-${column.field}`} data-value={String(column.valueGetter?.(row) ?? '')}>
              {cell(column, row)}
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
