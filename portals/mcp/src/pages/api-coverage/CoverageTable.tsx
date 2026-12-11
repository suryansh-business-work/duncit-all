import { DuncitTable, type DuncitColumn } from '@duncit/table';
import { useClientRows } from '../../lib/useClientRows';

interface CoverageTableProps<T> {
  tableId: string;
  ariaLabel: string;
  rows: readonly T[];
  columns: ReadonlyArray<DuncitColumn<T>>;
  /** Stable (memoized): what the search box matches a row by. */
  searchOf: (row: T) => string;
  getRowId: (row: T) => string;
  defaultSort: { field: string; dir: 'asc' | 'desc' };
  searchPlaceholder: string;
  emptyText: string;
}

/** One of the Coverage page's tables, over rows the report already returned in full. */
export default function CoverageTable<T>({ rows, columns, searchOf, ...table }: Readonly<CoverageTableProps<T>>) {
  const { fetchRows, refetchRef } = useClientRows(rows, searchOf, columns);
  return <DuncitTable<T> {...table} columns={columns} fetchRows={fetchRows} refetchRef={refetchRef} />;
}
