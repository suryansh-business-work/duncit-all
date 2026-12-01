import {
  describeWaRule,
  newWaRule,
  WA_FILTER_LIMITS,
  waFilterField,
  waFilterOp,
  type WaFilterFacet,
  type WaFilterGroup,
  type WaFilterRule,
  type WaLeadFilter,
} from './crm-wa-filters';

/**
 * CRM › WhatsApp Leads, what a screen does with a filter: edit it as a draft, add the quick chips,
 * say it in words, and whether a person may be written to. Shared by the CRM portal and the Duncit
 * CRM app, so both build the same query and show the same sentence.
 */

// --- a filter while it is being edited ------------------------------------

/** Every rule and group carries an id, so a list on screen keeps its inputs when one is removed. */
export interface WaDraftRule extends WaFilterRule {
  id: string;
}
export interface WaDraftGroup {
  id: string;
  match: 'ALL' | 'ANY';
  rules: WaDraftRule[];
}
/** The root is the filter itself, the rest are the groups inside it. */
export interface WaFilterDraft {
  root: WaDraftGroup;
  groups: WaDraftGroup[];
}

let lastId = 0;
const nextId = (): string => {
  lastId += 1;
  return `wa-filter-${lastId}`;
};

const draftRule = (rule: WaFilterRule): WaDraftRule => ({ ...rule, id: nextId() });
const draftGroup = (group: WaFilterGroup): WaDraftGroup => ({ id: nextId(), match: group.match, rules: group.rules.map(draftRule) });

/** An editable copy of a filter; one empty rule when there is nothing yet, so the first pick is one step away. */
export function toWaDraft(filter: WaLeadFilter | null): WaFilterDraft {
  if (!filter) return { root: draftGroup({ match: 'ALL', rules: [newWaRule()] }), groups: [] };
  return { root: draftGroup(filter), groups: filter.groups.map(draftGroup) };
}

const plainRule = ({ field, op, value, values }: WaDraftRule): WaFilterRule => ({ field, op, value: value ?? null, values: values ?? null });
const plainGroup = (group: WaDraftGroup): WaFilterGroup => ({ match: group.match, rules: group.rules.map(plainRule) });

export const fromWaDraft = (draft: WaFilterDraft): WaLeadFilter => ({ ...plainGroup(draft.root), groups: draft.groups.map(plainGroup) });

const ruleTotal = (draft: WaFilterDraft): number => [draft.root, ...draft.groups].reduce((sum, group) => sum + group.rules.length, 0);

export const canAddWaRule = (draft: WaFilterDraft): boolean => ruleTotal(draft) < WA_FILTER_LIMITS.rules;
export const canAddWaGroup = (draft: WaFilterDraft): boolean => canAddWaRule(draft) && draft.groups.length < WA_FILTER_LIMITS.groups;

/** One group with a new rule, with a changed rule, or without one. */
export const withWaRule = (group: WaDraftGroup): WaDraftGroup => ({ ...group, rules: [...group.rules, draftRule(newWaRule())] });
export const withChangedWaRule = (group: WaDraftGroup, rule: WaDraftRule): WaDraftGroup => ({
  ...group,
  rules: group.rules.map((item) => (item.id === rule.id ? rule : item)),
});
export const withoutWaRule = (group: WaDraftGroup, ruleId: string): WaDraftGroup => ({
  ...group,
  rules: group.rules.filter((item) => item.id !== ruleId),
});

/** The same draft with one of its groups changed. */
export function changeWaGroup(draft: WaFilterDraft, groupId: string, change: (group: WaDraftGroup) => WaDraftGroup): WaFilterDraft {
  const apply = (group: WaDraftGroup) => (group.id === groupId ? change(group) : group);
  return { root: apply(draft.root), groups: draft.groups.map(apply) };
}

export const addWaGroup = (draft: WaFilterDraft): WaFilterDraft => ({
  ...draft,
  groups: [...draft.groups, draftGroup({ match: 'ANY', rules: [newWaRule()] })],
});
export const removeWaGroup = (draft: WaFilterDraft, groupId: string): WaFilterDraft => ({
  ...draft,
  groups: draft.groups.filter((group) => group.id !== groupId),
});

// --- quick chips ----------------------------------------------------------

export type WaQuickKey = 'never' | 'replied' | 'notDuncit' | 'duncit' | 'noName' | 'noCampaign' | 'week';

export interface WaQuickFilter {
  key: WaQuickKey;
  labelKey: string;
  rule: WaFilterRule;
}

export const WA_QUICK_FILTERS: readonly WaQuickFilter[] = [
  { key: 'never', labelKey: 'crmWaLeads.quick.never', rule: { field: 'last_sent_at', op: 'is_empty' } },
  { key: 'replied', labelKey: 'crmWaLeads.quick.replied', rule: { field: 'has_replied', op: 'is_true' } },
  { key: 'notDuncit', labelKey: 'crmWaLeads.quick.notDuncit', rule: { field: 'is_duncit_user', op: 'is_false' } },
  { key: 'duncit', labelKey: 'crmWaLeads.quick.duncit', rule: { field: 'is_duncit_user', op: 'is_true' } },
  { key: 'noName', labelKey: 'crmWaLeads.quick.noName', rule: { field: 'name', op: 'is_empty' } },
  { key: 'noCampaign', labelKey: 'crmWaLeads.quick.noCampaign', rule: { field: 'do_not_campaign', op: 'is_true' } },
  { key: 'week', labelKey: 'crmWaLeads.quick.week', rule: { field: 'imported_at', op: 'last_days', value: '7' } },
];

/** Chips that contradict each other: choosing one drops the other. */
const OPPOSITE: Partial<Record<WaQuickKey, WaQuickKey>> = { duncit: 'notDuncit', notDuncit: 'duncit' };

export function toggleWaQuick(keys: readonly WaQuickKey[], key: WaQuickKey): WaQuickKey[] {
  if (keys.includes(key)) return keys.filter((item) => item !== key);
  return [...keys.filter((item) => item !== OPPOSITE[key]), key];
}

export const isWaQuickKey = (value: unknown): value is WaQuickKey => WA_QUICK_FILTERS.some((item) => item.key === value);

/**
 * True when the quick chips can be added to a filter. One that matches ANY of several groups has no
 * room for "and also", because the server takes a single level of groups.
 */
export const waQuickAllowed = (filter: WaLeadFilter | null): boolean => filter?.match !== 'ANY' || filter.groups.length === 0;

/** The advanced filter with the quick chips added, all of which must match. */
export function withWaQuick(filter: WaLeadFilter | null, keys: readonly WaQuickKey[]): WaLeadFilter | null {
  const rules = WA_QUICK_FILTERS.filter((item) => keys.includes(item.key)).map((item) => ({ ...item.rule }));
  if (rules.length === 0 || !waQuickAllowed(filter)) return filter;
  if (!filter) return { match: 'ALL', rules, groups: [] };
  if (filter.match === 'ALL') return { ...filter, rules: [...filter.rules, ...rules] };
  return { match: 'ALL', rules, groups: [{ match: 'ANY', rules: filter.rules }] };
}

// --- a filter in words ----------------------------------------------------

type Translate = (key: string, options?: { vars?: Record<string, string | number> }) => string;
export type WaFacetLabels = Partial<Record<WaFilterFacet, readonly { value: string; label: string }[]>>;

/** How a rule is said: the translator, the facet labels (a group's name for its id) and the app's date format. */
export interface WaRuleWords {
  t: Translate;
  facets: WaFacetLabels | null;
  formatDate: (iso: string) => string;
}

function shownValue(rule: WaFilterRule, words: WaRuleWords): (value: string) => string {
  const field = waFilterField(rule.field);
  const input = field ? waFilterOp(field.kind, rule.op)?.input : undefined;
  if (field?.kind === 'date' && input !== 'days') {
    return (value) => (Number.isNaN(new Date(value).getTime()) ? value : words.formatDate(value));
  }
  const options = (field?.facet && words.facets?.[field.facet]) || [];
  return (value) => options.find((option) => option.value === value)?.label ?? value;
}

/** One rule in words, e.g. "Group is any of Lucknow Foodies". */
export function waRuleText(rule: WaFilterRule, words: WaRuleWords): string {
  const shown = shownValue(rule, words);
  return describeWaRule(
    { ...rule, value: rule.value ? shown(rule.value) : rule.value, values: rule.values?.map(shown) ?? null },
    words.t,
  );
}

/** A group in words, e.g. "Any of: City is any of Pune / Has replied is yes". */
export function waGroupText(group: WaFilterGroup, words: WaRuleWords): string {
  const rules = group.rules.map((rule) => waRuleText(rule, words)).join(' / ');
  return group.match === 'ANY' ? words.t('crmWaLeads.filter.anyOf', { vars: { rules } }) : words.t('crmWaLeads.filter.allOf', { vars: { rules } });
}

// --- a lead ---------------------------------------------------------------

const at = (iso: string | null | undefined): number => (iso ? new Date(iso).getTime() : 0);

/** True while a person who asked not to be messaged has not written again since. Only their own message lifts it. */
export const isWaOptedOut = (lead: { opted_out_at?: string | null; last_received_at?: string | null }): boolean =>
  Boolean(lead.opted_out_at) && at(lead.last_received_at) <= at(lead.opted_out_at);
