/**
 * Choose features: the switches a venue owner keeps their own Venue Studio menu
 * with. One rule for the Partners console, mWeb and the native apps — which
 * options can be switched off, which always show, and what a switched-off
 * option does to the menu and the Studio search. Framework-free.
 */
import { studioMenuSections, studioOptionFlagKey, studioOptionsFor, type StudioFlagState } from './studio-options';
import { STUDIO_OPTION_LIST } from './studio-catalogue';
import type { StudioMenuSection, StudioOptionItem } from './studio-options.types';
import { planForFlag, type VenuePlanKey } from './venue-plans';

/** The page itself never lists itself. */
const FEATURES_KEY = 'features';

/**
 * The options an owner switched off, as the flags `studioOptionsFor` and the
 * Studio search already read: add them to the server's own. An option that must
 * always show is never among them, whatever the server answers.
 */
export function hiddenVenueFlags(hidden: readonly string[]): StudioFlagState[] {
  const off = new Set(hidden);
  return STUDIO_OPTION_LIST.VENUE.filter((option) => option.optional && off.has(option.key)).map((option) => ({
    key: studioOptionFlagKey('VENUE', option.key),
    enabled: false,
  }));
}

/** One switch on Choose features. */
export interface VenueFeatureRow {
  item: StudioOptionItem;
  shown: boolean;
  /** Always on: its switch is drawn on and cannot be moved. */
  always: boolean;
  /** The cheapest plan that has it; null when it comes with every plan. */
  plan: VenuePlanKey | null;
}

export interface VenueFeatureSection extends Pick<StudioMenuSection, 'key' | 'labelKey'> {
  rows: VenueFeatureRow[];
}

/**
 * Every option this venue owner has today, under the menu's own groups. What
 * Duncit has not switched on yet is left out: there is nothing to choose.
 */
export function venueFeatureSections(
  roles: readonly string[],
  options: Parameters<typeof studioOptionsFor>[2],
  hidden: readonly string[],
): VenueFeatureSection[] {
  const off = new Set(hidden);
  const items = studioOptionsFor('VENUE', roles, options).filter((item) => item.key !== FEATURES_KEY);
  return studioMenuSections('VENUE', items).map(({ key, labelKey, items: rows }) => ({
    key,
    labelKey,
    rows: rows.map((item) => {
      const always = !item.optional;
      return { item, always, shown: always || !off.has(item.key), plan: planForFlag(item.featureFlags?.[0] ?? '') };
    }),
  }));
}
