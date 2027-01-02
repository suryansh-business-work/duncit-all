import { act, fireEvent, screen } from '@testing-library/react-native';

import { PodHistoryScreen } from '@/screens/PodHistoryScreen';
import { usePodHistory, usePodHistoryCategories } from '@/hooks/usePodHistory';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/usePodHistory', () => ({
  usePodHistory: jest.fn(),
  usePodHistoryCategories: jest.fn(() => []),
}));
jest.mock('@/hooks/useBookingFacts', () => ({
  useBookingFacts: () => ({ ticket: null, payment: null }),
}));
const mockNavigate = jest.fn();
// The focus callback runs once on mount (as on a real first focus) and is kept
// so a test can bring the screen back to the front.
let mockFocus: (() => void) | null = null;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: mockNavigate, goBack: jest.fn() }),
  useFocusEffect: (cb: () => void) => {
    mockFocus = cb;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('react').useEffect(() => cb(), [cb]);
  },
}));

const mockedUsePodHistory = usePodHistory as jest.Mock;
const mockedCategories = usePodHistoryCategories as jest.Mock;

const item = (id: string, superId: string, categoryId: string) =>
  ({
    id,
    pod_id: `p-${id}`,
    status: 'JOINED',
    joined_at: '2026-06-01T10:00:00Z',
    pod: {
      pod_title: `Pod ${id}`,
      pod_date_time: `2026-06-0${id}T10:00:00Z`,
      pod_amount: Number(id),
      club: { id: `club-${id}`, super_category_id: superId, category_id: categoryId },
    },
  }) as never;

const categories = [
  { id: 's1', name: 'For You', level: 'SUPER', parent_id: null },
  { id: 's2', name: 'For Your Pet', level: 'SUPER', parent_id: null },
  { id: 'c1', name: 'Sports', level: 'CATEGORY', parent_id: 's1' },
  { id: 'c2', name: 'Pet Fitness', level: 'CATEGORY', parent_id: 's2' },
] as never;

beforeEach(() => {
  mockFocus = null;
  mockNavigate.mockClear();
  mockedUsePodHistory.mockReset();
  mockedCategories.mockReset().mockReturnValue(categories);
});

describe('PodHistoryScreen', () => {
  it('shows the tips loader while fetching', () => {
    mockedUsePodHistory.mockReturnValue({ uniqueItems: [], isLoading: true });
    renderWithProviders(<PodHistoryScreen />);
    expect(screen.getByTestId('pod-history-loading')).toBeOnTheScreen();
    expect(screen.getByTestId('pod-history-loading-tip')).toHaveTextContent(
      'Tap any pod you joined to see its refund status and full timeline.',
    );
  });

  it('surfaces a fetch error', () => {
    mockedUsePodHistory.mockReturnValue({
      uniqueItems: [],
      isLoading: false,
      error: new Error('boom'),
    });
    renderWithProviders(<PodHistoryScreen />);
    expect(screen.getByTestId('pod-history-error')).toHaveTextContent('boom');
  });

  it('shows the empty state and no filter toolbar when there is no history', () => {
    mockedUsePodHistory.mockReturnValue({ uniqueItems: [], isLoading: false });
    renderWithProviders(<PodHistoryScreen />);
    expect(screen.getByTestId('pod-history-empty')).toBeOnTheScreen();
    expect(screen.queryByTestId('pod-history-filter-button')).toBeNull();
  });

  it('opens the venue feedback the member gave, from their past pods', () => {
    mockedUsePodHistory.mockReturnValue({ uniqueItems: [], isLoading: false });
    renderWithProviders(<PodHistoryScreen />);
    const link = screen.getByTestId('venue-feedback-history-link');
    expect(link).toHaveProp('aria-label', 'Your venue feedback');
    fireEvent.press(link);
    expect(mockNavigate).toHaveBeenCalledWith('VenueFeedbackHistory');
  });

  it('re-reads the history when the screen comes back to the front, not on first focus', () => {
    const refetch = jest.fn().mockResolvedValue(undefined);
    mockedUsePodHistory.mockReturnValue({ uniqueItems: [], isLoading: false, refetch });
    renderWithProviders(<PodHistoryScreen />);
    // The hook already fetched on mount — the first focus does not fetch again.
    expect(refetch).not.toHaveBeenCalled();
    act(() => mockFocus?.());
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('lists pods and navigates to details on tap', () => {
    mockedUsePodHistory.mockReturnValue({
      uniqueItems: [item('1', 's1', 'c1'), item('2', 's2', 'c2')],
      isLoading: false,
    });
    renderWithProviders(<PodHistoryScreen />);
    expect(screen.getByText('Pod 1')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('pod-history-card-2'));
    expect(mockNavigate).toHaveBeenCalledWith('PodHistoryDetails', { membershipId: '2' });
  });

  it('filters by Super Category → Category (cascading) and resets', () => {
    mockedUsePodHistory.mockReturnValue({
      uniqueItems: [item('1', 's1', 'c1'), item('2', 's2', 'c2')],
      isLoading: false,
    });
    renderWithProviders(<PodHistoryScreen />);

    fireEvent.press(screen.getByTestId('pod-history-filter-button'));
    // Category is gated until a Super is chosen.
    expect(screen.getByTestId('ph-cat-hint')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('ph-super-s1'));
    // Now only "For You" pods remain and its categories are selectable.
    expect(screen.queryByText('Pod 2')).toBeNull();
    fireEvent.press(screen.getByTestId('ph-cat-c1'));
    expect(screen.getByText('Pod 1')).toBeOnTheScreen();

    // Re-tapping a selected chip clears it (category then super → hint returns).
    fireEvent.press(screen.getByTestId('ph-cat-c1'));
    fireEvent.press(screen.getByTestId('ph-super-s1'));
    expect(screen.getByTestId('ph-cat-hint')).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('pod-history-filter-reset'));
    expect(screen.getByText('Pod 2')).toBeOnTheScreen();
  });

  it('narrows the list to the pods matching the typed search', () => {
    mockedUsePodHistory.mockReturnValue({
      uniqueItems: [item('1', 's1', 'c1'), item('2', 's2', 'c2')],
      isLoading: false,
    });
    renderWithProviders(<PodHistoryScreen />);

    fireEvent.changeText(screen.getByTestId('pod-history-search'), 'Pod 2');

    expect(screen.getByTestId('pod-history-search')).toHaveProp('value', 'Pod 2');
    expect(screen.getByText('Pod 2')).toBeOnTheScreen();
    expect(screen.queryByText('Pod 1')).toBeNull();
  });

  it('shows the no-match empty state when filters exclude everything', () => {
    mockedUsePodHistory.mockReturnValue({ uniqueItems: [item('1', 's1', 'c1')], isLoading: false });
    renderWithProviders(<PodHistoryScreen />);
    fireEvent.press(screen.getByTestId('pod-history-filter-button'));
    fireEvent.press(screen.getByTestId('ph-super-s2')); // no pods under "For Your Pet"
    expect(screen.getByTestId('pod-history-no-match')).toBeOnTheScreen();
  });

  it('counts each tab and shows only its bookings', () => {
    mockedUsePodHistory.mockReturnValue({
      uniqueItems: [
        item('1', 's1', 'c1'),
        { ...(item('2', 's2', 'c2') as object), status: 'BACKED_OUT' },
      ],
      isLoading: false,
    });
    renderWithProviders(<PodHistoryScreen />);
    expect(screen.getByTestId('pod-history-tab-all').props['aria-label']).toBe('All 2');
    expect(screen.getByTestId('pod-history-tab-upcoming').props['aria-label']).toBe('Upcoming 0');

    fireEvent.press(screen.getByTestId('pod-history-tab-backed_out'));
    expect(screen.getByText('Pod 2')).toBeOnTheScreen();
    expect(screen.queryByText('Pod 1')).toBeNull();

    fireEvent.press(screen.getByTestId('pod-history-tab-upcoming'));
    expect(screen.getByTestId('pod-history-no-match')).toBeOnTheScreen();
  });

  it('opens a booking from the list of another sort', () => {
    mockedUsePodHistory.mockReturnValue({
      uniqueItems: [item('1', 's1', 'c1'), item('2', 's2', 'c2')],
      isLoading: false,
    });
    renderWithProviders(<PodHistoryScreen />);
    fireEvent.press(screen.getByTestId('pod-history-sort-button'));
    fireEvent.press(screen.getByTestId('ph-sort-DATE_ASC'));
    expect(screen.queryByText('June 2026')).toBeNull();
    fireEvent.press(screen.getByTestId('pod-history-card-1'));
    expect(mockNavigate).toHaveBeenCalledWith('PodHistoryDetails', { membershipId: '1' });
  });

  it('sorts via the sort sheet', () => {
    mockedUsePodHistory.mockReturnValue({
      uniqueItems: [item('1', 's1', 'c1'), item('2', 's2', 'c2')],
      isLoading: false,
    });
    renderWithProviders(<PodHistoryScreen />);
    fireEvent.press(screen.getByTestId('pod-history-sort-button'));
    fireEvent.press(screen.getByTestId('ph-sort-PRICE_ASC'));
    // Sheet closed after pick; the list is still shown.
    expect(screen.getByText('Pod 1')).toBeOnTheScreen();
  });

  it('closes the filter and sort sheets from their close buttons', () => {
    mockedUsePodHistory.mockReturnValue({ uniqueItems: [item('1', 's1', 'c1')], isLoading: false });
    renderWithProviders(<PodHistoryScreen />);
    fireEvent.press(screen.getByTestId('pod-history-filter-button'));
    fireEvent.press(screen.getByTestId('pod-history-filter-close'));
    fireEvent.press(screen.getByTestId('pod-history-filter-button'));
    fireEvent.press(screen.getByTestId('pod-history-filter-done'));
    fireEvent.press(screen.getByTestId('pod-history-sort-button'));
    fireEvent.press(screen.getByTestId('pod-history-sort-close'));
    expect(screen.getByText('Pod 1')).toBeOnTheScreen();
  });
});
