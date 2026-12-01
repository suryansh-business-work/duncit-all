import type { SortDirection } from 'ag-grid-community';
import { tableFirstSortDir } from '@duncit/utils';
import type { Translate } from './i18n';
import type { DuncitColumn } from './types';

/**
 * The rules a column's `type` implies, in one place — the header, the filter
 * control, the chip and `clientTableFetch` all ask here, so "can this column
 * sort" never has two answers.
 */

/**
 * The text a column's header shows.
 *
 * The single place `headerKey` is turned into copy, so the grid header, the
 * column menu, the filter controls and the active-filter chips can never
 * disagree about what a column is called.
 */
export function columnHeader<T>(column: DuncitColumn<T>, t: Translate): string {
  if (column.headerKey) return t(column.headerKey);
  return column.headerName ?? column.field;
}

/** Whether the header offers a sort. Every type but `actions`, unless opted out. */
export function isColumnSortable<T>(column: DuncitColumn<T>): boolean {
  return column.type !== 'actions' && column.sortable !== false;
}

/** Whether the header offers a filter. Every type but `actions`, unless opted out. */
export function isColumnFilterable<T>(column: DuncitColumn<T>): boolean {
  return column.type !== 'actions' && column.filterable !== false;
}

/** The order a header click walks through: the type's first direction, the other one, then unsorted. */
export function sortingOrderOf<T>(column: DuncitColumn<T>): SortDirection[] {
  return tableFirstSortDir(column.type) === 'desc' ? ['desc', 'asc', null] : ['asc', 'desc', null];
}

/* The operators, their copy and the field reader live in @duncit/utils (table-query), shared with the Duncit CRM app's lists. */
export {
  TABLE_TEXT_OPS as TEXT_OPS,
  TABLE_NUMBER_OPS as NUMBER_OPS,
  TABLE_OPERATOR_KEYS as OPERATOR_KEYS,
  readTableField as readField,
} from '@duncit/utils';
