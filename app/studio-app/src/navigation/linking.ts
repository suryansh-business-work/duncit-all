import type { LinkingOptions, PathConfigMap } from '@react-navigation/native';
import { STUDIO_OPTION_LIST, STUDIO_SHARED_SECTIONS, type StudioOptionItem } from '@duncit/utils';

import type { StudioVariant } from '@studio/variant/studioVariants';

import type { StudioStackParamList } from './StudioStackParamList';
import { tabsFor } from './tabs';

/** The options an app links to: its studio's catalogue, or Gig Jobs' own pages. */
export function linkOptionsOf(variant: StudioVariant): readonly StudioOptionItem[] {
  if (variant.mode) return STUDIO_OPTION_LIST[variant.mode];
  return STUDIO_SHARED_SECTIONS.filter((section) => section.key === 'gigs').flatMap(
    (section) => section.items,
  );
}

/**
 * Each option at the path the shared catalogue gives it — the same path mWeb
 * serves it on — so `duncitvenue://venues/food-orders` opens the Food Orders
 * screen. Taken from the catalogue, never listed here.
 */
export function studioLinkScreens(
  options: readonly StudioOptionItem[],
): PathConfigMap<StudioStackParamList> {
  const screens: Record<string, string> = {};
  // An option with no app screen opens the Partner console instead: no link.
  for (const { route, path } of options) {
    if (route && path) screens[route] = path.replace(/^\//, '');
  }
  return screens as PathConfigMap<StudioStackParamList>;
}

const TAB_PATHS = { HomeTab: '', StudioTab: 'studio', AccountTab: 'account' } as const;

/** One app's deep links, under its own scheme (app.config.js `scheme`). */
export function linkingFor(variant: StudioVariant): LinkingOptions<StudioStackParamList> {
  const tabs = Object.fromEntries(tabsFor(variant).map((tab) => [tab.name, TAB_PATHS[tab.name]]));
  return {
    prefixes: [variant.linkPrefix],
    config: {
      screens: {
        Home: { screens: tabs },
        ...studioLinkScreens(linkOptionsOf(variant)),
      },
    },
  };
}
