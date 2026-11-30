import { formatDate } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { describeWaRule, waFilterField, waFilterOp, type WaFilterGroup, type WaFilterRule } from '@duncit/utils';
import type { LeadFacets } from '../waLeads.gql';

/** A rule's value as a person reads it: a group's name for its id, a date for a moment. */
function shownValue(rule: WaFilterRule, facets: LeadFacets | null) {
  const field = waFilterField(rule.field);
  const input = field ? waFilterOp(field.kind, rule.op)?.input : undefined;
  const options = field?.facet ? (facets?.[field.facet] ?? []) : [];
  return (value: string): string => {
    if (field?.kind === 'date' && input !== 'days') return formatDate(value);
    return options.find((option) => option.value === value)?.label ?? value;
  };
}

/** One rule in words, e.g. "Group is any of Lucknow Foodies". */
export function ruleText(rule: WaFilterRule, t: Translate, facets: LeadFacets | null): string {
  const shown = shownValue(rule, facets);
  return describeWaRule(
    { ...rule, value: rule.value ? shown(rule.value) : rule.value, values: rule.values?.map(shown) ?? null },
    t,
  );
}

/** A group in words, e.g. "Any of: City is any of Pune / Has replied is yes". */
export function groupText(group: WaFilterGroup, t: Translate, facets: LeadFacets | null): string {
  const rules = group.rules.map((rule) => ruleText(rule, t, facets)).join(' / ');
  return group.match === 'ANY'
    ? t('crmWaLeads.filter.anyOf', { vars: { rules } })
    : t('crmWaLeads.filter.allOf', { vars: { rules } });
}
