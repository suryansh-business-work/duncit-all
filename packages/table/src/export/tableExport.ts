import { csvText, downloadTextFile, fetchEveryRow, rowsToJson } from '@duncit/utils';
import { isColumnHidden } from '../columnDefs';
import { columnHeader } from '../columnTypes';
import type { Translate } from '../i18n';
import type { DuncitColumn, TableFetch, TableQueryState } from '../types';

/**
 * The toolbar's downloads: the page on screen or every row matching the
 * current search, sort and filters — as CSV (the visible columns, as the grid
 * reads them) or JSON (the rows exactly as the server returned them).
 */

export type DownloadScope = 'page' | 'all';
export type DownloadFormat = 'csv' | 'json';

/** Every row matching `query`, page by page. */
export async function fetchAllRows<T>(fetchRows: TableFetch<T>, query: TableQueryState, total: number): Promise<T[]> {
  return fetchEveryRow((page, pageSize) => fetchRows({ ...query, page, pageSize }), total);
}

export function rowsToCsv<T>(
  rows: readonly T[],
  columns: ReadonlyArray<DuncitColumn<T>>,
  hiddenOverrides: Record<string, boolean>,
  t: Translate,
): string {
  const visible = columns.filter((column) => !isColumnHidden(column, hiddenOverrides));
  return csvText(
    visible.map((column) => columnHeader(column, t)),
    rows.map((row) =>
      visible.map((column) =>
        column.valueGetter ? column.valueGetter(row) : (row as Record<string, unknown>)[column.field],
      ),
    ),
  );
}

export { rowsToJson };

export interface SaveRowsOptions<T> {
  tableId: string;
  scope: DownloadScope;
  format: DownloadFormat;
  page: number;
  rows: readonly T[];
  columns: ReadonlyArray<DuncitColumn<T>>;
  hiddenOverrides: Record<string, boolean>;
  t: Translate;
}

export function saveRows<T>(options: Readonly<SaveRowsOptions<T>>): void {
  const { tableId, scope, format, page, rows, columns, hiddenOverrides, t } = options;
  const suffix = scope === 'page' ? `page-${page}` : 'all';
  const fileName = `${tableId}-${suffix}.${format}`;
  if (format === 'csv') {
    downloadTextFile(rowsToCsv(rows, columns, hiddenOverrides, t), fileName, 'text/csv;charset=utf-8');
  } else {
    downloadTextFile(rowsToJson(rows), fileName, 'application/json');
  }
}
