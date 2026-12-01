import {
  emptyTableDraft,
  tableDraftToFilter,
  tableFilterLabel,
  tableFilterToDraft,
  type TableFilterDraft,
} from '@duncit/utils';
import { formatDateCell } from '../cells';
import { columnHeader } from '../columnTypes';
import type { Translate } from '../i18n';
import type { DuncitColumn, TableFilterValue } from '../types';

/*
  The rules live in @duncit/utils (table-query), shared with the Duncit CRM
  app's list filters; these read them for a DuncitTable column.
*/

/** One column's filter while it is being edited. */
export type FilterDraft = TableFilterDraft;

/** The draft a column opens with when nothing is applied to it. */
export function emptyDraft<T>(column: DuncitColumn<T>): FilterDraft {
  return emptyTableDraft(column.type);
}

/** The filter a column's draft applies, or `null` when it is left empty. */
export function draftToFilter<T>(column: DuncitColumn<T>, draft: FilterDraft): TableFilterValue | null {
  return tableDraftToFilter(column.field, column.type, draft);
}

/** Reopens a column's popover on the filter it already has. */
export function filterToDraft<T>(column: DuncitColumn<T>, filter: TableFilterValue | undefined): FilterDraft {
  return tableFilterToDraft(column.type, filter);
}

/** A raw filter value as the reader knows it: a formatted date, an option's label. */
function displayValue<T>(column: DuncitColumn<T> | undefined, value: string): string {
  if (column?.type === 'date') return formatDateCell(value);
  if (column?.type === 'enum') {
    return column.options.find((option) => option.value === value)?.label ?? value;
  }
  return value;
}

/** Human label for an active-filter chip. */
export function filterChipLabel<T>(
  columns: ReadonlyArray<DuncitColumn<T>>,
  filter: TableFilterValue,
  t: Translate,
): string {
  const column = columns.find((c) => c.field === filter.field);
  const header = column ? columnHeader(column, t) : filter.field;
  return tableFilterLabel({ header, filter, display: (value) => displayValue(column, value), t });
}
