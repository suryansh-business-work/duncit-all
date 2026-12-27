import { useCallback, useEffect, useState, type ReactNode } from 'react';

/**
 * '@duncit/table' without the grid. The id cell is the package's REAL
 * LabeledIds, imported by path, so the store column is tested against the
 * cell it actually ships with; only the grid-bound helpers are stand-ins.
 */
export { LabeledIds, labeledIdsText, type LabeledId } from '../../../../packages/table/src/cells/labeledIds';
export { EM_DASH } from '../../../../packages/table/src/cells/shared';

export interface DuncitColumn<T> {
  field: string;
  headerName?: string;
  cellRenderer?: (row: T) => unknown;
  valueGetter?: (row: T) => unknown;
  [key: string]: unknown;
}

export const dateColumn = <T,>(opts: Partial<DuncitColumn<T>>): DuncitColumn<T> => ({
  field: 'created_at',
  ...opts,
});

interface GridProps {
  columns: DuncitColumn<{ id: string }>[];
  fetchRows: () => Promise<{ rows: { id: string }[] }>;
  onRowClick?: (row: { id: string }) => void;
  emptyText: string;
  refetchRef?: { current: (() => void) | null };
}

/** The first page as a plain table: each cell as the column draws it, a row click as a real click. */
export function DuncitTable({ columns, fetchRows, onRowClick, emptyText, refetchRef }: Readonly<GridProps>) {
  const [rows, setRows] = useState<{ id: string }[]>([]);
  useEffect(() => {
    const load = () => void fetchRows().then((page) => setRows(page.rows));
    if (refetchRef) refetchRef.current = load;
    load();
  }, [fetchRows, refetchRef]);
  if (rows.length === 0) return <p>{emptyText}</p>;
  return (
    <table>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} onClick={() => onRowClick?.(row)}>
            {columns.map((column) => {
              const raw = column.valueGetter?.(row) ?? (row as Record<string, unknown>)[column.field];
              return (
                <td key={column.field} data-value={String(raw)}>
                  {(column.cellRenderer?.(row) ?? String(raw)) as ReactNode}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export const useApolloTableFetch = (
  client: { query: (options: object) => Promise<{ data?: Record<string, { rows: { id: string }[] }> }> },
  query: unknown,
  resultKey: string,
) =>
  useCallback(async () => {
    const { data } = await client.query({ query, fetchPolicy: 'network-only' });
    return data?.[resultKey] ?? { rows: [] };
  }, [client, query, resultKey]);
