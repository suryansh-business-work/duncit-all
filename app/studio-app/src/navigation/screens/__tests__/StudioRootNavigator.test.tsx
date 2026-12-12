import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { act, screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';
import { StudioRootNavigator } from '../StudioRootNavigator';

let mockToken: string | null = null;
let mockAccess = 'checking';
const mockRecheck = jest.fn();
let mockHeardRecheck: (() => void) | undefined;
const mockUseStudioAccess = jest.fn();

jest.mock('@/stores/auth.store', () => ({
  useAuthStore: (sel: (s: { token: string | null }) => unknown) => sel({ token: mockToken }),
}));
jest.mock('@studio/access/useStudioAccess', () => ({
  useStudioAccess: (...args: unknown[]) => {
    mockUseStudioAccess(...args);
    return { access: mockAccess, recheck: mockRecheck };
  },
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
jest.mock('@/screens/AccountScreen', () => mockStub('AccountScreen'));
jest.mock('@studio/navigation/StudioTabs', () => mockStub('StudioTabs'));
jest.mock('@studio/navigation/openTab', () => ({
  ...mockStub('OpenStudioTab'),
  ...mockStub('OpenAccountTab'),
}));

// The member app's screen sets, cut down to one member screen (Faqs) plus the
// member registrations of routes the studio app answers itself (Home, Menu).
// Built with createElement: the navigator lists them while it loads, before
// this file's JSX runtime import has run.
function mockMemberSet(...names: string[]) {
  const { createElement, Fragment } = jest.requireActual('react');
  const { Text } = jest.requireActual('react-native');
  const { createNativeStackNavigator } = jest.requireActual('@react-navigation/native-stack');
  const Stack = createNativeStackNavigator();
  const component = (name: string) => () => createElement(Text, null, `member:${name}`);
  return () =>
    createElement(
      Fragment,
      null,
      names.map((name) =>
        createElement(Stack.Screen, { key: name, name, component: component(name) }),
      ),
    );
}
jest.mock('@/navigation/RootNavigator/coreScreens', () => ({
  renderCoreScreens: mockMemberSet('Home', 'Menu', 'Faqs'),
}));
jest.mock('@/navigation/RootNavigator/discoveryScreens', () => ({
  renderDiscoveryScreens: mockMemberSet(),
}));
jest.mock('@/navigation/RootNavigator/studioScreens', () => ({
  renderStudioScreens: mockMemberSet('VenueOptions'),
}));
jest.mock('@/navigation/RootNavigator/brandScreens', () => ({
  renderBrandScreens: mockMemberSet(),
}));

jest.mock('@studio/access/AccessStateScreens', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    CheckingAccessScreen: () => <Text>checking</Text>,
    AccessErrorScreen: () => <Text>error</Text>,
    NoAccessScreen: () => {
      mockHeardRecheck = jest
        .requireActual('@studio/access/StudioAccessContext')
        .useRecheckStudioAccess();
      return <Text>no-access</Text>;
    },
  };
});

const navRef = createNavigationContainerRef<Record<string, undefined>>();
const renderNavigator = () =>
  renderWithProviders(
    <NavigationContainer ref={navRef}>
      <StudioRootNavigator />
    </NavigationContainer>,
  );
const go = (route: string) => act(() => navRef.navigate(route));

beforeEach(() => {
  mockHeardRecheck = undefined;
  mockUseStudioAccess.mockClear();
});

it('shows the member sign-in while signed out', () => {
  mockToken = null;
  mockAccess = 'owner';
  renderNavigator();
  expect(screen.getByText('LoginScreen')).toBeTruthy();
});

it('checks access for the app this build is', () => {
  mockToken = 'tok';
  mockAccess = 'checking';
  renderNavigator();
  expect(mockUseStudioAccess).toHaveBeenCalledWith('tok', expect.objectContaining({ id: 'venue' }));
});

it.each([
  ['checking', 'checking'],
  ['error', 'error'],
  ['no-access', 'no-access'],
  ['owner', 'StudioTabs'],
])('signed in, gate says %s → shows %s', (access, text) => {
  mockToken = 'tok';
  mockAccess = access;
  renderNavigator();
  expect(screen.getByText(text)).toBeTruthy();
});

describe('with access', () => {
  beforeEach(() => {
    mockToken = 'tok';
    mockAccess = 'owner';
  });

  it('opens member screens inside the studio app', () => {
    renderNavigator();
    go('Faqs');
    expect(screen.getByText('member:Faqs')).toBeTruthy();
  });

  it('answers the options routes with its Studio tab, not the member screen', () => {
    renderNavigator();
    go('VenueOptions');
    expect(screen.getByText('OpenStudioTab')).toBeTruthy();
    expect(screen.queryByText('member:VenueOptions')).toBeNull();
  });

  it('answers the header avatar (Menu) with its Account tab', () => {
    renderNavigator();
    go('Menu');
    expect(screen.getByText('OpenAccountTab')).toBeTruthy();
    expect(screen.queryByText('member:Menu')).toBeNull();
  });
});

describe('without access', () => {
  beforeEach(() => {
    mockToken = 'tok';
    mockAccess = 'no-access';
  });

  it('still opens the member screens the apply path runs through', () => {
    renderNavigator();
    go('Faqs');
    expect(screen.getByText('member:Faqs')).toBeTruthy();
  });

  it('sends the studio routes back to the no-access screen', () => {
    renderNavigator();
    go('Faqs');
    go('VenueOptions');
    expect(screen.getByText('no-access')).toBeTruthy();
  });

  it('opens the member account screen from the header avatar', () => {
    renderNavigator();
    go('Menu');
    expect(screen.getByText('AccountScreen')).toBeTruthy();
  });

  it('hands the gate recheck to the screens under it', () => {
    renderNavigator();
    mockHeardRecheck?.();
    expect(mockHeardRecheck).toBeDefined();
    expect(mockRecheck).toHaveBeenCalled();
  });
});
