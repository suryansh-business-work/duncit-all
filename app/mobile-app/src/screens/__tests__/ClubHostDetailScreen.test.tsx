import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { useClubHostDetail } from '@/hooks/useClubHostDetail';
import { ClubHostDetailScreen } from '@/screens/ClubHostDetailScreen';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn(), navigate: jest.fn() }),
  useRoute: () => ({ params: { clubId: 'c1', userId: 'u1' } }),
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
jest.mock('@/hooks/useClubHostDetail', () => ({ useClubHostDetail: jest.fn() }));
// The pods tabs read their own table; they have their own tests.
jest.mock('@/components/club-admin/hosts/HostPodsTabs', () => ({
  HostPodsTabs: ({ clubId, hostId }: { clubId: string; hostId: string }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require('react-native');
    return <Text testID="host-pods-tabs">{`${clubId}/${hostId}`}</Text>;
  },
}));

const mockUseDetail = useClubHostDetail as jest.Mock;

const host = {
  club_name: 'Smash Club',
  name: 'Asha',
  photo_url: null,
  phone: '9876543210',
  whatsapp: null,
  email: null,
  last_pod_at: '2031-05-01',
  completed_this_month: 1,
  upcoming_count: 2,
  monthly_target: 4,
  score: 25,
  is_inactive: true,
  inactivity_days: 30,
  engagement_status_key: 'NEW',
  engagement_note: 'Asked about venues',
  engagement_updated_at: null,
  statuses: [
    { key: 'NEW', label: 'New', is_active: true },
    { key: 'CONTACTED', label: 'Contacted', is_active: true },
  ],
  score_history: [],
};

const refetch = jest.fn();
const state = (over: Record<string, unknown> = {}) => {
  const value = {
    host,
    isLoading: false,
    hasError: false,
    notFound: false,
    refetch,
    saveEngagement: jest.fn().mockResolvedValue(undefined),
    ...over,
  };
  mockUseDetail.mockReturnValue(value);
  return value;
};

beforeEach(() => jest.clearAllMocks());

describe('ClubHostDetailScreen', () => {
  it('shows the host with contacts, score, engagement and pods of this club', () => {
    state();
    renderWithProviders(<ClubHostDetailScreen />);
    expect(mockUseDetail).toHaveBeenCalledWith('c1', 'u1');
    expect(screen.getByTestId('club-host-name')).toHaveTextContent('Asha');
    expect(screen.getByText('clubAdmin.hosts.detailEyebrow:Smash Club')).toBeOnTheScreen();
    expect(screen.getByTestId('club-host-inactive-warning')).toBeOnTheScreen();
    expect(screen.getByTestId('club-host-score')).toBeOnTheScreen();
    expect(screen.getByTestId('field-note').props.value).toBe('Asked about venues');
    expect(screen.getByTestId('host-pods-tabs')).toHaveTextContent('c1/u1');
  });

  it('shows a spinner while the host loads', () => {
    state({ host: null, isLoading: true });
    renderWithProviders(<ClubHostDetailScreen />);
    expect(screen.getByTestId('club-host-loading')).toBeOnTheScreen();
    expect(screen.queryByTestId('club-host-name')).toBeNull();
  });

  it('says a failed load failed and retries', () => {
    state({ host: null, hasError: true });
    renderWithProviders(<ClubHostDetailScreen />);
    expect(screen.queryByTestId('club-host-not-found')).toBeNull();
    fireEvent.press(screen.getByTestId('club-host-error-retry'));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('says the person does not host this club', () => {
    state({ host: null, notFound: true });
    renderWithProviders(<ClubHostDetailScreen />);
    expect(screen.getByTestId('club-host-not-found')).toHaveTextContent('clubAdmin.hosts.notFound');
  });

  it('saves the engagement and confirms it', async () => {
    const detail = state();
    renderWithProviders(<ClubHostDetailScreen />);
    expect(screen.queryByTestId('club-host-saved')).toBeNull();
    fireEvent.press(screen.getByTestId('club-host-engagement-status-CONTACTED'));
    fireEvent.press(screen.getByTestId('club-host-engagement-save'));
    expect(await screen.findByTestId('club-host-saved')).toHaveTextContent('clubAdmin.hosts.saved');
    expect(detail.saveEngagement).toHaveBeenCalledWith({
      status_key: 'CONTACTED',
      note: 'Asked about venues',
    });
  });

  it('shows no confirmation when the server refuses the save', async () => {
    state({ saveEngagement: jest.fn().mockRejectedValue(new Error('Not a host of this club')) });
    renderWithProviders(<ClubHostDetailScreen />);
    fireEvent.press(screen.getByTestId('club-host-engagement-status-CONTACTED'));
    fireEvent.press(screen.getByTestId('club-host-engagement-save'));
    await waitFor(() =>
      expect(screen.getByTestId('club-host-engagement-error')).toHaveTextContent(
        'Not a host of this club',
      ),
    );
    expect(screen.queryByTestId('club-host-saved')).toBeNull();
  });
});
