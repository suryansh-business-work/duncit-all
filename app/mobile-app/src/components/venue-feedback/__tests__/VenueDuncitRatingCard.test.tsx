import { act, fireEvent, screen } from '@testing-library/react-native';

import { VenueDuncitRatingCard } from '@/components/venue-feedback/VenueDuncitRatingCard';
import { VenueDuncitRatingCardDocument } from '@/graphql/venue-feedback';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

/**
 * The Duncit rating on a venue's page. What matters: it is Duncit's number
 * and says so (never Google's), a venue nobody rated says that instead of a
 * zero, recent words are shown, and "Rate this venue" opens the form. Nothing
 * shows while it loads, when it cannot be read, or after the page has gone.
 */
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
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
const rating = (over: Record<string, unknown> = {}) => ({
  venue_id: 'v1',
  average: 4.25,
  count: 12,
  recent: [
    { id: 'r1', overall: 5, comment: 'Lovely staff', created_at: '2026-12-20T13:00:00Z' },
    { id: 'r2', overall: 3, comment: '', created_at: '2026-12-19T13:00:00Z' },
  ],
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('VenueDuncitRatingCard', () => {
  it('shows the Duncit average, what it is made of and recent words', async () => {
    request.mockResolvedValue({ venueDuncitRating: rating() });
    renderWithProviders(<VenueDuncitRatingCard venueId="v1" />);
    expect(screen.queryByTestId('venue-duncit-rating')).toBeNull();
    expect(await screen.findByTestId('venue-duncit-rating-average')).toHaveTextContent('4.3');
    expect(request).toHaveBeenCalledWith(VenueDuncitRatingCardDocument, { venueId: 'v1' });
    expect(screen.getByText('12 Duncit ratings')).toBeOnTheScreen();
    expect(screen.getByText(/Google reviews are not part of it\./)).toBeOnTheScreen();
    expect(screen.getByTestId('venue-duncit-rating-recent-r1')).toHaveTextContent(/Lovely staff/);
    expect(screen.getByTestId('venue-duncit-rating-recent-r2')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('venue-duncit-rating-rate'));
    expect(mockNavigate).toHaveBeenCalledWith('VenueFeedback', { venueId: 'v1' });
  });

  it('says nobody has rated yet instead of a zero, and still offers to rate', async () => {
    request.mockResolvedValue({ venueDuncitRating: rating({ average: 0, count: 0, recent: [] }) });
    renderWithProviders(<VenueDuncitRatingCard venueId="v1" />);
    expect(await screen.findByTestId('venue-duncit-rating-none')).toHaveTextContent(
      'No Duncit ratings yet',
    );
    expect(screen.queryByTestId('venue-duncit-rating-average')).toBeNull();
    expect(screen.queryByText('Recent feedback')).toBeNull();
    expect(screen.getByTestId('venue-duncit-rating-rate')).toBeOnTheScreen();
  });

  it('stays out of the way when the rating cannot be read', async () => {
    request.mockRejectedValue(new Error('offline'));
    renderWithProviders(<VenueDuncitRatingCard venueId="v1" />);
    await act(async () => undefined);
    expect(screen.queryByTestId('venue-duncit-rating')).toBeNull();
    expect(mockWarn).toHaveBeenCalledWith(
      'venueFeedback',
      'rating',
      expect.objectContaining({ venueId: 'v1' }),
    );
  });

  it('ignores an answer that arrives after the page has gone', async () => {
    let answer: (value: unknown) => void = () => undefined;
    request.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const view = renderWithProviders(<VenueDuncitRatingCard venueId="v1" />);
    view.unmount();
    await act(async () => {
      answer({ venueDuncitRating: rating() });
    });
    // Gone before the answer: the late answer is dropped, nothing is drawn again.
    expect(view.toJSON()).toBeNull();
  });
});
