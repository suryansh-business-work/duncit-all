import { NavigationContainer } from '@react-navigation/native';
import { fireEvent, screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';
import { VenueTabs } from '../VenueTabs';

const mockDeepLink = jest.fn();
jest.mock('@/hooks/usePushNotificationDeepLink', () => ({
  usePushNotificationDeepLink: () => mockDeepLink(),
}));
jest.mock('@/navigation/screenLayout', () => ({
  tabScreenLayout: ({ children }: { children: unknown }) => children,
}));
jest.mock('@venue/screens/DashboardScreen', () => {
  const { Text } = jest.requireActual('react-native');
  return { DashboardScreen: () => <Text>dashboard-screen</Text> };
});
jest.mock('@venue/screens/StudioScreen', () => {
  const { Text } = jest.requireActual('react-native');
  return { StudioScreen: () => <Text>studio-screen</Text> };
});
jest.mock('@venue/screens/AccountTabScreen', () => {
  const { Text } = jest.requireActual('react-native');
  return { AccountTabScreen: () => <Text>account-screen</Text> };
});

it('opens on the dashboard and switches tabs from its bar', () => {
  renderWithProviders(
    <NavigationContainer>
      <VenueTabs />
    </NavigationContainer>,
  );
  expect(screen.getByText('dashboard-screen')).toBeTruthy();
  expect(mockDeepLink).toHaveBeenCalled();
  fireEvent.press(screen.getByTestId('venue-tab-StudioTab'));
  expect(screen.getByText('studio-screen')).toBeTruthy();
  fireEvent.press(screen.getByTestId('venue-tab-AccountTab'));
  expect(screen.getByText('account-screen')).toBeTruthy();
});
