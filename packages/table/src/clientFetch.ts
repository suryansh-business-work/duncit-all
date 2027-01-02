import { queryTableRows, readTableField } from '@duncit/utils';
import type { DuncitColumn, DuncitColumnType, TableFetch } from './types';

/**
 * Rows a table already holds — a list query that answered in full, a live
 * third-party API read, an embedded list inside a detail document.
 *
 * `DuncitTable`'s only data path is `fetchRows`, so a page with its rows
 * already in hand still needs a fetch. This is that fetch: search, column
 * filters, sort and page applied in memory, with the same `TableQueryState`
 * semantics the server bridge has. Three portals had grown their own copy of
 * it (rule 40).
 *
 * Filters and sort read `row[field]` (a dotted path reaches nested values), or
 * the column's `sortValue` when it declares one, and compare it the way the column's `type` says: numbers numerically, dates
 * chronologically, text case-insensitively. The comparing itself is
 * `queryTableRows` (@duncit/utils), shared with the Duncit CRM app.
 */

/** The type a field compares as. A filter or sort on a field no column shows compares as text. */
function typeOf<T>(columns: ReadonlyArray<DuncitColumn<T>>, field: string): DuncitColumnType {
  return columns.find((column) => column.field === field)?.type ?? 'text';
}

/** What a row holds for a field: the column's `sortValue` when it has one, otherwise `row[field]`. */
function valueOf<T>(columns: ReadonlyArray<DuncitColumn<T>>, row: T, field: string): unknown {
  const read = columns.find((column) => column.field === field)?.sortValue;
  return read ? read(row) : readTableField(row, field);
}

/**
 * A `TableFetch` over rows that are already here.
 *
 * @param rows      the full list, in the order it should appear unsorted
 * @param searchOf  the text one row is matched against, case-insensitively
 * @param columns   the table's columns — their types decide how filters and sort compare,
 *                  and their `sortValue` what a computed column compares
 */
export function clientTableFetch<T>(
  rows: readonly T[],
  searchOf: (row: T) => string,
  columns: ReadonlyArray<DuncitColumn<T>>,
): TableFetch<T> {
  return (q) => {
    const ordered = queryTableRows(
      rows,
      q,
      searchOf,
      (field) => typeOf(columns, field),
      (row, field) => valueOf(columns, row, field),
    );
    const start = (q.page - 1) * q.pageSize;
    return Promise.resolve({
      rows: ordered.slice(start, start + q.pageSize),
      total: ordered.length,
    });
  };
}
