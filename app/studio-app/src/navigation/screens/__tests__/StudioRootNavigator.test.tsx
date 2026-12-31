import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { act, screen } from '@testing-library/react-native';

import { useIntroStore } from '@/stores/intro.store';
import { renderWithProviders } from '@/utils/test-utils';
import { STUDIO_VARIANTS } from '@/studio/variant/studioVariants';

import {
  StudioRootNavigator,
  pairingScreensFor,
  venueSmartScreensFor,
} from '../StudioRootNavigator';

let mockToken: string | null = null;
let mockAccess = 'checking';
const mockRecheck = jest.fn();
let mockHeardRecheck: (() => void) | undefined;
const mockUseStudioAccess = jest.fn();
let mockDevice = { ready: true, paired: false };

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
jest.mock('@/screens/IntroScreen', () => mockStub('IntroScreen'));
jest.mock('@/screens/LoginScreen', () => mockStub('LoginScreen'));
jest.mock('@/screens/SignupScreen', () => mockStub('SignupScreen'));
jest.mock('@/screens/ForgotPasswordScreen', () => mockStub('ForgotPasswordScreen'));
jest.mock('@/screens/AccountScreen', () => mockStub('AccountScreen'));
jest.mock('@studio/navigation/StudioTabs', () => mockStub('StudioTabs'));
jest.mock('@/venueSmart/routes', () => ({
  PLAN_VENUE_SMART_SCREENS: mockStub('VenueSmartCameras'),
}));
jest.mock('@studio/venueSmart/runtime/routes', () => ({
  RUNTIME_SCREENS: mockStub('VenueSmartPhoneCamera'),
}));
jest.mock('@studio/venueSmart/device/useDeviceMode', () => ({
  useDeviceMode: () => mockDevice,
}));
jest.mock('@studio/venueSmart/device/DeviceHome', () => mockStub('DeviceHome'));
jest.mock('@studio/venueSmart/device/routes', () => ({
  DEVICE_PAIRING_SCREENS: mockStub('PairDevice'),
}));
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
  };
});
jest.mock('@studio/access/NoAccessScreen', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    NoAccessScreen: () => {
      mockHeardRecheck = jest
        .requireActual('@studio/access/StudioAccessContext')
        .useRecheckStudioAccess();
      return <Text>no-access</Text>;
    },
  };
});

const navRef = createNavigationContainerRef<Record<string, undefined>>();
const navigator = () => (
  <NavigationContainer ref={navRef}>
    <StudioRootNavigator />
  </NavigationContainer>
);
const renderNavigator = () => renderWithProviders(navigator());
const go = (route: string) => act(() => navRef.navigate(route));

beforeEach(() => {
  mockHeardRecheck = undefined;
  mockUseStudioAccess.mockClear();
  mockDevice = { ready: true, paired: false };
  useIntroStore.setState({ seen: true });
});

describe('Getting started', () => {
  it('comes first on a phone that has not seen it, with the login screen a step away', () => {
    mockToken = null;
    useIntroStore.setState({ seen: false });
    renderNavigator();
    expect(screen.getByText('IntroScreen')).toBeTruthy();
    expect(useIntroStore.getState().seen).toBe(false);
    go('Login');
    expect(screen.getByText('LoginScreen')).toBeTruthy();
  });

  it('can be opened again from the login screen', () => {
    mockToken = null;
    renderNavigator();
    expect(screen.getByText('LoginScreen')).toBeTruthy();
    go('Intro');
    expect(screen.getByText('IntroScreen')).toBeTruthy();
  });

  it.each([
    ['somebody signed in', 'tok', false],
    ['a paired venue device', null, true],
  ])('is not for %s, now or after they leave', (_who, token, paired) => {
    mockToken = token;
    mockAccess = 'owner';
    mockDevice = { ready: true, paired };
    useIntroStore.setState({ seen: false });
    renderNavigator();
    expect(screen.queryByText('IntroScreen')).toBeNull();
    expect(useIntroStore.getState().seen).toBe(true);
  });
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

  it('opens Venue Smart screens inside Venue Studio', () => {
    renderNavigator();
    go('VenueSmartCameras');
    expect(screen.getByText('VenueSmartCameras')).toBeTruthy();
  });

  it('opens the camera runtime (Count with this phone) on an owner phone', () => {
    renderNavigator();
    go('VenueSmartPhoneCamera');
    expect(screen.getByText('VenueSmartPhoneCamera')).toBeTruthy();
  });

  it('registers Venue Smart screens for Venue Studio only', () => {
    expect(venueSmartScreensFor(STUDIO_VARIANTS.venue).map((s) => s.props.name)).toEqual([
      'VenueSmartCameras',
      'VenueSmartPhoneCamera',
    ]);
    expect(venueSmartScreensFor(STUDIO_VARIANTS.host)).toEqual([]);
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

describe('venue device mode', () => {
  it('shows nothing until the saved device session has been read', () => {
    mockToken = null;
    mockDevice = { ready: false, paired: false };
    renderNavigator();
    expect(screen.queryByText('LoginScreen')).toBeNull();
    expect(screen.queryByText('DeviceHome')).toBeNull();
  });

  it('opens pairing from the signed-out screens of Venue Studio only', () => {
    mockToken = null;
    renderNavigator();
    go('PairDevice');
    expect(screen.getByText('PairDevice')).toBeTruthy();
    expect(pairingScreensFor(STUDIO_VARIANTS.venue).map((s) => s.props.name)).toEqual([
      'PairDevice',
    ]);
    expect(pairingScreensFor(STUDIO_VARIANTS.host)).toEqual([]);
  });

  it('shows a paired device its own home, and checks no account for it', () => {
    mockToken = null;
    mockDevice = { ready: true, paired: true };
    renderNavigator();
    expect(screen.getByText('DeviceHome')).toBeTruthy();
    expect(mockUseStudioAccess).toHaveBeenCalledWith(
      null,
      expect.objectContaining({ id: 'venue' }),
    );
  });

  it('keeps the device home even while an owner is signed in on it', () => {
    mockToken = 'tok';
    mockAccess = 'owner';
    mockDevice = { ready: true, paired: true };
    renderNavigator();
    expect(screen.getByText('DeviceHome')).toBeTruthy();
    expect(screen.queryByText('StudioTabs')).toBeNull();
    expect(mockUseStudioAccess).toHaveBeenCalledWith(null, expect.anything());
  });

  it('leaves the owner screen it was on for the device home once this phone becomes a camera', () => {
    mockToken = 'tok';
    mockAccess = 'owner';
    const view = renderNavigator();
    go('VenueSmartCameras');
    mockDevice = { ready: true, paired: true };
    view.rerender(navigator());
    expect(screen.getByText('DeviceHome')).toBeTruthy();
    expect(screen.queryByText('VenueSmartCameras')).toBeNull();
    // And back: unpairing from a Venue Smart screen returns to the owner's app, not to that screen.
    go('VenueSmartCameras');
    mockDevice = { ready: true, paired: false };
    view.rerender(navigator());
    expect(screen.getByText('StudioTabs')).toBeTruthy();
    expect(screen.queryByText('VenueSmartCameras')).toBeNull();
  });

  it('opens the Venue Smart screens on a paired device', () => {
    mockToken = null;
    mockDevice = { ready: true, paired: true };
    renderNavigator();
    go('VenueSmartCameras');
    expect(screen.getByText('VenueSmartCameras')).toBeTruthy();
  });
});
