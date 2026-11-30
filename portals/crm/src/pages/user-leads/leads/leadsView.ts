import { tableQueryToGql, type TableQueryState } from '@duncit/table';
import type { WaFilterRule, WaLeadFilter } from '@duncit/utils';

/**
 * What the leads table shows beside its own search and column filters: the advanced filter, the
 * quick chips and the open list, and how they become one server query.
 */
export type QuickKey = 'never' | 'replied' | 'notDuncit' | 'duncit' | 'noName' | 'noCampaign' | 'week';

export interface QuickFilter {
  key: QuickKey;
  labelKey: string;
  rule: WaFilterRule;
}

export const QUICK_FILTERS: readonly QuickFilter[] = [
  { key: 'never', labelKey: 'crmWaLeads.quick.never', rule: { field: 'last_sent_at', op: 'is_empty' } },
  { key: 'replied', labelKey: 'crmWaLeads.quick.replied', rule: { field: 'has_replied', op: 'is_true' } },
  { key: 'notDuncit', labelKey: 'crmWaLeads.quick.notDuncit', rule: { field: 'is_duncit_user', op: 'is_false' } },
  { key: 'duncit', labelKey: 'crmWaLeads.quick.duncit', rule: { field: 'is_duncit_user', op: 'is_true' } },
  { key: 'noName', labelKey: 'crmWaLeads.quick.noName', rule: { field: 'name', op: 'is_empty' } },
  { key: 'noCampaign', labelKey: 'crmWaLeads.quick.noCampaign', rule: { field: 'do_not_campaign', op: 'is_true' } },
  { key: 'week', labelKey: 'crmWaLeads.quick.week', rule: { field: 'imported_at', op: 'last_days', value: '7' } },
];

/** Chips that contradict each other: choosing one drops the other. */
const OPPOSITE: Partial<Record<QuickKey, QuickKey>> = { duncit: 'notDuncit', notDuncit: 'duncit' };

export function toggleQuick(keys: readonly QuickKey[], key: QuickKey): QuickKey[] {
  if (keys.includes(key)) return keys.filter((item) => item !== key);
  return [...keys.filter((item) => item !== OPPOSITE[key]), key];
}

export const isQuickKey = (value: unknown): value is QuickKey => QUICK_FILTERS.some((item) => item.key === value);

/**
 * True when the quick chips can be added to a filter. One that matches ANY of several groups has no
 * room for "and also", because the server takes a single level of groups.
 */
export const quickAllowed = (filter: WaLeadFilter | null): boolean => filter?.match !== 'ANY' || filter.groups.length === 0;

/** The advanced filter with the quick chips added, all of which must match. */
export function withQuick(filter: WaLeadFilter | null, keys: readonly QuickKey[]): WaLeadFilter | null {
  const rules = QUICK_FILTERS.filter((item) => keys.includes(item.key)).map((item) => ({ ...item.rule }));
  if (rules.length === 0 || !quickAllowed(filter)) return filter;
  if (!filter) return { match: 'ALL', rules, groups: [] };
  if (filter.match === 'ALL') return { ...filter, rules: [...filter.rules, ...rules] };
  return { match: 'ALL', rules, groups: [{ match: 'ANY', rules: filter.rules }] };
}

export interface LeadsScope {
  advanced: WaLeadFilter | null;
  listId: string;
}

/** The set of leads a view covers, whatever page it is on. */
export function leadsSetQuery(query: TableQueryState, scope: LeadsScope) {
  return {
    search: query.search || null,
    filters: tableQueryToGql(query).query.filters,
    advanced: scope.advanced,
    list_id: scope.listId || null,
  };
}

/** One page of that set. */
export const leadsPageInput = (query: TableQueryState, scope: LeadsScope) => ({
  ...leadsSetQuery(query, scope),
  page: query.page,
  page_size: query.pageSize,
  sort_by: query.sortBy,
  sort_dir: query.sortDir,
});
