import { fireEvent, screen } from '@testing-library/react-native';

import { useClubHostPods } from '@/hooks/useClubHostPods';
import { renderWithProviders } from '@/utils/test-utils';
import { HostPodsTabs } from '../HostPodsTabs';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('@/hooks/useTranslation', () => {
  const t = (key: string) => key;
  return { useTranslation: () => ({ t }) };
});
jest.mock('@/hooks/useClubHostPods', () => ({ useClubHostPods: jest.fn() }));

const mockUsePods = useClubHostPods as jest.Mock;

const pod = (id: string) => ({
  id,
  pod_id: id,
  club_slug: 'jam',
  pod_title: `Pod ${id}`,
  pod_date_time: '2031-05-01T10:00:00.000Z',
  no_of_spots: 10,
  seats_taken: 3,
  host_names: ['Asha'],
  is_active: true,
  is_deleted: false,
  completed_at: null,
  venue_approval_status: 'APPROVED',
  place_label: 'Cafe Jam',
  pod_type: 'PAID',
  pod_amount: 200,
  attendance: { attended_seats: 0, booked_seats: 3, recorded: false },
});

const refetch = jest.fn();
const loadMore = jest.fn();
const state = (over: Record<string, unknown> = {}) =>
  mockUsePods.mockReturnValue({
    rows: [pod('p1'), pod('p2')],
    total: 2,
    isLoading: false,
    isLoadingMore: false,
    hasError: false,
    hasMore: false,
    loadMore,
    refetch,
    ...over,
  });

beforeEach(() => {
  jest.clearAllMocks();
  state();
});

describe('HostPodsTabs', () => {
  it('opens on Upcoming and reads the host’s pods in this club', () => {
    renderWithProviders(<HostPodsTabs clubId="c1" hostId="u1" />);
    expect(mockUsePods).toHaveBeenLastCalledWith('c1', 'u1', 'upcoming');
    expect(screen.getByTestId('club-host-tab-upcoming').props['aria-selected']).toBe(true);
    expect(screen.getByTestId('club-host-pod-p1')).toBeOnTheScreen();
    expect(screen.getByTestId('club-host-pod-p2')).toBeOnTheScreen();
  });

  it('switches to Past', () => {
    renderWithProviders(<HostPodsTabs clubId="c1" hostId="u1" />);
    fireEvent.press(screen.getByTestId('club-host-tab-past'));
    expect(mockUsePods).toHaveBeenLastCalledWith('c1', 'u1', 'past');
    expect(screen.getByTestId('club-host-tab-past').props['aria-selected']).toBe(true);
  });

  it('shows rows read-only and opens the club-scoped pod detail', () => {
    renderWithProviders(<HostPodsTabs clubId="c1" hostId="u1" />);
    expect(screen.queryByTestId('club-host-pod-p1-actions')).toBeNull();
    fireEvent.press(screen.getByTestId('club-host-pod-p2-open'));
    expect(mockNavigate).toHaveBeenCalledWith('ClubPodDetails', { clubId: 'c1', podId: 'p2' });
  });

  it('says there are no upcoming pods, and no past pods on the other tab', () => {
    state({ rows: [], total: 0 });
    renderWithProviders(<HostPodsTabs clubId="c1" hostId="u1" />);
    expect(screen.getByTestId('club-host-pods-empty')).toHaveTextContent(
      'clubAdmin.hosts.noUpcoming',
    );
    fireEvent.press(screen.getByTestId('club-host-tab-past'));
    expect(screen.getByTestId('club-host-pods-empty')).toHaveTextContent('clubAdmin.hosts.noPast');
  });

  it('shows a spinner while loading, not an empty state', () => {
    state({ rows: [], total: 0, isLoading: true });
    renderWithProviders(<HostPodsTabs clubId="c1" hostId="u1" />);
    expect(screen.getByTestId('club-host-pods-loading')).toBeOnTheScreen();
    expect(screen.queryByTestId('club-host-pods-empty')).toBeNull();
  });

  it('says the load failed and retries', () => {
    state({ rows: [], total: 0, hasError: true });
    renderWithProviders(<HostPodsTabs clubId="c1" hostId="u1" />);
    expect(screen.queryByTestId('club-host-pods-empty')).toBeNull();
    fireEvent.press(screen.getByTestId('club-host-pods-error-retry'));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('loads the next page on request', () => {
    state({ total: 30, hasMore: true });
    renderWithProviders(<HostPodsTabs clubId="c1" hostId="u1" />);
    fireEvent.press(screen.getByTestId('club-host-pods-more'));
    expect(loadMore).toHaveBeenCalledTimes(1);
  });
});
