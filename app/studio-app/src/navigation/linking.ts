import type { LinkingOptions, PathConfigMap } from '@react-navigation/native';
import { STUDIO_OPTION_LIST, STUDIO_SHARED_SECTIONS, type StudioOptionItem } from '@duncit/utils';

import type { StudioVariant } from '@studio/variant/studioVariants';
import { PAIR_DEVICE_PATH } from '@studio/venueSmart/device/routes';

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

const TAB_PATHS = {
  HomeTab: '',
  StudioTab: 'studio',
  AccountTab: 'account',
  OrdersTab: 'orders',
  PosTab: 'pos',
  TablesTab: 'tables',
  MoreTab: 'more',
  // A paired device's own tabs; never linked (a link cannot make a phone a device).
  CameraTab: 'camera',
  DeviceTab: 'device',
} as const;

/** Venue Smart's tabs exist only while their features are on, so Venue Studio links all of them; an off one is not opened. */
const VENUE_SMART_PATHS = ['OrdersTab', 'PosTab', 'TablesTab', 'MoreTab'] as const;

/**
 * One app's deep links, under its own scheme (app.config.js `scheme`). Venue
 * Studio also opens the pairing screen from a pairing QR
 * (`duncitvenue://pair?code=XXXXXX`, the code arriving as its param).
 */
export function linkingFor(variant: StudioVariant): LinkingOptions<StudioStackParamList> {
  const names = [
    ...tabsFor(variant).tabs.map((tab) => tab.name),
    ...(variant.id === 'venue' ? VENUE_SMART_PATHS : []),
  ];
  const tabs = Object.fromEntries(names.map((name) => [name, TAB_PATHS[name]]));
  return {
    prefixes: [variant.linkPrefix],
    config: {
      screens: {
        Home: { screens: tabs },
        ...studioLinkScreens(linkOptionsOf(variant)),
        ...(variant.id === 'venue' ? { PairDevice: PAIR_DEVICE_PATH } : {}),
      },
    },
  };
}
