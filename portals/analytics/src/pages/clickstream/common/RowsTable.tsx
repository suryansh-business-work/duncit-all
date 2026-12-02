import { useMemo, type ReactNode } from 'react';
import { useTranslation } from '@duncit/app-settings';
import { DuncitTable, clientTableFetch, type DuncitColumn } from '@duncit/table';

interface Props<T> {
  tableId: string;
  rows: readonly T[];
  columns: ReadonlyArray<DuncitColumn<T>>;
  getRowId: (row: T) => string;
  /** The text one row is searched by. */
  searchOf: (row: T) => string;
  ariaLabel: string;
  onRowClick?: (row: T) => void;
  toolbarActions?: ReactNode;
  emptyText?: string;
  defaultSort?: { field: string; dir: 'asc' | 'desc' };
}

/**
 * A Clickstream answer that arrived whole (a ranking, a list of rules) as a
 * Duncit table: search, filter, sort and paging in memory.
 */
export default function RowsTable<T>({ rows, columns, searchOf, emptyText, ...rest }: Readonly<Props<T>>) {
  const { t } = useTranslation();
  const fetchRows = useMemo(() => clientTableFetch(rows, searchOf, columns), [rows, searchOf, columns]);
  return (
    <DuncitTable
      {...rest}
      columns={columns}
      fetchRows={fetchRows}
      defaultPageSize={10}
      emptyText={emptyText ?? t('analytics.clickstream.state.empty')}
    />
  );
}
