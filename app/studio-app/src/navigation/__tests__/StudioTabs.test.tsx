import { NavigationContainer } from '@react-navigation/native';
import { fireEvent, screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';
import { STUDIO_VARIANTS, type StudioVariant } from '@studio/variant/studioVariants';

import { StudioTabs } from '../StudioTabs';

let mockStudio: StudioVariant = STUDIO_VARIANTS.venue;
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
