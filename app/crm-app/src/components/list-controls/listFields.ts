import { readTableField, type TableFilterValue } from '@duncit/utils';

import type { ChoiceOption } from '@/components/ChoiceField';
import type { ListColumn } from '@/features/list-tools';
import type { TableFilterInput, TableQueryInput, TableSortDir } from '@/generated/graphql/graphql';
import type { Translate } from '@/i18n/fallback';

/** What a field holds, and the options an enum must carry — the portal column's `type`. */
export type ListFieldKind =
  | { type: 'text' | 'number' | 'date' | 'boolean' }
  | { type: 'enum'; options: readonly ChoiceOption[] };

/**
 * One column of a portal table as the phone's list offers it: its server name,
 * its heading, and whether the server sorts and filters it.
 */
export type ListField = {
  field: string;
  label: string;
  sortable?: boolean;
  filterable?: boolean;
} & ListFieldKind;

export interface ListSort {
  field: string;
  dir: TableSortDir;
}

/** A list's search, order and filters. No sort means the server's own order. */
export interface ListQuery {
  search: string;
  sort: ListSort | null;
  filters: readonly TableFilterValue[];
}

export const isSortable = (field: ListField) => field.sortable !== false;
export const isFilterable = (field: ListField) => field.filterable !== false;

/** The portal's is_active column: a yes / no filter, the words Active and Inactive in a cell. */
export const activeField = (t: Translate): ListField => ({
  field: 'is_active',
  label: t('shell.common.status'),
  type: 'boolean',
});
export const activeText = (t: Translate, active: boolean) =>
  active ? t('crm.common.active') : t('crm.common.inactive');

/** The same columns as a downloaded file has them; `values` words a cell the row holds raw. */
export const toListColumns = <Row>(
  fields: readonly ListField[],
  values: Readonly<Record<string, (row: Row) => unknown>> = {},
): ListColumn<Row>[] =>
  fields.map(({ field, label }) => ({
    header: label,
    value: values[field] ?? ((row: Row) => readTableField(row, field)),
  }));

const toFilterInput = ({ field, op, value, values }: TableFilterValue): TableFilterInput => ({
  field,
  op,
  ...(value === undefined ? {} : { value }),
  ...(values === undefined ? {} : { values: [...values] }),
});

/** The `TableQueryInput` one page of a list sends; `pinned` are filters the screen itself adds. */
export const toListQueryInput = (
  query: ListQuery,
  page: number,
  pageSize: number,
  pinned: readonly TableFilterValue[] = [],
): TableQueryInput => ({
  search: query.search.trim() || null,
  page,
  page_size: pageSize,
  sort_by: query.sort?.field ?? null,
  sort_dir: query.sort?.dir ?? null,
  filters: [...pinned, ...query.filters].map(toFilterInput),
});
