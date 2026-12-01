import type { TableQueryInput, TableSortDir } from '@/generated/graphql/graphql';
import { toTableFilters, type LeadListFilters } from './filterFields';
import type { LeadListKind } from './listKinds';

export interface LeadListSort {
  field: string;
  dir: TableSortDir;
}

/** The portal's default orders: next follow-up first, or nearest first while a nearby search is on. */
export const FOLLOW_UP_FIRST: LeadListSort = { field: 'next_follow_up_date', dir: 'asc' };
export const NEAREST_FIRST: LeadListSort = { field: 'distance_km', dir: 'asc' };

/** The order a listing opens in, with or without a nearby search. */
export const defaultSort = (nearby: boolean): LeadListSort =>
  nearby ? NEAREST_FIRST : FOLLOW_UP_FIRST;

/** The `query` variable of a `*LeadsTable` read for one page. */
export function toTableQuery(
  input: {
    search: string;
    filters: LeadListFilters;
    sort: LeadListSort;
    kind: LeadListKind;
    nearby: boolean;
  },
  page: number,
  pageSize: number,
): TableQueryInput {
  return {
    search: input.search.trim() || null,
    page,
    page_size: pageSize,
    sort_by: input.sort.field,
    sort_dir: input.sort.dir,
    filters: toTableFilters(input.filters, input.kind, input.nearby),
  };
}

/** One sortable field of a listing: its server name and the key of its label. */
export interface LeadSortField {
  field: string;
  labelKey: string;
}

/** The fields a listing sorts by — the portal table's sortable columns, as the server allowlists them. */
export function sortFieldsFor(kind: LeadListKind, nearby: boolean): LeadSortField[] {
  const fields: LeadSortField[] = [
    { field: 'next_follow_up_date', labelKey: 'crm.leadList.followUp' },
    { field: kind.nameField, labelKey: kind.copy.nameHeader },
    { field: 'created_at', labelKey: 'shell.common.created' },
    { field: 'quality_score', labelKey: 'crm.leadQuality.columnHeader' },
    { field: 'lead_status', labelKey: 'shell.common.status' },
    { field: 'priority', labelKey: 'crm.common.priority' },
    { field: 'super_category_id', labelKey: 'crm.common.superCategory' },
    { field: 'city', labelKey: 'crm.common.city' },
    { field: 'email', labelKey: 'shell.common.email' },
    { field: 'assigned_to', labelKey: 'crm.forms.assignedTo' },
  ];
  if (kind.extraField && kind.copy.extraHeader) {
    fields.push({ field: kind.extraField, labelKey: kind.copy.extraHeader });
  }
  if (nearby) fields.unshift({ field: 'distance_km', labelKey: 'crm.nearby.distance' });
  return fields;
}

/** The order a read uses: nearest-first only means something while a nearby search is on. */
export function effectiveSort(sort: LeadListSort, nearby: boolean): LeadListSort {
  if (nearby || sort.field !== NEAREST_FIRST.field) return sort;
  return FOLLOW_UP_FIRST;
}
