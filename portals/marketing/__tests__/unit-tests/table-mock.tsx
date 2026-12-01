import { useEffect, useState, type ReactNode } from 'react';

// The selection and query helpers are plain logic: the real ones, so a spec proves what is sent.
export { useRowSelection } from '../../../../packages/table/src/useRowSelection';
export { tableQueryToGql } from '../../../../packages/table/src/gql';

/**
 * Lightweight stand-in for `@duncit/table` used by the marketing-portal table
 * pages. It renders each column's `valueGetter` AND `cellRenderer` against the
 * fetched rows (so those functions are exercised for real), wires
 * `toolbarActions`/`onRowClick`/`getRowId`/`emptyText`, and exposes a real
 * `refetchRef.current` (matching production `DuncitTable`).
 *
 * Page specs feed rows through `__setTableRows(...)` (consumed by the mocked
 * `useApolloTableFetch`); component specs pass a `fetchRows` built with
 * `fetchRowsFrom(...)`.
 */
/** Mirrors the real `@duncit/table` export — column code compares against it. */
export const EM_DASH = '—';

let ROWS: unknown[] = [];

export function __setTableRows(rows: unknown[]): void {
  ROWS = rows;
}

const resolveRows = async (): Promise<{ rows: unknown[]; total: number }> => ({
  rows: ROWS,
  total: ROWS.length,
});

export function useApolloTableFetch(): () => Promise<{ rows: unknown[]; total: number }> {
  return resolveRows;
}

/** Scope queries to one table when a page renders several. */
export const tableById = (id: string): HTMLElement =>
  document.querySelector(`[data-table-id="${id}"]`) as HTMLElement;

/** Filters an in-memory list — the pages hand it rows and a search function. */
export const clientTableFetch =
  <Row,>(rows: readonly Row[], searchOf: (row: Row) => string) =>
  async (query: { search?: string }) => {
    const term = String(query?.search ?? '').toLowerCase();
    const matched = term ? rows.filter((row) => searchOf(row).toLowerCase().includes(term)) : rows;
    return { rows: [...matched], total: matched.length };
  };

/** Build a `fetchRows` that always resolves the given rows (component specs). */
export const fetchRowsFrom =
  <T,>(rows: T[]) => async (): Promise<{ rows: T[]; total: number }> => ({
    rows,
    total: rows.length,
  });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyColumn = {
  field?: string;
  headerName?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  valueGetter?: (row: any) => unknown;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  cellRenderer?: (row: any) => ReactNode;
};

export function dateColumn(opts: Partial<AnyColumn> & Record<string, unknown> = {}): AnyColumn {
  return { field: (opts.field as string) ?? 'created_at', headerName: opts.headerName ?? 'Date', ...opts };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ActionsOpts = Record<string, any>;

/** The real column swaps the label for `disabledTitle` while disabled, so a
 * spec can assert on the reason a row action is unavailable. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const actionLabel = (config: ActionsOpts | undefined, row: any, fallback: string) => {
  const base = config?.title ?? fallback;
  if (config?.disabled?.(row) && config?.disabledTitle) return config.disabledTitle;
  return base;
};

/** Mirrors the real actionsColumn closely enough to click: `renderExtra`
 * first, then one button per configured handler, labelled from its `title`
 * (or `disabledTitle`) so specs can find it. */
export function actionsColumn(opts: ActionsOpts = {}): AnyColumn {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const renderAction = (row: any, config: ActionsOpts | undefined, fallback: string, onClick: (r: any) => void) => {
    const label = actionLabel(config, row, fallback);
    return (
      <button
        type="button"
        aria-label={label}
        disabled={config?.disabled?.(row) ?? false}
        onClick={() => onClick(row)}
      >
        {label}
      </button>
    );
  };
  return {
    field: opts.field ?? 'actions',
    headerName: opts.headerName ?? 'Actions',
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    cellRenderer: (row: any) => (
      <>
        {opts.renderExtra?.(row)}
        {opts.onEdit && renderAction(row, opts.edit, 'Edit', opts.onEdit)}
        {opts.onDelete && renderAction(row, opts.delete, 'Delete', opts.onDelete)}
      </>
    ),
  };
}

/** Mirrors the real rowMenuColumn closely enough to press: every entry is a button in the row, without a menu to open first. */
export function rowMenuColumn(opts: ActionsOpts): AnyColumn {
  return {
    field: opts.field ?? 'menu',
    headerName: opts.headerName ?? 'Actions',
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    cellRenderer: (row: any) => (
      <span role="group" aria-label={opts.ariaLabel?.(row)}>
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        {opts.items(row).map((item: any) => (
          <button key={item.key} type="button" onClick={item.onClick}>
            {item.label}
          </button>
        ))}
      </span>
    ),
  };
}

/** A column's text: its valueGetter if it has one, otherwise the raw field —
 * except for a cellRenderer-only column, which owns its whole cell. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const renderCell = (column: AnyColumn, row: any): string => {
  if (column.valueGetter) return String(column.valueGetter(row) ?? '');
  if (column.cellRenderer || !column.field) return '';
  return String(row[column.field] ?? '');
};

interface MockTableProps {
  /** Present so a page rendering more than one table stays distinguishable. */
  tableId?: string;
  columns: AnyColumn[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  fetchRows: (q: unknown) => Promise<{ rows: any[]; total: number }>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  getRowId?: (row: any) => string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onRowClick?: (row: any) => void;
  emptyText?: string;
  /** The search box's placeholder; what is typed there reaches `fetchRows` as `search`. */
  searchPlaceholder?: string;
  toolbarActions?: ReactNode;
  refetchRef?: { current: (() => void) | null };
  /** Told what the table was asked and how many rows that has, as production is once they are known. */
  onQueryChange?: (snapshot: {
    query: { search: string; page: number; pageSize: number; sortBy: string | null; sortDir: 'asc' | 'desc'; filters: never[] };
    total: number;
  }) => void;
  /** Tick boxes, as production draws them: one per row, reporting the rows ticked. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  selection?: { onChange: (rows: any[]) => void; clearRef?: { current: (() => void) | null } };
}

export function DuncitTable(props: Readonly<MockTableProps>) {
  const { tableId, columns, fetchRows, getRowId, onRowClick, emptyText, searchPlaceholder, toolbarActions, refetchRef, onQueryChange, selection } =
    props;
  const [ticked, setTicked] = useState<number[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [rows, setRows] = useState<any[]>([]);
  const [search, setSearch] = useState('');

  const load = (term = search) => {
    Promise.resolve(fetchRows({ search: term }))
      .then((res) => {
        setRows(res?.rows ?? []);
        onQueryChange?.({ query: { search: term, page: 1, pageSize: 25, sortBy: null, sortDir: 'asc', filters: [] }, total: res?.total ?? 0 });
      })
      .catch(() => setRows([]));
  };

  const tick = (next: number[]) => {
    setTicked(next);
    selection?.onChange(next.map((index) => rows[index]));
  };
  if (selection?.clearRef) selection.clearRef.current = () => tick([]);

  useEffect(() => {
    if (refetchRef) refetchRef.current = () => load();
    load();
    // Mount-only: fetchRows identity is unstable across renders in the pages.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div data-testid="duncit-table" data-table-id={tableId}>
      <div data-testid="table-toolbar">{toolbarActions}</div>
      {/* A real search box, so a table's own search function is exercised rather than assumed.
          Always there, as in production, where a missing placeholder only means the default one. */}
      <input
        aria-label="table-search"
        placeholder={searchPlaceholder}
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
          load(event.target.value);
        }}
      />
      {rows.length === 0 && <div data-testid="table-empty">{emptyText}</div>}
      {rows.map((row, index) => (
        <div key={getRowId ? getRowId(row) : String(index)} data-testid="table-row">
          {columns.map((column) => (
            <span key={column.field ?? column.headerName} data-testid={`cell-${column.field ?? column.headerName}`}>
              {/* Production reads row[field] when a column declares neither a
                  valueGetter nor a cellRenderer — a plain value column. */}
              {renderCell(column, row)}
              {column.cellRenderer ? column.cellRenderer(row) : null}
            </span>
          ))}
          {selection ? (
            <input
              type="checkbox"
              aria-label={`tick-${index}`}
              checked={ticked.includes(index)}
              onChange={() => tick(ticked.includes(index) ? ticked.filter((item) => item !== index) : [...ticked, index])}
            />
          ) : null}
          {onRowClick ? (
            <button type="button" onClick={() => onRowClick(row)}>{`rowclick-${index}`}</button>
          ) : null}
        </div>
      ))}
    </div>
  );
}

// Re-export the type surface the pages import as values-in-types (erased at
// runtime, but keep parity so `import type` and named imports both resolve).
export type DuncitColumn<T> = {
  field?: string;
  headerName?: string;
  valueGetter?: (row: T) => unknown;
  cellRenderer?: (row: T) => ReactNode;
  [key: string]: unknown;
};
export type TableFetch<T> = (q: unknown) => Promise<{ rows: T[]; total: number }>;
