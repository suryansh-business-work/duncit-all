import { act, fireEvent, screen } from '@testing-library/react-native';

import { EventRequestResponse } from '@/generated/graphql/graphql';
import { useSlotRequestHistory } from '@/hooks/useSlotRequestHistory';
import { useVenueEventRequests } from '@/hooks/useVenueEventRequests';
import { VenueEventRequestsScreen } from '@/screens/VenueEventRequestsScreen';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: jest.fn(), goBack: jest.fn() }),
}));
// The booking queue has its own suite.
jest.mock('@/components/venue-slot-requests/SlotRequestQueue', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: V } = require('react-native');
  return { SlotRequestQueue: () => <V testID="slot-request-queue-stub" /> };
});
jest.mock('@/hooks/useVenueEventRequests', () => ({ useVenueEventRequests: jest.fn() }));
jest.mock('@/hooks/useSlotRequestHistory', () => ({ useSlotRequestHistory: jest.fn() }));

const request = {
  id: 'r1',
  target_id: 'v1',
  target_name: 'Hall',
  requester_name: 'Asha',
  status: 'OPEN',
  created_at: '2026-06-14T10:00:00.000Z',
  note: 'A poetry night',
  offer: null,
  response_note: null,
};

const past = {
  slot_id: 's1',
  pod_title: 'Sunday Jam',
  venue_name: 'Hall',
  decision: 'APPROVED',
  start_at: '2026-06-14T10:00:00.000Z',
  end_at: '2026-06-14T12:00:00.000Z',
  decided_at: null,
  decline_reason: null,
};

beforeEach(() => {
  (useVenueEventRequests as jest.Mock).mockReturnValue({
    rows: [request],
    hasMore: false,
    loadMore: jest.fn(),
    isLoading: false,
    error: null,
    busy: false,
    feedback: null,
    clearFeedback: jest.fn(),
    respond: jest.fn(),
  });
  (useSlotRequestHistory as jest.Mock).mockReturnValue({
    rows: [past],
    isLoading: false,
    error: null,
  });
});

describe('VenueEventRequestsScreen', () => {
  it('opens on bookings, then shows the requests and the history on their tabs', () => {
    renderWithProviders(<VenueEventRequestsScreen />);
    expect(screen.getByTestId('slot-request-queue-stub')).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('venue-event-requests-tab-requests'));
    expect(screen.getByTestId('event-request-r1')).toHaveTextContent(/A poetry night/);
    expect(screen.getByTestId('event-request-r1-accept')).toBeOnTheScreen();
    expect(screen.queryByTestId('slot-request-queue-stub')).toBeNull();

    fireEvent.press(screen.getByTestId('venue-event-requests-tab-history'));
    expect(screen.getByTestId('slot-request-history-s1')).toHaveTextContent(/Sunday Jam/);
    expect(screen.queryByTestId('event-request-r1')).toBeNull();
  });

  it('asks for an optional note before accepting, then sends the answer and closes', async () => {
    const respond = jest.fn().mockResolvedValue(true);
    const inbox = (useVenueEventRequests as jest.Mock)();
    (useVenueEventRequests as jest.Mock).mockReturnValue({ ...inbox, respond });
    renderWithProviders(<VenueEventRequestsScreen />);
    fireEvent.press(screen.getByTestId('venue-event-requests-tab-requests'));

    fireEvent.press(screen.getByTestId('event-request-r1-accept'));
    fireEvent.changeText(screen.getByTestId('field-note'), 'See you then');
    await act(async () => {
      fireEvent.press(screen.getByTestId('event-answer-send'));
    });

    expect(respond).toHaveBeenCalledWith('r1', EventRequestResponse.Accept, 'See you then', null);
    expect(screen.queryByTestId('event-answer-send')).toBeNull();
  });

  it('says when a past request was declined, on what day and why', () => {
    (useSlotRequestHistory as jest.Mock).mockReturnValue({
      rows: [
        {
          ...past,
          slot_id: 's2',
          decision: 'DECLINED',
          decided_at: '2026-06-10T10:00:00.000Z',
          decline_reason: 'Fully booked',
        },
      ],
      isLoading: false,
      error: null,
    });
    renderWithProviders(<VenueEventRequestsScreen />);
    fireEvent.press(screen.getByTestId('venue-event-requests-tab-history'));

    const row = screen.getByTestId('slot-request-history-s2');
    expect(row).toHaveTextContent(/Declined/);
    expect(row).toHaveTextContent(/Decided /);
    expect(row).toHaveTextContent(/Reason: Fully booked/);
  });
});
