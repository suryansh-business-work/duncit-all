import { formatDate } from '@duncit/datetime';
import {
  waGroupText,
  waRuleText,
  type WaFilterGroup,
  type WaFilterRule,
  type WaLeadFilter,
  type WaRuleWords,
} from '@duncit/utils';

import type { Translate } from '@/i18n/fallback';
import type { LeadFacets } from './types';

const words = (t: Translate, facets: LeadFacets | null): WaRuleWords => ({
  t,
  facets,
  formatDate: (iso) => formatDate(new Date(iso)),
});

/** One rule in words, e.g. "Group is any of Lucknow Foodies". */
export const ruleText = (rule: WaFilterRule, t: Translate, facets: LeadFacets | null): string =>
  waRuleText(rule, words(t, facets));

/** A group in words, e.g. "Any of: City is any of Pune / Has replied is yes". */
export const groupText = (group: WaFilterGroup, t: Translate, facets: LeadFacets | null): string =>
  waGroupText(group, words(t, facets));

/** A whole filter on one line, e.g. "Match all: City is any of Pune / Uses Duncit is no". */
export function filterText(filter: WaLeadFilter, t: Translate, facets: LeadFacets | null): string {
  const lines = [
    ...filter.rules.map((rule) => ruleText(rule, t, facets)),
    ...filter.groups.map((group) => groupText(group, t, facets)),
  ];
  if (lines.length < 2) return lines.join('');
  const joiner = filter.match === 'ANY' ? t('crmWaLeads.filter.any') : t('crmWaLeads.filter.all');
  return `${joiner}: ${lines.join(' / ')}`;
}
