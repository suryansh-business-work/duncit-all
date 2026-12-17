import { STUDIO_OPTION_LIST, type StudioOptionItem } from '@duncit/utils';

/** The Venue Smart options of the shared Studio catalogue (group `smart`) that mWeb draws a page for. */
export type SmartOptionKey = 'smart-pos' | 'smart-kitchen' | 'smart-pos-settings' | 'smart-tables' | 'smart-devices' | 'smart-cameras' | 'smart-insights';

/** POS settings' route: the catalogue's `smart-pos-settings` path, where the counter sends an owner to add a register. */
export const POS_SETTINGS_PATH = '/venues/smart/pos-settings';

/** A Venue Smart option from the catalogue: its label and icon head the page. A key the catalogue dropped is a programming error. */
export function smartOption(key: SmartOptionKey): StudioOptionItem {
  const found = STUDIO_OPTION_LIST.VENUE.find((option) => option.key === key);
  if (!found) throw new Error(`The Studio catalogue has no Venue Smart option "${key}".`);
  return found;
}
