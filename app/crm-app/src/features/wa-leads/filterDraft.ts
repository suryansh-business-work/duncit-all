/** The advanced filter while it is being edited (`@duncit/utils` crm-wa-view), in this app's words. */
export {
  addWaGroup as addGroup,
  canAddWaGroup as canAddGroup,
  canAddWaRule as canAddRule,
  changeWaGroup as changeGroup,
  fromWaDraft as fromDraft,
  removeWaGroup as removeGroup,
  toWaDraft as toDraft,
  withChangedWaRule as withChangedRule,
  withoutWaRule as withoutRule,
  withWaRule as withRule,
} from '@duncit/utils';
export type {
  WaDraftGroup as DraftGroup,
  WaDraftRule as DraftRule,
  WaFilterDraft as FilterDraft,
} from '@duncit/utils';
