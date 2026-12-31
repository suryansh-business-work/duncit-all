import type { ComponentProps } from 'react';
import type { MaterialIcons } from '@expo/vector-icons';
import { VENUE_SMART_FLAGS, type VenueDeviceRole, type VenueSmartFlagKey } from '@duncit/utils';

import type { StudioVariant } from '@/studio/variant/studioVariants';

/**
 * A studio app's bottom tabs. The first is named `HomeTab`, like the member
 * app's, so a member screen that sends the user "Home" lands on the dashboard.
 * Orders, POS, Tables and More are Venue Smart's (Venue Studio only); Camera
 * and Device are a paired venue device's own.
 */
export type StudioTabParamList = {
  HomeTab: undefined;
  OrdersTab: undefined;
  PosTab: undefined;
  TablesTab: undefined;
  MoreTab: undefined;
  StudioTab: undefined;
  AccountTab: undefined;
  CameraTab: undefined;
  DeviceTab: undefined;
};

export interface StudioTab {
  name: keyof StudioTabParamList;
  labelKey: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
}

export const STUDIO_TABS: readonly StudioTab[] = [
  { name: 'HomeTab', labelKey: 'studioApp.tabs.dashboard', icon: 'space-dashboard' },
  { name: 'StudioTab', labelKey: 'studioApp.tabs.studio', icon: 'apps' },
  { name: 'AccountTab', labelKey: 'studioApp.tabs.account', icon: 'person-outline' },
];

/** Venue Smart's tabs, each shown only while its feature is on; Home and More always. */
const VENUE_SMART_TABS: readonly (StudioTab & { flag: VenueSmartFlagKey | null })[] = [
  { name: 'HomeTab', labelKey: 'studioApp.tabs.home', icon: 'home', flag: null },
  {
    name: 'OrdersTab',
    labelKey: 'studioApp.tabs.orders',
    icon: 'receipt-long',
    flag: VENUE_SMART_FLAGS.KITCHEN_ORDERS,
  },
  {
    name: 'PosTab',
    labelKey: 'studioApp.tabs.pos',
    icon: 'point-of-sale',
    flag: VENUE_SMART_FLAGS.POS,
  },
  {
    name: 'TablesTab',
    labelKey: 'studioApp.tabs.tables',
    icon: 'table-restaurant',
    flag: VENUE_SMART_FLAGS.TABLES,
  },
  { name: 'MoreTab', labelKey: 'studioApp.tabs.more', icon: 'menu', flag: null },
];

/** Venue Smart's tabs whose feature is on (Home and More always), in order. */
const venueSmartTabsOn = (isOn: (flag: VenueSmartFlagKey) => boolean): StudioTab[] =>
  VENUE_SMART_TABS.filter((tab) => tab.flag === null || isOn(tab.flag)).map(
    ({ flag: _flag, ...tab }) => tab,
  );

/** True when any Venue Smart feature is on, which turns Venue Studio's tabs into Venue Smart's. */
export const venueSmartOn = (isOn: (flag: VenueSmartFlagKey) => boolean): boolean =>
  Object.values(VENUE_SMART_FLAGS).some(isOn);

/** The tabs one app shows, and the routes it keeps without a button (opened from More). */
export interface TabLayout {
  tabs: readonly StudioTab[];
  hidden: readonly (keyof StudioTabParamList)[];
}

/**
 * Gig Jobs has no studio catalogue, so no Studio tab. Venue Studio with any
 * Venue Smart feature on shows Home, the switched-on Orders / POS / Tables and
 * More, with Studio and Account opened from More; with every feature off it
 * stays exactly as before (Dashboard, Studio, Account).
 */
export function tabsFor(
  variant: StudioVariant,
  isOn: (flag: VenueSmartFlagKey) => boolean = () => false,
): TabLayout {
  if (variant.id === 'venue' && venueSmartOn(isOn)) {
    return { tabs: venueSmartTabsOn(isOn), hidden: ['StudioTab', 'AccountTab'] };
  }
  return {
    tabs: variant.mode ? STUDIO_TABS : STUDIO_TABS.filter((tab) => tab.name !== 'StudioTab'),
    hidden: [],
  };
}

/** A paired device's own tabs: the camera screen and "This device". */
const DEVICE_ONLY_TABS: readonly StudioTab[] = [
  { name: 'CameraTab', labelKey: 'studioApp.tabs.camera', icon: 'videocam' },
  { name: 'DeviceTab', labelKey: 'studioApp.tabs.device', icon: 'smartphone' },
];

/**
 * The tabs each job's device shows, the first being the one it opens on: the
 * counter starts on POS, the kitchen on Orders, a camera on its camera screen.
 * Each is a tab its role's powers cover (venueDeviceCan); "This device" follows.
 */
export const DEVICE_ROLE_TABS: Readonly<
  Record<VenueDeviceRole, readonly (keyof StudioTabParamList)[]>
> = {
  MANAGER: ['OrdersTab', 'PosTab', 'TablesTab', 'MoreTab'],
  REGISTER: ['PosTab', 'TablesTab', 'OrdersTab'],
  KITCHEN: ['OrdersTab', 'TablesTab'],
  CAMERA: ['CameraTab'],
  PROCESSOR: ['CameraTab'],
};

/**
 * A paired venue device's tabs: its job's tabs whose Venue Smart feature is
 * on, then "This device". No Home, Studio or Account: those need a signed-in
 * owner. A new job from the owner gives a new layout (StudioTabs restarts).
 */
export function deviceTabsFor(
  role: VenueDeviceRole,
  isOn: (flag: VenueSmartFlagKey) => boolean,
): TabLayout {
  const available = [...venueSmartTabsOn(isOn), ...DEVICE_ONLY_TABS];
  const tabs = [...DEVICE_ROLE_TABS[role], 'DeviceTab' as const].flatMap((name) =>
    available.filter((tab) => tab.name === name),
  );
  return { tabs, hidden: [] };
}
