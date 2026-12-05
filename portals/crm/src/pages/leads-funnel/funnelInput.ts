import type { CrmLeadFunnelInput } from '@duncit/gql-types';
import type { DuncitTabItem } from '@duncit/tabs';
import type { Translate } from '@duncit/shell';
import { toIsoDay } from '@duncit/datetime';
import type { CrmLeadEntityType } from '../../api/crm.types';
import type { LeadFunnelFilterValues } from '../../forms/lead-funnel-filters';
import { LEAD_KINDS, LEAD_KIND_LABEL_KEY } from '../../lib/leadKinds';

/** The tab that folds every lead type into one funnel. */
export const ALL_TYPES = 'ALL';
export type FunnelTab = typeof ALL_TYPES | CrmLeadEntityType;

/** All lead types, then one tab per type; the URL's ?selectedtab= names it. */
export const funnelTabs = (t: Translate, testPrefix = 'funnel'): DuncitTabItem<FunnelTab>[] => [
  { value: ALL_TYPES, label: t('crmFunnel.common.allTypes'), testId: `${testPrefix}-tab-${ALL_TYPES}` },
  ...LEAD_KINDS.map((type) => ({ value: type, label: t(LEAD_KIND_LABEL_KEY[type]), testId: `${testPrefix}-tab-${type}` })),
];

/** What crmLeadFunnel and crmLeadFunnelInsights are asked for: only the filters that are set, dates as yyyy-MM-dd. */
export function toFunnelInput(filters: LeadFunnelFilterValues, tab: FunnelTab): CrmLeadFunnelInput {
  const input: CrmLeadFunnelInput = {};
  if (tab !== ALL_TYPES) input.entity_type = tab;
  if (filters.from) input.from = toIsoDay(filters.from);
  if (filters.to) input.to = toIsoDay(filters.to);
  if (filters.lead_source) input.lead_source = filters.lead_source;
  if (filters.city.trim()) input.city = filters.city.trim();
  if (filters.assigned_user_id) input.assigned_user_id = filters.assigned_user_id;
  return input;
}
