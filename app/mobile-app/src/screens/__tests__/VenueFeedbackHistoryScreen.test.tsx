import { fireEvent, screen } from '@testing-library/react-native';

import { VenueFeedbackHistoryDocument } from '@/graphql/venue-feedback';
import { VenueFeedbackHistoryScreen } from '@/screens/VenueFeedbackHistoryScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

/**
 * The member's own venue feedback. What matters: each one shows its stars and
 * words and opens its venue, an empty history says so, and a failed read is
 * said with a way to try again.
 */
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: mockNavigate, goBack: jest.fn() }),
}));
const mockWarn = jest.fn();
jest.mock('@duncit/logs', () => ({
  logs: {
    mobileApp: {
      warn: (...args: unknown[]) => mockWarn(...args),
      error: jest.fn(),
      info: jest.fn(),
      debug: jest.fn(),
    },
  },
}));

const request = graphqlRequest as jest.Mock;
const row = (id: string, venueId: string, comment: string) => ({
  id,
  venue_id: venueId,
  overall: 4,
  comment,
  created_at: '2026-12-20T13:00:00Z',
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('VenueFeedbackHistoryScreen', () => {
  it('lists each feedback with its stars and words, and opens its venue', async () => {
    request.mockResolvedValue({
      myVenueFeedbackHistory: [row('f1', 'v1', 'Lovely evening'), row('f2', 'v2', '')],
    });
    renderWithProviders(<VenueFeedbackHistoryScreen />);
    expect(screen.getByTestId('venue-feedback-history-loading')).toBeOnTheScreen();
    expect(await screen.findByTestId('venue-feedback-history-f1')).toHaveTextContent(
      /Lovely evening/,
    );
    expect(request).toHaveBeenCalledWith(VenueFeedbackHistoryDocument, undefined, { auth: true });
    expect(screen.getAllByLabelText('4 out of 5 stars')).toHaveLength(2);
    fireEvent.press(screen.getByTestId('venue-feedback-history-open-f2'));
    expect(mockNavigate).toHaveBeenCalledWith('VenueDetails', { venueId: 'v2' });
  });

  it('says when there is no feedback yet', async () => {
    request.mockResolvedValue({ myVenueFeedbackHistory: [] });
    renderWithProviders(<VenueFeedbackHistoryScreen />);
    expect(await screen.findByTestId('venue-feedback-history-empty')).toHaveTextContent(
      'You have not given any venue feedback yet.',
      { exact: false },
    );
  });

  it('says a failed read and tries again', async () => {
    request.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({
      myVenueFeedbackHistory: [row('f1', 'v1', 'Lovely evening')],
    });
    renderWithProviders(<VenueFeedbackHistoryScreen />);
    expect(await screen.findByTestId('venue-feedback-history-error')).toHaveTextContent(
      'This page could not load.',
      { exact: false },
    );
    expect(mockWarn).toHaveBeenCalledWith('venueFeedback', 'history', expect.anything());
    fireEvent.press(screen.getByTestId('venue-feedback-history-error-retry'));
    expect(await screen.findByTestId('venue-feedback-history-f1')).toBeOnTheScreen();
  });
});
