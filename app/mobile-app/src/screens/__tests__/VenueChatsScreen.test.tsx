import { fireEvent, screen, within } from '@testing-library/react-native';

import { useMyVenues } from '@/hooks/useMyVenues';
import { useVenueChatThreads } from '@/hooks/useVenueChatThreads';
import { VenueChatsScreen } from '@/screens/VenueChatsScreen';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: mockNavigate, goBack: jest.fn() }),
}));
jest.mock('@/hooks/useMyVenues', () => ({ useMyVenues: jest.fn() }));
jest.mock('@/hooks/useVenueChatThreads', () => ({ useVenueChatThreads: jest.fn() }));

const mockedVenues = useMyVenues as jest.Mock;
const mockedThreads = useVenueChatThreads as jest.Mock;
const HALL = { id: 'v1', venue_name: 'Hall', city: 'Pune', status: 'APPROVED' };

const thread = (pod_id: string, pod_title: string) => ({
  pod_id,
  pod_title,
  venue_name: 'Hall',
  host_name: 'Meera',
  host_photo: null,
  last_message: 'See you at six',
  last_message_is_photo: false,
  last_message_at: null,
  unread_count: 0,
});

const inbox = (over: Record<string, unknown> = {}) => ({
  rows: [thread('p1', 'Morning Run'), thread('p2', 'Open Mic')],
  total: 3,
  isLoading: false,
  failed: false,
  loadingMore: false,
  loadMore: jest.fn(() => Promise.resolve()),
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockedVenues.mockReturnValue({
    venues: [HALL],
    venue: HALL,
    venueId: 'v1',
    selectVenue: jest.fn(),
    isLoading: false,
    error: null,
  });
});

describe('VenueChatsScreen', () => {
  it('lists every chat as a row of one card and opens the pod thread', () => {
    const state = inbox();
    mockedThreads.mockReturnValue(state);
    renderWithProviders(<VenueChatsScreen />);

    const card = within(screen.getByTestId('venue-chats-list'));
    // The host names the row; the pod leads the line under it.
    const first = within(card.getByTestId('venue-chat-thread-p1'));
    expect(first.getByText('Meera')).toBeOnTheScreen();
    expect(first.getByText('Morning Run · See you at six')).toBeOnTheScreen();
    fireEvent.press(card.getByTestId('venue-chat-thread-p2'));
    expect(mockNavigate).toHaveBeenCalledWith('VenueChat', { podId: 'p2' });

    fireEvent.press(screen.getByTestId('venue-chats-more'));
    expect(state.loadMore).toHaveBeenCalled();
  });

  it('names a row by its pod, once, when no host is on record', () => {
    mockedThreads.mockReturnValue(
      inbox({ rows: [{ ...thread('p3', 'Quiz Night'), host_name: '' }], total: 1 }),
    );
    renderWithProviders(<VenueChatsScreen />);
    const only = within(screen.getByTestId('venue-chat-thread-p3'));
    expect(only.getByText('Quiz Night')).toBeOnTheScreen();
    expect(only.getByText('See you at six')).toBeOnTheScreen();
    expect(screen.getByTestId('venue-chat-thread-p3').props['aria-label']).toBe('Quiz Night');
  });

  it('says the inbox is empty without drawing a card', () => {
    mockedThreads.mockReturnValue(inbox({ rows: [], total: 0 }));
    renderWithProviders(<VenueChatsScreen />);
    expect(screen.getByTestId('venue-chats-empty')).toBeOnTheScreen();
    expect(screen.queryByTestId('venue-chats-list')).toBeNull();
  });
});
