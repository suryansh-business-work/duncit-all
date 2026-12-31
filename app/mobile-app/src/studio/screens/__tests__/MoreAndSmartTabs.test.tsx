import type { ComponentType } from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { renderWithProviders } from '@/utils/test-utils';

import { moreRowsFor } from '../../tabs/moreRows';
import { MoreTab } from '../MoreTab';
import { OrdersTab, PosTab, TablesTab } from '../VenueSmartTabs';

let mockFlags: { key: string; enabled: boolean }[] | undefined;
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));

const mockNavigate = jest.fn();
const mockOnTab = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn(), canGoBack: () => true }),
}));

const on = (...keys: string[]) => keys.map((key) => ({ key, enabled: true }));

beforeEach(() => {
  mockFlags = undefined;
  mockNavigate.mockClear();
});

describe('More', () => {
  it('lists only Venue Studio and the account while every setting feature is off', () => {
    mockFlags = on(VENUE_SMART_FLAGS.POS_UPI);
    renderWithProviders(<MoreTab onTab={mockOnTab} />);
    expect(screen.getByText('More')).toBeTruthy();
    expect(screen.queryByTestId('venue-smart-more-cameras')).toBeNull();
    expect(screen.getByTestId('venue-smart-more-studio')).toBeTruthy();
    expect(screen.getByTestId('venue-smart-more-account')).toBeTruthy();
  });

  it('shows each switched-on setting with its one-line hint and opens it', () => {
    mockFlags = on(
      VENUE_SMART_FLAGS.NETWORK_CAMERAS,
      VENUE_SMART_FLAGS.DEVICES,
      VENUE_SMART_FLAGS.REPORTS,
      VENUE_SMART_FLAGS.REPUTATION,
      VENUE_SMART_FLAGS.POS,
    );
    renderWithProviders(<MoreTab onTab={mockOnTab} />);
    expect(screen.getByText('Add a camera, the door line and table zones')).toBeTruthy();
    fireEvent.press(screen.getByTestId('venue-smart-more-cameras'));
    expect(mockNavigate).toHaveBeenLastCalledWith('VenueSmartCameras');
    fireEvent.press(screen.getByTestId('venue-smart-more-devices'));
    expect(mockNavigate).toHaveBeenLastCalledWith('VenueSmartDevices');
    fireEvent.press(screen.getByTestId('venue-smart-more-live-desk'));
    expect(mockNavigate).toHaveBeenLastCalledWith('VenueSmartLiveDesk');
    fireEvent.press(screen.getByTestId('venue-smart-more-insights'));
    expect(mockNavigate).toHaveBeenLastCalledWith('VenueSmartInsights');
    expect(
      screen.getByText(
        'Duncit feedback, your Google reviews, review QR codes and complaints in one place',
      ),
    ).toBeTruthy();
    fireEvent.press(screen.getByTestId('venue-smart-more-reputation'));
    expect(mockNavigate).toHaveBeenLastCalledWith('VenueSmartReputation');
    fireEvent.press(screen.getByTestId('venue-smart-more-pos-settings'));
    expect(mockNavigate).toHaveBeenLastCalledWith('VenueSmartPosSettings');
  });

  it('opens the plan for an owner, and never offers it to a paired device', () => {
    renderWithProviders(<MoreTab onTab={mockOnTab} />);
    fireEvent.press(screen.getByTestId('venue-smart-more-plans'));
    expect(mockNavigate).toHaveBeenLastCalledWith('VenuePlans');
    screen.unmount();
    renderWithProviders(<MoreTab onTab={mockOnTab} device />);
    expect(screen.queryByTestId('venue-smart-more-plans')).toBeNull();
    expect(moreRowsFor(() => true, true).map((row) => row.key)).toEqual([
      'live-desk',
      'cameras',
      'devices',
      'insights',
      'reputation',
      'pos-settings',
    ]);
  });

  it("opens Venue Studio's options and the account as tabs", () => {
    renderWithProviders(<MoreTab onTab={mockOnTab} />);
    fireEvent.press(screen.getByTestId('venue-smart-more-studio'));
    expect(mockOnTab).toHaveBeenLastCalledWith('StudioTab');
    fireEvent.press(screen.getByTestId('venue-smart-more-account'));
    expect(mockOnTab).toHaveBeenLastCalledWith('AccountTab');
  });

  it('keeps the rows in one order: settings first, then studio and account', () => {
    expect(moreRowsFor(() => true).map((row) => row.key)).toEqual([
      'live-desk',
      'cameras',
      'devices',
      'insights',
      'reputation',
      'pos-settings',
      'plans',
      'studio',
      'account',
    ]);
  });
});

/** The shared Venue Smart content behind its three tabs. */
const ENTRY_SCREENS: readonly [string, ComponentType, string][] = [
  ['Orders', OrdersTab, VENUE_SMART_FLAGS.KITCHEN_ORDERS],
  ['POS', PosTab, VENUE_SMART_FLAGS.POS],
  ['Tables', TablesTab, VENUE_SMART_FLAGS.TABLES],
];

describe.each(ENTRY_SCREENS)('%s', (_name, Screen, flag) => {
  it('says it is switched off while its feature is off, a missing flag included', () => {
    renderWithProviders(<Screen />);
    expect(screen.getByText('This is switched off')).toBeTruthy();
    expect(screen.getByText('Duncit has not switched this on for your venue yet.')).toBeTruthy();
  });

  it('drops the switched-off note while its feature is on', () => {
    mockFlags = on(flag);
    renderWithProviders(<Screen />);
    expect(screen.queryByTestId('venue-smart-off')).toBeNull();
  });
});
