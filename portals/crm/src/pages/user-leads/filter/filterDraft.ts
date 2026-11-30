import { newWaRule, WA_FILTER_LIMITS, type WaFilterGroup, type WaFilterRule, type WaLeadFilter } from '@duncit/utils';

/**
 * The advanced filter while it is being edited: every rule and group carries an id, so a list on
 * screen keeps its inputs when one is removed. The first group is the filter itself, the rest are
 * the groups inside it.
 */
export interface DraftRule extends WaFilterRule {
  id: string;
}
export interface DraftGroup {
  id: string;
  match: 'ALL' | 'ANY';
  rules: DraftRule[];
}
export interface FilterDraft {
  root: DraftGroup;
  groups: DraftGroup[];
}

let lastId = 0;
const nextId = (): string => {
  lastId += 1;
  return `wa-filter-${lastId}`;
};

const draftRule = (rule: WaFilterRule): DraftRule => ({ ...rule, id: nextId() });
const draftGroup = (group: WaFilterGroup): DraftGroup => ({ id: nextId(), match: group.match, rules: group.rules.map(draftRule) });

/** An editable copy of a filter; one empty rule when there is nothing yet, so the first pick is one click away. */
export function toDraft(filter: WaLeadFilter | null): FilterDraft {
  if (!filter) return { root: draftGroup({ match: 'ALL', rules: [newWaRule()] }), groups: [] };
  return { root: draftGroup(filter), groups: filter.groups.map(draftGroup) };
}

const plainRule = (rule: DraftRule): WaFilterRule => ({ field: rule.field, op: rule.op, value: rule.value ?? null, values: rule.values ?? null });
const plainGroup = (group: DraftGroup): WaFilterGroup => ({ match: group.match, rules: group.rules.map(plainRule) });

export const fromDraft = (draft: FilterDraft): WaLeadFilter => ({ ...plainGroup(draft.root), groups: draft.groups.map(plainGroup) });

const allGroups = (draft: FilterDraft): DraftGroup[] => [draft.root, ...draft.groups];
const ruleTotal = (draft: FilterDraft): number => allGroups(draft).reduce((sum, group) => sum + group.rules.length, 0);

export const canAddRule = (draft: FilterDraft): boolean => ruleTotal(draft) < WA_FILTER_LIMITS.rules;
export const canAddGroup = (draft: FilterDraft): boolean => canAddRule(draft) && draft.groups.length < WA_FILTER_LIMITS.groups;

const changeGroup = (draft: FilterDraft, groupId: string, change: (group: DraftGroup) => DraftGroup): FilterDraft => {
  const apply = (group: DraftGroup) => (group.id === groupId ? change(group) : group);
  return { root: apply(draft.root), groups: draft.groups.map(apply) };
};

export const setMatch = (draft: FilterDraft, groupId: string, match: 'ALL' | 'ANY'): FilterDraft =>
  changeGroup(draft, groupId, (group) => ({ ...group, match }));

export const addRule = (draft: FilterDraft, groupId: string): FilterDraft =>
  changeGroup(draft, groupId, (group) => ({ ...group, rules: [...group.rules, draftRule(newWaRule())] }));

export const changeRule = (draft: FilterDraft, groupId: string, rule: DraftRule): FilterDraft =>
  changeGroup(draft, groupId, (group) => ({ ...group, rules: group.rules.map((item) => (item.id === rule.id ? rule : item)) }));

export const removeRule = (draft: FilterDraft, groupId: string, ruleId: string): FilterDraft =>
  changeGroup(draft, groupId, (group) => ({ ...group, rules: group.rules.filter((item) => item.id !== ruleId) }));

export const addGroup = (draft: FilterDraft): FilterDraft => ({
  ...draft,
  groups: [...draft.groups, draftGroup({ match: 'ANY', rules: [newWaRule()] })],
});

export const removeGroup = (draft: FilterDraft, groupId: string): FilterDraft => ({
  ...draft,
  groups: draft.groups.filter((group) => group.id !== groupId),
});
