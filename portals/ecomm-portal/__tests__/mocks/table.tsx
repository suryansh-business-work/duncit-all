import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { ApolloClient, DocumentNode } from '@apollo/client';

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

export const activeChipColumn = <T,>(): DuncitColumn<T> => ({ field: 'is_active' });

interface TableProps<T> {
  columns: DuncitColumn<T>[];
  fetchRows: () => Promise<T[]>;
  refetchRef?: { current: (() => void) | null };
  ariaLabel: string;
  onRowClick?: (row: T) => void;
  toolbarActions?: ReactNode;
}

/** The grid as a plain table: each column's cell, or its value, for every row the server answers. */
export function DuncitTable<T extends { id: string }>({ columns, fetchRows, refetchRef, ariaLabel, onRowClick, toolbarActions }: Readonly<TableProps<T>>) {
  const [rows, setRows] = useState<T[]>([]);
  const load = () => {
    fetchRows().then(setRows, () => setRows([]));
  };
  useEffect(() => {
    if (refetchRef) refetchRef.current = load;
    load();
    // The stand-in reads once, again through its ref, and again when the fetch asks for something else.
  }, [fetchRows]);
  return (
    <>
    {toolbarActions}
    <table aria-label={ariaLabel}>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} onClick={() => onRowClick?.(row)}>
            {columns.map((column) => (
              <td key={column.field} data-value={String(column.valueGetter?.(row) ?? '')}>{(column.cellRenderer?.(row) ?? column.valueGetter?.(row) ?? String((row as Record<string, unknown>)[column.field] ?? '')) as ReactNode}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
    </>
  );
}

/** The shared fetch, reduced to the document's rows; it is a new one only when `deps` change, as in the package. */
export const useApolloTableFetch = <T,>(client: ApolloClient, query: unknown, resultKey: string, options: { extraVariables?: Record<string, unknown> } = {}, deps: unknown[] = []) =>
  useCallback(async (): Promise<T[]> => {
    const { data } = await client.query<Record<string, { rows: T[] }>>({ query: query as DocumentNode, variables: options.extraVariables, fetchPolicy: 'network-only' });
    return data?.[resultKey]?.rows ?? [];
  }, deps);

interface RowAction<T> {
  ariaLabel: (row: T) => string;
}
interface ActionsOptions<T> {
  /** Left out, the row has no edit button, as in the real grid. */
  onEdit?: (row: T) => void;
  onDelete: (row: T) => void;
  edit?: RowAction<T>;
  delete: RowAction<T>;
}

export const actionsColumn = <T,>({ onEdit, onDelete, edit, delete: remove }: ActionsOptions<T>): DuncitColumn<T> => ({
  field: 'actions',
  cellRenderer: (row) => (
    <>
      {onEdit && edit && <button type="button" aria-label={edit.ariaLabel(row)} onClick={() => onEdit(row)} />}
      <button type="button" aria-label={remove.ariaLabel(row)} onClick={() => onDelete(row)} />
    </>
  ),
});
