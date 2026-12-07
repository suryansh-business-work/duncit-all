import type { LinkingOptions, PathConfigMap } from '@react-navigation/native';
import { STUDIO_OPTION_LIST, type StudioOptionItem } from '@duncit/utils';

import type { VenueStackParamList } from './VenueStackParamList';

/** Venue Studio's own URL scheme (app.json `scheme`). */
export const VENUE_LINK_PREFIX = 'duncitvenue://';

/**
 * Each venue Studio option at the path the shared catalogue gives it — the
 * same path mWeb serves it on — so `duncitvenue://venues/food-orders` opens
 * the Food Orders screen. Taken from the catalogue, never listed here.
 */
export function studioLinkScreens(
  options: readonly StudioOptionItem[] = STUDIO_OPTION_LIST.VENUE,
): PathConfigMap<VenueStackParamList> {
  const screens: Record<string, string> = {};
  // An option with no app screen opens the Partner console instead: no link.
  for (const { route, path } of options) {
    if (route && path) screens[route] = path.replace(/^\//, '');
  }
  return screens as PathConfigMap<VenueStackParamList>;
}

export const linking: LinkingOptions<VenueStackParamList> = {
  prefixes: [VENUE_LINK_PREFIX],
  config: {
    screens: {
      Home: { screens: { HomeTab: '', StudioTab: 'studio', AccountTab: 'account' } },
      ...studioLinkScreens(),
    },
  },
};
