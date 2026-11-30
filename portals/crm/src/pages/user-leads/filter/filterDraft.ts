import { changeWaGroup, withChangedWaRule, withoutWaRule, withWaRule, type WaDraftRule, type WaFilterDraft } from '@duncit/utils';

/** The advanced filter while it is being edited (`@duncit/utils` crm-wa-view), in this screen's words. */
export {
  addWaGroup as addGroup,
  canAddWaGroup as canAddGroup,
  canAddWaRule as canAddRule,
  fromWaDraft as fromDraft,
  removeWaGroup as removeGroup,
  toWaDraft as toDraft,
} from '@duncit/utils';
export type { WaDraftGroup as DraftGroup, WaDraftRule as DraftRule, WaFilterDraft as FilterDraft } from '@duncit/utils';

export const setMatch = (draft: WaFilterDraft, groupId: string, match: 'ALL' | 'ANY'): WaFilterDraft =>
  changeWaGroup(draft, groupId, (group) => ({ ...group, match }));

export const addRule = (draft: WaFilterDraft, groupId: string): WaFilterDraft => changeWaGroup(draft, groupId, withWaRule);

export const changeRule = (draft: WaFilterDraft, groupId: string, rule: WaDraftRule): WaFilterDraft =>
  changeWaGroup(draft, groupId, (group) => withChangedWaRule(group, rule));

export const removeRule = (draft: WaFilterDraft, groupId: string, ruleId: string): WaFilterDraft =>
  changeWaGroup(draft, groupId, (group) => withoutWaRule(group, ruleId));
