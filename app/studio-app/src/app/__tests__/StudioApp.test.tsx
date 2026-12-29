import { render, screen } from '@testing-library/react-native';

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
jest.mock('@/components/OfflineBanner', () => mockView('OfflineBanner'));
jest.mock('@/components/BootScreen', () => mockView('BootScreen'));
jest.mock('@/components/consent', () => mockView('ConsentHost'));
jest.mock('@/components/ai-usage', () => mockView('AiLimitGate'));
jest.mock('@/components/ExitConfirmGate', () => mockView('ExitConfirmGate'));
jest.mock('@/components/clickstream', () => ({
  ClickstreamRoot: ({ children }: { children: unknown }) => children,
}));

it('shows the boot screen, not the navigator, until the saved session has been read', () => {
  mockReady = false;
  render(<StudioApp />);
  expect(screen.getByText('BootScreen')).toBeTruthy();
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
  expect(mockStatusBar).toHaveBeenLastCalledWith('dark');
});

it('uses light status bar text in dark mode', () => {
  mockReady = true;
  mockMode = 'dark';
  render(<StudioApp />);
  expect(mockStatusBar).toHaveBeenLastCalledWith('light');
});
