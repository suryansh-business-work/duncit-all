import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { useFeatureFlag, usePublicFeatureFlags } from '@/hooks/useFeatureFlag';
import { useMe } from '@/hooks/useMe';
import { STUDIO_RECENT_HIDDEN_KEY, STUDIO_RECENT_KEY } from '@/hooks/useStudioMenu';
import { HostOptionsScreen } from '@/screens/StudioOptionsScreen';
import { getItem, setItem } from '@/services/secure-storage';
import { useStudioModeStore } from '@/stores/studio-mode.store';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  // The options are the Studio tab; the page itself opens on the dashboard.
  useRoute: () => ({ params: { tab: 'studio' } }),
  useNavigation: () => ({
    canGoBack: () => true,
    navigate: mockNavigate,
    replace: jest.fn(),
    goBack: jest.fn(),
  }),
}));
jest.mock('@/hooks/useMe', () => ({ useMe: jest.fn() }));
jest.mock('@/hooks/useFeatureFlag', () => ({
  useFeatureFlag: jest.fn(),
  usePublicFeatureFlags: jest.fn(() => undefined),
}));
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: jest.fn(() => new Promise(() => undefined)),
}));
// The device store, in memory: what the Studio remembers between visits.
const mockStore = new Map<string, string>();
jest.mock('@/services/secure-storage', () => ({
  getItem: jest.fn((key: string) => Promise.resolve(mockStore.get(key) ?? null)),
  setItem: jest.fn((key: string, value: string) => {
    mockStore.set(key, value);
    return Promise.resolve();
  }),
}));

const mockedGetItem = getItem as jest.Mock;
const mockedSetItem = setItem as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockStore.clear();
  (useMe as jest.Mock).mockReturnValue({
    data: { me: { roles: ['HOST'], is_email_verified: true } },
    isLoading: false,
  });
  (useFeatureFlag as jest.Mock).mockReturnValue(true);
  (usePublicFeatureFlags as jest.Mock).mockReturnValue(undefined);
  useStudioModeStore.setState({ mode: 'HOST' });
});

const recentToggle = () => screen.getByTestId('studio-group-recent-toggle');

describe('Studio recent pages', () => {
  it('lists the pages opened lately under Recent, with a Hide button', async () => {
    mockStore.set(STUDIO_RECENT_KEY, JSON.stringify(['HOST:drafts']));
    renderWithProviders(<HostOptionsScreen />);
    expect(await screen.findByTestId('studio-group-recent')).toHaveTextContent(/Draft/);
    expect(recentToggle()).toHaveTextContent(/Recent/);
    expect(recentToggle()).toHaveTextContent(/Hide/);
    expect(recentToggle()).toHaveProp('aria-label', 'Hide recent pages');
  });

  it('hides the recent pages on Hide and remembers it; Show brings them back', async () => {
    mockStore.set(STUDIO_RECENT_KEY, JSON.stringify(['HOST:drafts']));
    renderWithProviders(<HostOptionsScreen />);
    await screen.findByTestId('studio-group-recent');

    fireEvent.press(recentToggle());
    expect(screen.queryByTestId('studio-group-recent')).toBeNull();
    expect(recentToggle()).toHaveTextContent(/Show/);
    expect(recentToggle()).toHaveProp('aria-label', 'Show recent pages');
    expect(mockedSetItem).toHaveBeenCalledWith(STUDIO_RECENT_HIDDEN_KEY, '1');

    fireEvent.press(recentToggle());
    expect(screen.getByTestId('studio-group-recent')).toBeOnTheScreen();
    expect(mockedSetItem).toHaveBeenLastCalledWith(STUDIO_RECENT_HIDDEN_KEY, '0');
  });

  it('opens with Recent folded when the partner hid it last time', async () => {
    mockStore.set(STUDIO_RECENT_KEY, JSON.stringify(['HOST:drafts']));
    mockStore.set(STUDIO_RECENT_HIDDEN_KEY, '1');
    renderWithProviders(<HostOptionsScreen />);
    await waitFor(() => expect(recentToggle()).toHaveTextContent(/Show/));
    expect(screen.queryByTestId('studio-group-recent')).toBeNull();
  });

  it('shows Recent as usual when the device store cannot be read', async () => {
    mockStore.set(STUDIO_RECENT_KEY, JSON.stringify(['HOST:drafts']));
    mockedGetItem.mockImplementation((key: string) =>
      key === STUDIO_RECENT_HIDDEN_KEY
        ? Promise.reject(new Error('locked'))
        : Promise.resolve(mockStore.get(key) ?? null),
    );
    renderWithProviders(<HostOptionsScreen />);
    expect(await screen.findByTestId('studio-group-recent')).toBeOnTheScreen();
    expect(recentToggle()).toHaveTextContent(/Hide/);
  });

  it('keeps search results unfoldable by the Recent switch: results use the chevron', async () => {
    mockStore.set(STUDIO_RECENT_HIDDEN_KEY, '1');
    renderWithProviders(<HostOptionsScreen />);
    fireEvent.changeText(screen.getByTestId('studio-search'), 'drafts');
    expect(await screen.findByTestId('studio-group-results')).toBeOnTheScreen();
    expect(screen.getByTestId('studio-group-results-toggle')).not.toHaveTextContent(/Show|Hide/);
  });

  it('puts Dashboard under an Insights heading, not on its own', async () => {
    renderWithProviders(<HostOptionsScreen />);
    expect(await screen.findByTestId('studio-group-insights-toggle')).toHaveTextContent(/Insights/);
    expect(screen.getByTestId('studio-group-insights')).toHaveTextContent(/Dashboard/);
  });
});
