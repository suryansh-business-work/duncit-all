import { act, render, screen } from '@testing-library/react-native';

import { StudioApp } from '../StudioApp';

let mockReady = false;
let mockMode: 'light' | 'dark' = 'light';
let mockContainerProps: Record<string, unknown> = {};
jest.mock('../useStudioAppBoot', () => ({ useStudioAppBoot: () => mockReady }));
jest.mock('../useStudioAppTheme', () => ({
  useStudioAppTheme: () => ({
    config: jest.requireActual('../../../../mobile-app/tamagui.config').default,
    mode: mockMode,
    navTheme: undefined,
  }),
}));
jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  return {
    ...actual,
    NavigationContainer: (props: Record<string, unknown> & { children: unknown }) => {
      mockContainerProps = props;
      return props.children;
    },
  };
});
// The provider waits for a native measurement before rendering; give it one.
jest.mock('react-native-safe-area-context', () => {
  const actual = jest.requireActual('react-native-safe-area-context');
  const metrics = {
    frame: { x: 0, y: 0, width: 390, height: 844 },
    insets: { top: 47, left: 0, right: 0, bottom: 34 },
  };
  return {
    ...actual,
    SafeAreaProvider: ({ children }: { children: unknown }) => (
      <actual.SafeAreaProvider initialMetrics={metrics}>{children}</actual.SafeAreaProvider>
    ),
  };
});
const mockStatusBar = jest.fn();
jest.mock('expo-status-bar', () => ({
  StatusBar: (p: { style: string }) => (mockStatusBar(p.style), null),
}));
// A function declaration, so the hoisted mock factories below can call it.
function mockView(name: string) {
  const { Text } = jest.requireActual('react-native');
  return { [name]: () => <Text>{name}</Text> };
}
jest.mock('@studio/navigation/screens/StudioRootNavigator', () => mockView('StudioRootNavigator'));
jest.mock('@/components/chat/ChatNewBanner', () => mockView('ChatNewBanner'));
jest.mock('@/components/venue-request-toast', () => mockView('VenueRequestToast'));
let mockStudioId: string | null = null;
jest.mock('@studio/variant/currentStudio', () => {
  const actual = jest.requireActual('@studio/variant/currentStudio');
  return {
    currentStudio: () => ({
      ...actual.currentStudio(),
      ...(mockStudioId ? { id: mockStudioId } : {}),
    }),
  };
});
jest.mock('@/components/OfflineBanner', () => mockView('OfflineBanner'));
// The splash has its own suite (member app + overrides/useSplashSource); here it
// only has to be told when the app is ready, and to say when it has lifted.
let mockSplash: { ready?: boolean; onDone?: () => void } = {};
jest.mock('@/components/SplashOverlay', () => ({
  SplashOverlay: (props: { ready?: boolean; onDone?: () => void }) => {
    const { Text } = jest.requireActual('react-native');
    mockSplash = props;
    return <Text>SplashOverlay</Text>;
  },
}));
jest.mock('@/components/consent', () => mockView('ConsentHost'));
jest.mock('@/components/ai-usage', () => mockView('AiLimitGate'));
jest.mock('@/components/ExitConfirmGate', () => mockView('ExitConfirmGate'));
jest.mock('@/components/clickstream', () => ({
  ClickstreamRoot: ({ children }: { children: unknown }) => children,
}));

const liftSplash = () => act(() => mockSplash.onDone?.());

beforeEach(() => mockStatusBar.mockClear());

it('shows the boot splash, not the navigator, until the saved session has been read', () => {
  mockReady = false;
  render(<StudioApp />);
  expect(screen.getByText('SplashOverlay')).toBeTruthy();
  expect(mockSplash.ready).toBe(false);
  expect(screen.queryByText('StudioRootNavigator')).toBeNull();
});

it('mounts the navigator inside the member providers and global gates', () => {
  mockReady = true;
  render(<StudioApp />);
  for (const name of [
    'StudioRootNavigator',
    'ChatNewBanner',
    'OfflineBanner',
    'ConsentHost',
    'AiLimitGate',
    'ExitConfirmGate',
  ]) {
    expect(screen.getByText(name)).toBeTruthy();
  }
  const linking = mockContainerProps.linking as { prefixes: string[] };
  expect(linking.prefixes).toEqual(['duncitvenue://']);
  expect(mockContainerProps.ref).toBeDefined();
  expect(mockSplash.ready).toBe(true);
  // The splash keeps its own status bar until it has lifted.
  expect(mockStatusBar).not.toHaveBeenCalled();
  liftSplash();
  expect(mockStatusBar).toHaveBeenLastCalledWith('dark');
});

it('uses light status bar text in dark mode', () => {
  mockReady = true;
  mockMode = 'dark';
  render(<StudioApp />);
  liftSplash();
  expect(mockStatusBar).toHaveBeenLastCalledWith('light');
});

it('mounts the waiting cards in Venue Studio and Host Studio only', () => {
  mockReady = true;
  mockStudioId = 'venue';
  const view = render(<StudioApp />);
  expect(screen.getByText('VenueRequestToast')).toBeTruthy();
  view.unmount();
  mockStudioId = 'host';
  const host = render(<StudioApp />);
  expect(screen.getByText('VenueRequestToast')).toBeTruthy();
  host.unmount();
  mockStudioId = 'club';
  render(<StudioApp />);
  expect(screen.queryByText('VenueRequestToast')).toBeNull();
  mockStudioId = null;
});
