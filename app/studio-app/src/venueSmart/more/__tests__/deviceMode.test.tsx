import type { ReactNode } from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { renderWithProviders } from '@/utils/test-utils';
import { SESSION } from '@studio/venueSmart/device/__fixtures__/device';
import { useDeviceSessionStore } from '@studio/venueSmart/device/deviceSession.store';

import { OrdersTabScreen, PosTabScreen, TablesTabScreen } from '../../tabs/VenueSmartTabScreens';
import { MoreTabScreen } from '../MoreTabScreen';
import { moreRowsFor } from '@/studio/tabs/moreRows';

const mockNavigate = jest.fn();
let mockFlags: { key: string; enabled: boolean }[] | undefined;
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('@studio/components/StudioTabScreen', () => {
  const { View } = jest.requireActual('react-native');
  return {
    StudioTabScreen: ({ testID, children }: { testID: string; children: ReactNode }) => (
      <View testID={testID}>{children}</View>
    ),
  };
});

const INITIAL = useDeviceSessionStore.getState();
beforeEach(() => {
  useDeviceSessionStore.setState(INITIAL, true);
  mockFlags = [
    { key: VENUE_SMART_FLAGS.DEVICES, enabled: true },
    { key: VENUE_SMART_FLAGS.REPORTS, enabled: true },
  ];
});

describe('More on a paired manager device', () => {
  it('keeps the Venue Smart settings and drops Plans, Studio and Account, which need an account', () => {
    const keys = (device: boolean) => moreRowsFor(() => true, device).map((row) => row.key);
    // Reviews & ratings work on a manager device too: only Plans, Studio and Account need the owner's account.
    expect(keys(true)).toEqual([
      'live-desk',
      'cameras',
      'devices',
      'insights',
      'reputation',
      'pos-settings',
    ]);
    expect(keys(false)).toEqual([...keys(true), 'plans', 'studio', 'account']);
  });

  it('lists no Plans, Studio or Account row on the device', () => {
    useDeviceSessionStore.setState({ session: { ...SESSION, role: 'MANAGER' } });
    renderWithProviders(<MoreTabScreen />);
    expect(screen.getByTestId('venue-smart-more-devices')).toBeTruthy();
    expect(screen.getByTestId('venue-smart-more-insights')).toBeTruthy();
    expect(screen.queryByTestId('venue-smart-more-plans')).toBeNull();
    expect(screen.queryByTestId('venue-smart-more-studio')).toBeNull();
    expect(screen.queryByTestId('venue-smart-more-account')).toBeNull();
  });

  it('still lists them for the owner', () => {
    renderWithProviders(<MoreTabScreen />);
    expect(screen.getByTestId('venue-smart-more-studio')).toBeTruthy();
    expect(screen.getByTestId('venue-smart-more-account')).toBeTruthy();
  });

  it('opens Studio and Account as this app’s own tabs', () => {
    renderWithProviders(<MoreTabScreen />);
    fireEvent.press(screen.getByTestId('venue-smart-more-studio'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Home', { screen: 'StudioTab' });
    fireEvent.press(screen.getByTestId('venue-smart-more-account'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Home', { screen: 'AccountTab' });
  });
});

it.each([
  ['orders', OrdersTabScreen],
  ['pos', PosTabScreen],
  ['tables', TablesTabScreen],
] as const)('frames the shared %s tab', (name, Screen) => {
  mockFlags = undefined;
  renderWithProviders(<Screen />);
  expect(screen.getByTestId(`venue-smart-${name}-screen`)).toHaveTextContent(
    /This is switched off/,
  );
});
