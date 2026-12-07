import { NavigationContainer } from '@react-navigation/native';
import { screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';
import { VenueRootNavigator } from '../VenueRootNavigator';

let mockToken: string | null = null;
let mockAccess = 'checking';
const mockRecheck = jest.fn();
let mockHeardRecheck: (() => void) | undefined;

jest.mock('@/stores/auth.store', () => ({
  useAuthStore: (sel: (s: { token: string | null }) => unknown) => sel({ token: mockToken }),
}));
jest.mock('@venue/access/useVenueOwnerAccess', () => ({
  useVenueOwnerAccess: () => ({ access: mockAccess, recheck: mockRecheck }),
}));
jest.mock('@/navigation/screenLayout', () => ({
  screenLayout: ({ children }: { children: unknown }) => children,
}));

// A function declaration, so the hoisted mock factories below can call it.
function mockStub(label: string) {
  const { Text } = jest.requireActual('react-native');
  return { [label]: () => <Text>{label}</Text> };
}
jest.mock('@/screens/LoginScreen', () => mockStub('LoginScreen'));
jest.mock('@/screens/SignupScreen', () => mockStub('SignupScreen'));
jest.mock('@/screens/ForgotPasswordScreen', () => mockStub('ForgotPasswordScreen'));
jest.mock('@/screens/RegisterVenueScreen', () => mockStub('RegisterVenueScreen'));
jest.mock('@/screens/AccountScreen', () => mockStub('AccountScreen'));
jest.mock('@/screens/ProfileScreen', () => mockStub('ProfileScreen'));
jest.mock('@venue/navigation/VenueTabs', () => mockStub('VenueTabs'));
jest.mock('../studioRoutes', () => ({ VENUE_STUDIO_ROUTES: { VenueManage: () => null } }));
jest.mock('../sharedRoutes', () => ({ SHARED_ROUTES: { Faqs: () => null } }));
jest.mock('@venue/access/AccessStateScreens', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    CheckingAccessScreen: () => <Text>checking</Text>,
    AccessErrorScreen: () => <Text>error</Text>,
    NoVenueScreen: () => {
      mockHeardRecheck = jest
        .requireActual('@venue/access/VenueAccessContext')
        .useRecheckVenueAccess();
      return <Text>no-venue</Text>;
    },
  };
});

const renderNavigator = () =>
  renderWithProviders(
    <NavigationContainer>
      <VenueRootNavigator />
    </NavigationContainer>,
  );

it('shows the member sign-in while signed out', () => {
  mockToken = null;
  mockAccess = 'owner';
  renderNavigator();
  expect(screen.getByText('LoginScreen')).toBeTruthy();
});

it.each([
  ['checking', 'checking'],
  ['error', 'error'],
  ['no-venue', 'no-venue'],
  ['owner', 'VenueTabs'],
])('signed in, gate says %s → shows %s', (access, text) => {
  mockToken = 'tok';
  mockAccess = access;
  renderNavigator();
  expect(screen.getByText(text)).toBeTruthy();
});

it('hands the gate recheck to the screens under it', () => {
  mockToken = 'tok';
  mockAccess = 'no-venue';
  renderNavigator();
  mockHeardRecheck?.();
  expect(mockRecheck).toHaveBeenCalled();
});
