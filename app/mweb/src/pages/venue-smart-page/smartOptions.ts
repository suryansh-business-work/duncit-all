import { STUDIO_OPTION_LIST, type StudioOptionItem } from '@duncit/utils';

/** The options of the shared Studio catalogue drawn in the Venue Smart frame: the `smart` group, and the plans that open it. */
export type SmartOptionKey = 'plans' | 'smart-live-desk' | 'smart-pos' | 'smart-kitchen' | 'smart-pos-settings' | 'smart-tables' | 'smart-devices' | 'smart-cameras' | 'smart-insights' | 'smart-reputation';

/** POS settings' route: the catalogue's `smart-pos-settings` path, where the counter sends an owner to add a register. */
export const POS_SETTINGS_PATH = '/venues/smart/pos-settings';

/** The venue's plans, where a locked tool leads. */
export const PLANS_PATH = '/venues/plans';

/** A Venue Smart option from the catalogue: its label and icon head the page. A key the catalogue dropped is a programming error. */
export function smartOption(key: SmartOptionKey): StudioOptionItem {
  const found = STUDIO_OPTION_LIST.VENUE.find((option) => option.key === key);
  if (!found) throw new Error(`The Studio catalogue has no Venue Smart option "${key}".`);
  return found;
}
