import type { ComponentType } from 'react';
import { screen } from '@testing-library/react-native';
import { STUDIO_OPTION_LIST, VENUE_SMART_FLAGS } from '@duncit/utils';

import { renderWithProviders } from '@/utils/test-utils';

import { CamerasScreen } from '../cameras/CamerasScreen';
import { DevicesScreen } from '../devices/DevicesScreen';
import { InsightsScreen } from '../insights/InsightsScreen';
import { LiveDeskScreen } from '../live-desk/LiveDeskScreen';
import { LIVE_DESK_SCREENS } from '../live-desk/routes';
import { PosSettingsScreen } from '../pos/PosSettingsScreen';
import { ReputationScreen } from '../reputation/ReputationScreen';
import {
  VenueSmartFloorScreen,
  VenueSmartKitchenScreen,
  VenueSmartPosScreen,
} from '../shared/VenueSmartEntryScreens';
import { withVenuePick } from '../shared/VenuePick';
import {
  MEMBER_VENUE_SMART_SCREENS,
  PLAN_VENUE_SMART_SCREENS,
  VENUE_SMART_ENTRY_ROUTES,
  VENUE_SMART_SCREENS,
} from '../routes';
import { VENUE_SMART_PATHS } from '../paths';
import { CAMERAS_SCREENS } from '../cameras/routes';
import { DEVICES_SCREENS } from '../devices/routes';
import { INSIGHTS_SCREENS } from '../insights/routes';
import { ORDERS_SCREENS } from '../orders/routes';
import { PLANS_SCREENS } from '../plans/routes';
import { VenuePlansScreen } from '../plans/VenuePlansScreen';
import { POS_SCREENS } from '../pos/routes';
import { REPUTATION_SCREENS } from '../reputation/routes';
import { TABLES_SCREENS } from '../tables/routes';

let mockFlags: { key: string; enabled: boolean }[] | undefined;
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
jest.mock('@/services/graphql.client', () => ({
  // Every content load stays pending: these tests are about the frames.
  graphqlRequest: () => new Promise(() => undefined),
}));

const VENUE = { id: 'v1', venue_name: 'Cafe Blue', city: 'Lucknow' };
let mockVenues: Record<string, unknown> = {};
jest.mock('@/hooks/useMyVenues', () => ({ useMyVenues: () => mockVenues }));

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    navigate: jest.fn(),
    goBack: jest.fn(),
    canGoBack: () => true,
    addListener: () => () => undefined,
  }),
  useIsFocused: () => true,
}));

const on = (...keys: string[]) => keys.map((key) => ({ key, enabled: true }));

beforeEach(() => {
  mockFlags = undefined;
  mockVenues = {
    venues: [VENUE],
    venue: VENUE,
    venueId: VENUE.id,
    selectVenue: jest.fn(),
    isLoading: false,
    error: null,
  };
});

/** The Studio catalogue's Venue Smart options, as the Duncit app opens them. */
const ENTRY_SCREENS: readonly [string, ComponentType, string, string][] = [
  [
    'Kitchen orders',
    VenueSmartKitchenScreen,
    VENUE_SMART_FLAGS.KITCHEN_ORDERS,
    'venue-smart-orders-screen',
  ],
  ['POS counter', VenueSmartPosScreen, VENUE_SMART_FLAGS.POS, 'venue-smart-pos-screen'],
  ['Tables', VenueSmartFloorScreen, VENUE_SMART_FLAGS.TABLES, 'venue-smart-tables-screen'],
  ['Phones and tablets', DevicesScreen, VENUE_SMART_FLAGS.DEVICES, 'venue-smart-devices-screen'],
  ['Cameras', CamerasScreen, VENUE_SMART_FLAGS.PHONE_CAMERAS, 'venue-smart-cameras-screen'],
  ['Live Desk', LiveDeskScreen, VENUE_SMART_FLAGS.TABLES, 'venue-smart-live-desk-screen'],
  ['Reports', InsightsScreen, VENUE_SMART_FLAGS.REPORTS, 'venue-smart-insights-screen'],
  [
    'Reviews & ratings',
    ReputationScreen,
    VENUE_SMART_FLAGS.REPUTATION,
    'venue-smart-reputation-screen',
  ],
  ['POS settings', PosSettingsScreen, VENUE_SMART_FLAGS.POS, 'venue-smart-pos-settings-screen'],
];

describe.each(ENTRY_SCREENS)('%s', (_name, Screen, flag, testID) => {
  it('says it is switched off while its feature is off, a missing flag included', () => {
    renderWithProviders(<Screen />);
    expect(screen.getByTestId(testID)).toBeTruthy();
    expect(screen.getByText('This is switched off')).toBeTruthy();
    expect(screen.getByText('Duncit has not switched this on for your venue yet.')).toBeTruthy();
  });

  it('drops the switched-off note while its feature is on', () => {
    mockFlags = on(flag);
    renderWithProviders(<Screen />);
    expect(screen.queryByTestId('venue-smart-off')).toBeNull();
  });

  it('shows no venue pick where the venue is picked elsewhere (Venue Studio)', () => {
    mockFlags = on(flag);
    renderWithProviders(<Screen />);
    expect(screen.queryByTestId('venue-smart-venue-pick')).toBeNull();
  });
});

describe('the Duncit app registration', () => {
  it.each(ENTRY_SCREENS)('opens %s on the picked venue', (_name, Screen, flag) => {
    mockFlags = on(flag);
    const route = Object.entries(VENUE_SMART_SCREENS).find(([, screen]) => screen === Screen)?.[0];
    expect(route).toBeDefined();
    const Registered = MEMBER_VENUE_SMART_SCREENS[route as keyof typeof MEMBER_VENUE_SMART_SCREENS];
    renderWithProviders(<Registered />);
    expect(screen.getByTestId('venue-smart-venue-pick')).toBeTruthy();
    expect(screen.getByTestId('selected-venue-single')).toBeTruthy();
    expect(screen.getByTestId('selected-venue-single')).toHaveTextContent(/Cafe Blue/);
  });

  it('draws no venue pick until a venue is picked', () => {
    mockFlags = on(VENUE_SMART_FLAGS.DEVICES);
    mockVenues = { ...mockVenues, venues: [], venue: null, venueId: null, isLoading: true };
    renderWithProviders(<MEMBER_VENUE_SMART_SCREENS.VenueSmartDevices />);
    expect(screen.queryByTestId('venue-smart-venue-pick')).toBeNull();
  });

  it('keeps a child screen (a bill, a table, a camera) as it is', () => {
    expect(MEMBER_VENUE_SMART_SCREENS.VenueSmartPosBill).toBe(
      VENUE_SMART_SCREENS.VenueSmartPosBill,
    );
    expect(MEMBER_VENUE_SMART_SCREENS.VenueSmartTable).toBe(VENUE_SMART_SCREENS.VenueSmartTable);
    expect(MEMBER_VENUE_SMART_SCREENS.VenueSmartCamera).toBe(VENUE_SMART_SCREENS.VenueSmartCamera);
    expect(MEMBER_VENUE_SMART_SCREENS.VenueSmartDevices).not.toBe(DevicesScreen);
  });

  it('puts every Studio option but Plans itself behind the venue’s plan, in both apps', () => {
    const behindPlan = Object.entries(PLAN_VENUE_SMART_SCREENS)
      .filter(
        ([name, screen]) =>
          screen !== VENUE_SMART_SCREENS[name as keyof typeof VENUE_SMART_SCREENS],
      )
      .map(([name]) => name);
    expect(new Set(behindPlan)).toEqual(
      new Set([...VENUE_SMART_ENTRY_ROUTES].filter((route) => route !== 'VenuePlans')),
    );
    expect(PLAN_VENUE_SMART_SCREENS.VenuePlans).toBe(VenuePlansScreen);
    expect(PLAN_VENUE_SMART_SCREENS.VenueSmartDevices.displayName).toBe(
      'withVenuePlan(DevicesScreen)',
    );
  });

  it('names a wrapped screen after it, by its display name when it has one', () => {
    const Named = () => null;
    Named.displayName = 'NamedScreen';
    expect(withVenuePick(Named).displayName).toBe('withVenuePick(NamedScreen)');
    expect(withVenuePick(DevicesScreen).displayName).toBe('withVenuePick(DevicesScreen)');
  });
});

it('registers the stack screens of every feature folder once, with no route name shared', () => {
  const folders = [
    ORDERS_SCREENS,
    POS_SCREENS,
    TABLES_SCREENS,
    DEVICES_SCREENS,
    CAMERAS_SCREENS,
    INSIGHTS_SCREENS,
    LIVE_DESK_SCREENS,
    REPUTATION_SCREENS,
    PLANS_SCREENS,
  ];
  const names = folders.flatMap((screens) => Object.keys(screens));
  expect(new Set(names).size).toBe(names.length);
  expect(Object.keys(VENUE_SMART_SCREENS).sort()).toEqual([...names].sort());
  expect(Object.keys(MEMBER_VENUE_SMART_SCREENS).sort()).toEqual([...names].sort());
  expect(Object.keys(PLAN_VENUE_SMART_SCREENS).sort()).toEqual([...names].sort());
  for (const screens of folders) {
    for (const [name, screen] of Object.entries(screens))
      expect(VENUE_SMART_SCREENS[name as keyof typeof VENUE_SMART_SCREENS]).toBe(screen);
  }
  // The rows of Venue Studio's More menu open these screens.
  expect(names).toEqual(
    expect.arrayContaining([
      'VenueSmartCameras',
      'VenueSmartDevices',
      'VenueSmartInsights',
      'VenueSmartLiveDesk',
      'VenueSmartReputation',
      'VenueSmartPosSettings',
      'VenuePlans',
    ]),
  );
});

describe('Venue Smart paths', () => {
  const smart = STUDIO_OPTION_LIST.VENUE.filter(
    (item) => item.group === 'smart' || item.key === 'plans',
  );

  it('opens every Studio option on the path the catalogue gives it, mWeb’s path', () => {
    expect(smart).toHaveLength(VENUE_SMART_ENTRY_ROUTES.size);
    for (const item of smart) {
      const route = item.route as keyof typeof VENUE_SMART_PATHS;
      expect(VENUE_SMART_SCREENS[route]).toBeDefined();
      expect(`/${VENUE_SMART_PATHS[route]}`).toBe(item.path);
    }
  });

  it('links every Venue Smart screen, each path once', () => {
    expect(Object.keys(VENUE_SMART_PATHS).sort()).toEqual(Object.keys(VENUE_SMART_SCREENS).sort());
    const paths = Object.values(VENUE_SMART_PATHS);
    expect(new Set(paths).size).toBe(paths.length);
    const outside = paths.filter((path) => !path.startsWith('venues/smart/'));
    expect(outside).toEqual(['venues/plans']);
  });
});
