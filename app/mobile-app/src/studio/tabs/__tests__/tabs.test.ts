import {
  VENUE_DEVICE_ROLES,
  VENUE_SMART_FLAGS,
  venueDeviceCan,
  type VenueDevicePower,
  type VenueSmartFlagKey,
} from '@duncit/utils';

import { STUDIO_VARIANTS } from '@/studio/variant/studioVariants';

import {
  DEVICE_ROLE_TABS,
  deviceTabsFor,
  tabsFor,
  venueSmartOn,
  type StudioTabParamList,
} from '../tabs';

const onlyOn =
  (...flags: VenueSmartFlagKey[]) =>
  (flag: VenueSmartFlagKey) =>
    flags.includes(flag);
const names = (layout: ReturnType<typeof tabsFor>) => layout.tabs.map((tab) => tab.name);

describe('tabsFor', () => {
  it('keeps Venue Studio exactly as before while every Venue Smart feature is off', () => {
    expect(names(tabsFor(STUDIO_VARIANTS.venue))).toEqual(['HomeTab', 'StudioTab', 'AccountTab']);
    expect(tabsFor(STUDIO_VARIANTS.venue, onlyOn()).hidden).toEqual([]);
  });

  it('shows Home, the switched-on feature tabs and More, holding Studio and Account behind More', () => {
    const layout = tabsFor(STUDIO_VARIANTS.venue, onlyOn(VENUE_SMART_FLAGS.POS));
    expect(names(layout)).toEqual(['HomeTab', 'PosTab', 'MoreTab']);
    expect(layout.hidden).toEqual(['StudioTab', 'AccountTab']);
    expect(layout.tabs.map((tab) => tab.labelKey)).toEqual([
      'studioApp.tabs.home',
      'studioApp.tabs.pos',
      'studioApp.tabs.more',
    ]);
    expect(layout.tabs.every((tab) => !('flag' in tab))).toBe(true);
  });

  it('shows all five tabs when orders, POS and tables are on', () => {
    const all = onlyOn(
      VENUE_SMART_FLAGS.KITCHEN_ORDERS,
      VENUE_SMART_FLAGS.POS,
      VENUE_SMART_FLAGS.TABLES,
    );
    expect(names(tabsFor(STUDIO_VARIANTS.venue, all))).toEqual([
      'HomeTab',
      'OrdersTab',
      'PosTab',
      'TablesTab',
      'MoreTab',
    ]);
  });

  it('switches to Home and More alone when only a setting feature such as cameras is on', () => {
    expect(names(tabsFor(STUDIO_VARIANTS.venue, onlyOn(VENUE_SMART_FLAGS.PHONE_CAMERAS)))).toEqual([
      'HomeTab',
      'MoreTab',
    ]);
  });

  it('never gives the other studio apps Venue Smart tabs, and leaves Studio out of Gig Jobs', () => {
    const everything = () => true;
    expect(names(tabsFor(STUDIO_VARIANTS.host, everything))).toEqual([
      'HomeTab',
      'StudioTab',
      'AccountTab',
    ]);
    expect(names(tabsFor(STUDIO_VARIANTS.gig, everything))).toEqual(['HomeTab', 'AccountTab']);
  });
});

describe('venueSmartOn', () => {
  it('is true when any one Venue Smart flag is on', () => {
    expect(venueSmartOn(onlyOn())).toBe(false);
    expect(venueSmartOn(onlyOn(VENUE_SMART_FLAGS.REPORTS))).toBe(true);
  });
});

describe('deviceTabsFor', () => {
  const allOn = () => true;
  const { KITCHEN_ORDERS, POS, TABLES } = VENUE_SMART_FLAGS;

  it.each([
    ['MANAGER', ['OrdersTab', 'PosTab', 'TablesTab', 'MoreTab', 'DeviceTab']],
    ['REGISTER', ['PosTab', 'TablesTab', 'OrdersTab', 'DeviceTab']],
    ['KITCHEN', ['OrdersTab', 'TablesTab', 'DeviceTab']],
    ['CAMERA', ['CameraTab', 'DeviceTab']],
    ['PROCESSOR', ['CameraTab', 'DeviceTab']],
  ] as const)('gives a %s device its job tabs, then This device', (role, tabs) => {
    const layout = deviceTabsFor(role, allOn);
    expect(names(layout)).toEqual(tabs);
    expect(layout.hidden).toEqual([]);
  });

  it('drops a job tab whose feature is off, and never offers Home, Studio or Account', () => {
    expect(names(deviceTabsFor('REGISTER', onlyOn(POS)))).toEqual(['PosTab', 'DeviceTab']);
    expect(names(deviceTabsFor('KITCHEN', onlyOn(KITCHEN_ORDERS)))).toEqual([
      'OrdersTab',
      'DeviceTab',
    ]);
    expect(names(deviceTabsFor('KITCHEN', onlyOn(TABLES)))).toEqual(['TablesTab', 'DeviceTab']);
    expect(names(deviceTabsFor('MANAGER', onlyOn()))).toEqual(['MoreTab', 'DeviceTab']);
  });

  it('labels the device tabs from the copy bundle', () => {
    const labels = deviceTabsFor('CAMERA', allOn).tabs.map((tab) => tab.labelKey);
    expect(labels).toEqual(['studioApp.tabs.camera', 'studioApp.tabs.device']);
  });

  it('only gives a job the tabs its powers cover', () => {
    const needs: Partial<Record<keyof StudioTabParamList, VenueDevicePower>> = {
      OrdersTab: 'VIEW_ORDERS',
      PosTab: 'BILLING',
      TablesTab: 'VIEW_TABLES',
      MoreTab: 'MANAGE_DEVICES',
      CameraTab: 'CAMERA_REPORT',
    };
    for (const role of VENUE_DEVICE_ROLES) {
      for (const tab of DEVICE_ROLE_TABS[role]) {
        const power = needs[tab];
        expect(power && venueDeviceCan(role, power)).toBe(true);
      }
    }
  });
});
