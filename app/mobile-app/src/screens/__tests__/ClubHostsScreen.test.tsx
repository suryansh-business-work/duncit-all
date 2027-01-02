import { StyleSheet } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';

import { useClubHosts } from '@/hooks/useClubHosts';
import { ClubHostsScreen } from '@/screens/ClubHostsScreen';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn(), navigate: mockNavigate }),
  useRoute: () => ({ params: { clubId: 'c1' } }),
}));
jest.mock('@/hooks/useTranslation', () => {
  const t = (key: string, opts?: { count?: number; vars?: Record<string, string | number> }) =>
    [key, opts?.count, ...Object.values(opts?.vars ?? {})]
      .filter((part) => part !== undefined)
      .join(':');
  return { useTranslation: () => ({ t }) };
});
jest.mock('@/hooks/useDateFormat', () => ({
  useDateFormat: () => ({
    formatDate: (value: string) => `date(${value})`,
    formatDateTime: (value: string) => `datetime(${value})`,
  }),
}));
// The search goes straight through: debouncing has its own tests.
jest.mock('@/hooks/useDebouncedValue', () => ({ useDebouncedValue: (value: string) => value }));
jest.mock('@/hooks/useClubHosts', () => ({ useClubHosts: jest.fn() }));

const mockUseHosts = useClubHosts as jest.Mock;

const hostOf = (id: string, patch: Record<string, unknown> = {}) => ({
  user_id: id,
  name: `Host ${id}`,
  photo_url: null,
  phone: null,
  whatsapp: null,
  email: null,
  last_pod_at: '2031-05-01',
  completed_this_month: 1,
  upcoming_count: 0,
  monthly_target: 4,
  score: 25,
  is_inactive: false,
  engagement_status_label: 'New',
  ...patch,
});

const summary = { club_name: 'Smash Club', host_count: 2, inactive_count: 1, inactivity_days: 30 };
const refetch = jest.fn();
const refetchSummary = jest.fn();
const loadMore = jest.fn();

const state = (hosts: Record<string, unknown> = {}, over: Record<string, unknown> = {}) =>
  mockUseHosts.mockReturnValue({
    summary,
    summaryLoading: false,
    summaryError: false,
    refetchSummary,
    hosts: {
      rows: [hostOf('u1'), hostOf('u2', { last_pod_at: null, is_inactive: true })],
      total: 2,
      isLoading: false,
      isLoadingMore: false,
      hasError: false,
      hasMore: false,
      loadMore,
      refetch,
      ...hosts,
    },
    ...over,
  });

beforeEach(() => {
  jest.clearAllMocks();
  state();
});

describe('ClubHostsScreen', () => {
  it('shows the club, the inactive-hosts notice and a row per host', () => {
    renderWithProviders(<ClubHostsScreen />);
    expect(screen.getByTestId('club-hosts-title')).toHaveTextContent('Smash Club');
    expect(screen.getByTestId('club-hosts-inactive-alert')).toBeOnTheScreen();
    expect(screen.getByTestId('club-host-u1-last-pod')).toHaveTextContent(
      'date(2031-05-01)clubAdmin.hosts.colLastPod',
    );
    expect(screen.getByTestId('club-host-u2-last-pod')).toHaveTextContent(
      'clubAdmin.hosts.noPodYetclubAdmin.hosts.colLastPod',
    );
    expect(screen.getByTestId('club-host-u2-inactive')).toBeOnTheScreen();
    expect(mockUseHosts).toHaveBeenLastCalledWith('c1', '');
  });

  it('draws each host as its own card, edged only for an inactive one', () => {
    renderWithProviders(<ClubHostsScreen />);
    const edge = (id: string) =>
      StyleSheet.flatten(screen.getByTestId(`club-host-${id}-card`).props.style).borderTopColor;
    expect(edge('u2')).toBeDefined();
    expect(edge('u2')).not.toEqual(edge('u1'));
  });

  it('searches the hosts on the server', () => {
    renderWithProviders(<ClubHostsScreen />);
    const search = screen.getByTestId('field-club-hosts-search');
    // The pill names itself: no separate label above it, as on mWeb.
    expect(search).toHaveProp('placeholder', 'clubAdmin.hosts.search');
    expect(screen.queryByText('clubAdmin.hosts.search')).toBeNull();
    fireEvent.changeText(search, '  asha ');
    expect(mockUseHosts).toHaveBeenLastCalledWith('c1', 'asha');
  });

  it('opens a host’s page', () => {
    renderWithProviders(<ClubHostsScreen />);
    fireEvent.press(screen.getByTestId('club-host-u2-open'));
    expect(mockNavigate).toHaveBeenCalledWith('ClubHostDetail', { clubId: 'c1', userId: 'u2' });
  });

  it('shows a spinner while the hosts load, not an empty state, and no title before the summary', () => {
    state({ rows: [], total: 0, isLoading: true }, { summary: null, summaryLoading: true });
    renderWithProviders(<ClubHostsScreen />);
    expect(screen.getByTestId('club-hosts-loading')).toBeOnTheScreen();
    expect(screen.queryByTestId('club-hosts-empty')).toBeNull();
    expect(screen.queryByTestId('club-hosts-title')).toBeNull();
    expect(screen.queryByTestId('club-hosts-inactive-alert')).toBeNull();
  });

  it('says the club has no hosts once loaded empty', () => {
    state({ rows: [], total: 0 });
    renderWithProviders(<ClubHostsScreen />);
    expect(screen.getByTestId('club-hosts-empty')).toHaveTextContent('clubAdmin.hosts.noHosts');
  });

  it('says a failed hosts load failed, never that there are none, and retries', () => {
    state({ rows: [], total: 0, hasError: true });
    renderWithProviders(<ClubHostsScreen />);
    expect(screen.queryByTestId('club-hosts-empty')).toBeNull();
    fireEvent.press(screen.getByTestId('club-hosts-error-retry'));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('says a failed summary load failed and retries it', () => {
    state({}, { summary: null, summaryError: true });
    renderWithProviders(<ClubHostsScreen />);
    fireEvent.press(screen.getByTestId('club-hosts-summary-error-retry'));
    expect(refetchSummary).toHaveBeenCalledTimes(1);
  });

  it('loads the next page on request', () => {
    state({ total: 40, hasMore: true });
    renderWithProviders(<ClubHostsScreen />);
    fireEvent.press(screen.getByTestId('club-hosts-more'));
    expect(loadMore).toHaveBeenCalledTimes(1);
  });
});
