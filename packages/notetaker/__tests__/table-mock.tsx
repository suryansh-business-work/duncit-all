import type { ReactNode, RefObject } from 'react';
import { vi } from 'vitest';
import type { DuncitColumn } from '@duncit/table';
import type { NotetakerMeetingRow } from '../src/operations';

/** The part of the shared table's props this package sets. */
interface TableProps {
  tableId: string;
  ariaLabel: string;
  emptyText: string;
  searchPlaceholder: string;
  columns: DuncitColumn<NotetakerMeetingRow>[];
  getRowId: (row: NotetakerMeetingRow) => string;
  onRowClick: (row: NotetakerMeetingRow) => void;
  refetchRef: RefObject<(() => void) | null>;
}

/**
 * The shared table as plain rows, so a test drives this package's real columns
 * and callbacks without the grid. `seen` holds the props it was last given.
 *   vi.mock('@duncit/table', async (load) => ({ ...(await load<object>()), ...(await import('./table-mock')).tableMock }));
 */
export const rows: { current: NotetakerMeetingRow[] } = { current: [] };
export const seen: { current: TableProps | null } = { current: null };
export const reloadRows = vi.fn();
export const fetchArgs = vi.fn();

const cell = (column: DuncitColumn<NotetakerMeetingRow>, row: NotetakerMeetingRow): ReactNode =>
  column.cellRenderer ? column.cellRenderer(row) : String(column.valueGetter?.(row) ?? '');

function FakeTable(props: Readonly<TableProps>) {
  seen.current = props;
  props.refetchRef.current = reloadRows;
  return (
    <section aria-label={props.ariaLabel} data-testid="table" data-table-id={props.tableId}>
      {rows.current.length === 0 ? props.emptyText : null}
      {rows.current.map((row) => (
        <div key={props.getRowId(row)} data-testid={`row-${props.getRowId(row)}`}>
          <button type="button" onClick={() => props.onRowClick(row)}>
            open {row.title}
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
