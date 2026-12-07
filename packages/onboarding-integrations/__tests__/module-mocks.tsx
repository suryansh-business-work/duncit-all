import type { ReactNode } from 'react';
import { vi } from 'vitest';

/**
 * Stand-ins for the shared table and date hook, for the panel tests.
 *
 * The fake table renders every column of every row in `tableRows` — header,
 * valueGetter text and cellRenderer — so a test drives the real column
 * definitions (chips, retry and view buttons) without the server paging the
 * real DuncitTable does. Wire it in with:
 *   vi.mock('@duncit/table', async () => (await import('./module-mocks')).tableModule);
 */
export const tableRows: { current: unknown[] } = { current: [] };
export const tableFetchCalls: unknown[][] = [];

interface Column {
  field: string;
  headerName: string;
  options?: Array<{ value: string; label: string }>;
  valueGetter?: (row: unknown) => unknown;
  cellRenderer?: (row: unknown) => ReactNode;
}

function FakeTable({ tableId, columns, emptyText, searchPlaceholder, getRowId }: Readonly<Record<string, unknown>>) {
  const cols = columns as Column[];
  const idOf = getRowId as (row: unknown) => string;
  return (
    <section data-testid={`table-${String(tableId)}`} aria-label={String(searchPlaceholder)}>
      <output data-testid="table-empty">{String(emptyText)}</output>
      <output data-testid="table-columns">{cols.map((c) => c.field).join(',')}</output>
      <output data-testid="table-filters">{cols.map((c) => `${c.field}:${(c.options ?? []).map((o) => o.value).join('|')}`).join(';')}</output>
      {tableRows.current.map((row) => (
        <div key={idOf(row)} data-testid={`row-${idOf(row)}`}>
          {cols.map((c) => (
            <span key={c.field} data-testid={`cell-${idOf(row)}-${c.field}`} data-value={String(c.valueGetter?.(row) ?? '')}>
              {c.cellRenderer ? c.cellRenderer(row) : String(c.valueGetter?.(row) ?? '')}
            </span>
          ))}
        </div>
      ))}
    </section>
  );
}

export const tableModule = {
  DuncitTable: FakeTable,
  useApolloTableFetch: (...args: unknown[]) => {
    tableFetchCalls.push(args);
    return vi.fn();
  },
};

/** The admin's date format, made visible so a test can see which value was formatted. */
export const formatDateTime = (iso: string) => `on ${iso}`;
