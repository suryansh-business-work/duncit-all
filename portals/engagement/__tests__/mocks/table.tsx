import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';

/**
 * Stand-in for @duncit/table's DuncitTable. The real AG Grid table is a shared,
 * separately tested package; this one renders plain rows so the console's own
 * column renderers, value getters, row styles, selection, toolbar and refetch
 * wiring run for real.
 *
 * Everything else comes from the REAL package — an export missing here would
 * reach a component as `undefined` (dateColumn, EM_DASH…).
 */
export * from '../../../../packages/table/src/index';

interface FilterValue {
  field: string;
  op: string;
  value?: string;
  values?: string[];
}

/** What the last read asked for, and the rows every read answers with. */
export const tableControls: {
  rows: unknown[];
  fetches: number;
  externalFilters: FilterValue[];
  extraVariables: Record<string, unknown>;
} = { rows: [], fetches: 0, externalFilters: [], extraVariables: {} };

export function resetTableControls(): void {
  tableControls.rows = [];
  tableControls.fetches = 0;
  tableControls.externalFilters = [];
  tableControls.extraVariables = {};
}

/**
 * Answers every table read with `tableControls.rows`, counting the reads and
 * recording the extra variables the page sends, memoised on the same inputs as
 * the real hook so a re-render does not cause a spurious extra read.
 */
export function useApolloTableFetch<T>(
  client: unknown,
  query: unknown,
  key: string,
  options: { extraVariables?: Record<string, unknown> } = {},
  deps: readonly unknown[] = []
) {
  return useMemo(
    () => (): Promise<{ rows: T[]; total: number }> => {
      tableControls.fetches += 1;
      tableControls.extraVariables = options.extraVariables ?? {};
      const rows = tableControls.rows as T[];
      return Promise.resolve({ rows, total: rows.length });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deps names the reactive inputs, as in the real hook.
    [client, query, key, ...deps]
  );
}

interface Column {
  field: string;
  headerName?: string;
  valueGetter?: (row: unknown) => unknown;
  cellRenderer?: (row: unknown) => ReactNode;
}

function renderCell(column: Column, row: Record<string, unknown>): ReactNode {
  if (column.cellRenderer) return column.cellRenderer(row);
  if (column.valueGetter) return String(column.valueGetter(row));
  return String(row[column.field] ?? '');
}

interface Props {
  columns: Column[];
  fetchRows: () => Promise<{ rows: Record<string, unknown>[] }>;
  getRowId: (row: Record<string, unknown>) => string;
  onRowClick?: (row: Record<string, unknown>) => void;
  getRowStyle?: (row: Record<string, unknown>) => CSSProperties | undefined;
  toolbarActions?: ReactNode;
  externalFilters?: FilterValue[];
  selection?: { onChange: (rows: Record<string, unknown>[]) => void; clearRef?: { current: (() => void) | null } };
  emptyText?: string;
  searchPlaceholder?: string;
  ariaLabel?: string;
  refetchRef?: { current: (() => void) | null };
}

export function DuncitTable(props: Readonly<Props>) {
  const { columns, fetchRows, getRowId, onRowClick, getRowStyle, toolbarActions, externalFilters, selection, refetchRef } = props;
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const filtersKey = JSON.stringify(externalFilters ?? []);

  useEffect(() => {
    tableControls.externalFilters = JSON.parse(filtersKey) as FilterValue[];
    const run = () => {
      void fetchRows().then((page) => setRows(page.rows));
    };
    if (refetchRef) refetchRef.current = run;
    run();
  }, [fetchRows, refetchRef, filtersKey]);

  useEffect(() => {
    if (!selection?.clearRef) return;
    selection.clearRef.current = () => selection.onChange([]);
  }, [selection]);

  return (
    <div data-testid="duncit-table" data-search={props.searchPlaceholder} aria-label={props.ariaLabel}>
      <div data-testid="table-toolbar">{toolbarActions}</div>
      {selection && (
        <button type="button" data-testid="select-all" onClick={() => selection.onChange(rows)}>
          select all
        </button>
      )}
      {rows.length === 0 && <div data-testid="table-empty">{props.emptyText}</div>}
      {rows.map((row) => (
        <div key={getRowId(row)} data-testid="table-row" role="row" style={getRowStyle?.(row)}>
          {onRowClick && (
            <button type="button" data-testid="row-open" onClick={() => onRowClick(row)}>
              open
            </button>
          )}
          {columns.map((column) => (
            <span key={column.field} data-testid={`cell-${column.field}`} title={column.headerName}>
              {renderCell(column, row)}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}
