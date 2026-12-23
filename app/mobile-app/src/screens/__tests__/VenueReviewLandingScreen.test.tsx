import { Linking } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { VenueReviewTarget } from '@/generated/graphql/graphql';
import {
  VenueFeedbackRecordClickDocument,
  VenueReviewLandingScreenDocument,
} from '@/graphql/venue-feedback';
import { consumePendingVenueFeedback } from '@/navigation/pendingVenueFeedback';
import { VenueReviewLandingScreen } from '@/screens/VenueReviewLandingScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { useAuthStore } from '@/stores/auth.store';
import { renderWithProviders } from '@/utils/test-utils';

/**
 * The page a review QR opens. What matters: the scan is asked once with the
 * link's placement, every guest gets both buttons whatever their state, each
 * press is counted without ever being blocked by the count, Duncit feedback
 * sends a signed-out guest through sign-in first, and a dead link says so.
 */
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockNavigate = jest.fn();
let mockParams: { venueId: string; src?: string; ref?: string } = {
  venueId: 'v1',
  src: 'TABLE',
  ref: 't5',
};
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: mockNavigate, goBack: jest.fn() }),
  useRoute: () => ({ params: mockParams }),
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
const GOOGLE_URL = 'https://search.google.com/local/writereview?placeid=p1';
const landing = (over: Record<string, unknown> = {}) => ({
  venue_id: 'v1',
  venue_name: 'Cafe Nook',
  cover_image_url: 'https://img.example/cover.jpg',
  source: 'TABLE',
  google_review_url: GOOGLE_URL,
  ...over,
});

/** Answers the landing read with `answer`, and each click count with `click`. */
function serve(
  answer: () => unknown,
  click: () => unknown = () => ({ recordVenueReviewClick: true }),
) {
  request.mockImplementation(async (doc: unknown) =>
    doc === VenueFeedbackRecordClickDocument ? click() : answer(),
  );
}
/** DuncitButton reports its state as `aria-disabled` (the repo idiom). */
const isDisabled = (testID: string) => {
  const node = screen.getByTestId(testID);
  return node.props.accessibilityState?.disabled === true || node.props['aria-disabled'] === true;
};
const clicks = () => request.mock.calls.filter(([doc]) => doc === VenueFeedbackRecordClickDocument);

let openURL: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { venueId: 'v1', src: 'TABLE', ref: 't5' };
  useAuthStore.setState({ token: 'jwt' } as never);
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  consumePendingVenueFeedback();
});

describe('VenueReviewLandingScreen', () => {
  it('asks once with the placement, then shows both choices and no rating', async () => {
    serve(() => ({ venueReviewLanding: landing() }));
    renderWithProviders(<VenueReviewLandingScreen />);
    expect(screen.getByTestId('venue-review-loading')).toBeOnTheScreen();
    expect(await screen.findByText('How was your time at Cafe Nook?')).toBeOnTheScreen();
    // The app's own copy read shares the client; the landing itself is asked once.
    expect(
      request.mock.calls.filter(([doc]) => doc === VenueReviewLandingScreenDocument),
    ).toHaveLength(1);
    expect(request).toHaveBeenCalledWith(VenueReviewLandingScreenDocument, {
      venueId: 'v1',
      src: 'TABLE',
      ref: 't5',
    });
    expect(screen.getByTestId('venue-review-cover')).toBeOnTheScreen();
    expect(isDisabled('venue-review-google')).toBe(false);
    expect(screen.getByTestId('venue-review-feedback')).toBeOnTheScreen();
    expect(screen.queryByTestId('venue-review-no-google')).toBeNull();
    expect(
      screen.getByText('Duncit is not endorsed by or affiliated with Google.'),
    ).toBeOnTheScreen();
  });

  it('counts a Google press and opens Google’s own review page', async () => {
    serve(() => ({ venueReviewLanding: landing() }));
    renderWithProviders(<VenueReviewLandingScreen />);
    fireEvent.press(await screen.findByTestId('venue-review-google'));
    await waitFor(() => expect(openURL).toHaveBeenCalledWith(GOOGLE_URL));
    expect(clicks()).toEqual([
      [
        VenueFeedbackRecordClickDocument,
        { venueId: 'v1', target: VenueReviewTarget.Google, src: 'TABLE' },
      ],
    ]);
  });

  it('still opens Google when the count fails, and logs the failure', async () => {
    serve(
      () => ({ venueReviewLanding: landing() }),
      () => {
        throw new Error('offline');
      },
    );
    renderWithProviders(<VenueReviewLandingScreen />);
    fireEvent.press(await screen.findByTestId('venue-review-google'));
    expect(openURL).toHaveBeenCalledWith(GOOGLE_URL);
    await waitFor(() =>
      expect(mockWarn).toHaveBeenCalledWith(
        'venueFeedback',
        'reviewClick',
        expect.objectContaining({ venueId: 'v1', target: VenueReviewTarget.Google }),
      ),
    );
  });

  it('takes a signed-in guest straight to the feedback form', async () => {
    serve(() => ({ venueReviewLanding: landing() }));
    renderWithProviders(<VenueReviewLandingScreen />);
    const feedback = await screen.findByTestId('venue-review-feedback');
    expect(feedback).toHaveProp('accessibilityHint', 'Goes to the venue through Duncit');
    fireEvent.press(feedback);
    expect(mockNavigate).toHaveBeenCalledWith('VenueFeedback', { venueId: 'v1' });
    expect(consumePendingVenueFeedback()).toBeNull();
    await waitFor(() =>
      expect(clicks()).toEqual([
        [
          VenueFeedbackRecordClickDocument,
          { venueId: 'v1', target: VenueReviewTarget.Feedback, src: 'TABLE' },
        ],
      ]),
    );
  });

  it('sends a signed-out guest to sign in, with the form parked for after', async () => {
    useAuthStore.setState({ token: null } as never);
    // A plain venue link, with no placement on it.
    mockParams = { venueId: 'v1' };
    serve(() => ({ venueReviewLanding: landing() }));
    renderWithProviders(<VenueReviewLandingScreen />);
    const feedback = await screen.findByTestId('venue-review-feedback');
    // Both buttons, signed out too.
    expect(isDisabled('venue-review-google')).toBe(false);
    expect(feedback).toHaveProp('accessibilityHint', 'Sign in to give Duncit feedback');
    fireEvent.press(feedback);
    expect(mockNavigate).toHaveBeenCalledWith('Login');
    expect(consumePendingVenueFeedback()).toBe('v1');
    expect(clicks()).toEqual([
      [
        VenueFeedbackRecordClickDocument,
        { venueId: 'v1', target: VenueReviewTarget.Feedback, src: null },
      ],
    ]);
  });

  it('keeps the Google button but turns it off while the venue has no Google page', async () => {
    serve(() => ({
      venueReviewLanding: landing({ google_review_url: null, cover_image_url: '' }),
    }));
    renderWithProviders(<VenueReviewLandingScreen />);
    const google = await screen.findByTestId('venue-review-google');
    expect(isDisabled('venue-review-google')).toBe(true);
    expect(screen.getByTestId('venue-review-no-google')).toHaveTextContent(
      'This venue has not added its Google page yet.',
    );
    expect(screen.queryByTestId('venue-review-cover')).toBeNull();
    fireEvent.press(google);
    expect(openURL).not.toHaveBeenCalled();
    expect(clicks()).toHaveLength(0);
  });

  it('says a link that does not work any more, and logs why', async () => {
    mockParams = { venueId: 'gone' };
    serve(() => {
      throw new Error('Venue not found');
    });
    renderWithProviders(<VenueReviewLandingScreen />);
    expect(await screen.findByTestId('venue-review-not-found')).toHaveTextContent(
      'This review link does not work any more.',
      { exact: false },
    );
    // A link without a placement still asks, with nothing for src / ref.
    expect(request).toHaveBeenCalledWith(VenueReviewLandingScreenDocument, {
      venueId: 'gone',
      src: null,
      ref: null,
    });
    expect(mockWarn).toHaveBeenCalledWith(
      'venueFeedback',
      'landing',
      expect.objectContaining({ venueId: 'gone' }),
    );
  });

  it('ignores an answer that arrives after the guest left', async () => {
    let answer: (value: unknown) => void = () => undefined;
    request.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const view = renderWithProviders(<VenueReviewLandingScreen />);
    view.unmount();
    await act(async () => {
      answer({ venueReviewLanding: landing() });
    });
    // Gone before the answer: the late answer is dropped, nothing is drawn again.
    expect(view.toJSON()).toBeNull();
  });
});
