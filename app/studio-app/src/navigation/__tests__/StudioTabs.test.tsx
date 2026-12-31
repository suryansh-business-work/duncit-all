import { NavigationContainer } from '@react-navigation/native';
import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';
import { STUDIO_VARIANTS, type StudioVariant } from '@/studio/variant/studioVariants';

import { useDeviceSessionStore } from '@studio/venueSmart/device/deviceSession.store';
import { SESSION } from '@studio/venueSmart/device/__fixtures__/device';

import { StudioTabs } from '../StudioTabs';

let mockStudio: StudioVariant = STUDIO_VARIANTS.venue;
let mockFlags: { key: string; enabled: boolean }[] | undefined;
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
beforeEach(() => {
  mockStudio = STUDIO_VARIANTS.venue;
  mockFlags = undefined;
  useDeviceSessionStore.setState({ session: null });
});
jest.mock('@studio/variant/currentStudio', () => ({ currentStudio: () => mockStudio }));

const mockDeepLink = jest.fn();
jest.mock('@/hooks/usePushNotificationDeepLink', () => ({
  usePushNotificationDeepLink: () => mockDeepLink(),
}));
jest.mock('@/navigation/screenLayout', () => ({
  tabScreenLayout: ({ children }: { children: unknown }) => children,
}));
jest.mock('@studio/screens/DashboardScreen', () => {
  const { Text } = jest.requireActual('react-native');
  return { DashboardScreen: () => <Text>dashboard-screen</Text> };
});
jest.mock('@studio/screens/StudioScreen', () => {
  const { Text } = jest.requireActual('react-native');
  return { StudioScreen: () => <Text>studio-screen</Text> };
});
jest.mock('@studio/venueSmart/more/MoreTabScreen', () => {
  const { Text } = jest.requireActual('react-native');
  return { MoreTabScreen: () => <Text>more-screen</Text> };
});
jest.mock('@studio/venueSmart/tabs/VenueSmartTabScreens', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    ...jest.requireActual('@studio/venueSmart/tabs/VenueSmartTabScreens'),
    PosTabScreen: () => <Text>pos-screen</Text>,
  };
});
jest.mock('@studio/venueSmart/device/ThisDeviceScreen', () => {
  const { Text } = jest.requireActual('react-native');
  return { ThisDeviceScreen: () => <Text>this-device-screen</Text> };
});
jest.mock('@studio/venueSmart/device/cameraScreen', () => {
  const { Text } = jest.requireActual('react-native');
  return { DEVICE_CAMERA_SCREEN: () => <Text>camera-screen</Text> };
});
jest.mock('@studio/screens/AccountTabScreen', () => {
  const { Text } = jest.requireActual('react-native');
  return { AccountTabScreen: () => <Text>account-screen</Text> };
});

it('opens on the dashboard and switches tabs from its bar', () => {
  renderWithProviders(
    <NavigationContainer>
      <StudioTabs />
    </NavigationContainer>,
  );
  expect(screen.getByText('dashboard-screen')).toBeTruthy();
  expect(mockDeepLink).toHaveBeenCalled();
  fireEvent.press(screen.getByTestId('studio-tab-StudioTab'));
  expect(screen.getByText('studio-screen')).toBeTruthy();
  fireEvent.press(screen.getByTestId('studio-tab-AccountTab'));
  expect(screen.getByText('account-screen')).toBeTruthy();
});

it('leaves the Studio tab out of Gig Jobs', () => {
  mockStudio = STUDIO_VARIANTS.gig;
  renderWithProviders(
    <NavigationContainer>
      <StudioTabs />
    </NavigationContainer>,
  );
  expect(screen.getByTestId('studio-tab-HomeTab')).toBeTruthy();
  expect(screen.getByTestId('studio-tab-AccountTab')).toBeTruthy();
  expect(screen.queryByTestId('studio-tab-StudioTab')).toBeNull();
});

it('turns Venue Studio into the Venue Smart tabs while a feature is on', () => {
  mockFlags = [{ key: 'venue_smart_pos', enabled: true }];
  renderWithProviders(
    <NavigationContainer>
      <StudioTabs />
    </NavigationContainer>,
  );
  expect(screen.getByTestId('studio-tab-HomeTab')).toBeTruthy();
  expect(screen.queryByTestId('studio-tab-StudioTab')).toBeNull();
  expect(screen.queryByTestId('studio-tab-OrdersTab')).toBeNull();
  fireEvent.press(screen.getByTestId('studio-tab-PosTab'));
  expect(screen.getByText('pos-screen')).toBeTruthy();
  fireEvent.press(screen.getByTestId('studio-tab-MoreTab'));
  expect(screen.getByText('more-screen')).toBeTruthy();
});

describe('on a paired venue device', () => {
  const renderTabs = () =>
    renderWithProviders(
      <NavigationContainer>
        <StudioTabs />
      </NavigationContainer>,
    );

  it('shows the counter its job tabs, opening on POS, and This device', () => {
    mockFlags = [{ key: 'venue_smart_pos', enabled: true }];
    useDeviceSessionStore.setState({ session: SESSION });
    renderTabs();
    expect(screen.getByText('pos-screen')).toBeTruthy();
    expect(screen.queryByTestId('studio-tab-HomeTab')).toBeNull();
    expect(screen.queryByTestId('studio-tab-AccountTab')).toBeNull();
    fireEvent.press(screen.getByTestId('studio-tab-DeviceTab'));
    expect(screen.getByText('this-device-screen')).toBeTruthy();
  });

  it('switches the tabs at once when the owner gives the device a new job', () => {
    mockFlags = [{ key: 'venue_smart_pos', enabled: true }];
    useDeviceSessionStore.setState({ session: SESSION });
    renderTabs();
    act(() => useDeviceSessionStore.setState({ session: { ...SESSION, role: 'CAMERA' } }));
    expect(screen.getByText('camera-screen')).toBeTruthy();
    expect(screen.queryByTestId('studio-tab-PosTab')).toBeNull();
  });
});
