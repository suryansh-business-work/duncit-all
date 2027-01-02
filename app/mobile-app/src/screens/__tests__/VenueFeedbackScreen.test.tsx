import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { ScrollView } from 'react-native';

import { VenueFeedbackCategory, VenueFeedbackExperience } from '@/generated/graphql/graphql';
import { VenueFeedbackFormDocument, VenueFeedbackSubmitDocument } from '@/graphql/venue-feedback';
import { VenueFeedbackScreen } from '@/screens/VenueFeedbackScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { useAuthStore } from '@/stores/auth.store';
import { renderWithProviders } from '@/utils/test-utils';

/**
 * A guest's Duncit feedback on a venue. What matters: only visits the server
 * lists can be rated, the overall stars are required, the categories are the
 * venue's own, feedback already given opens as itself and is edited, what is
 * sent is exactly the shared input, and a refusal is said in the server's words.
 */
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: jest.fn(), goBack: jest.fn() }),
  useRoute: () => ({ params: { venueId: 'v1' } }),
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
const visit = (id: string, title: string) => ({
  experience: 'ATTENDANCE',
  experience_id: id,
  title,
  at: '2026-12-20T13:00:00Z',
});
const given = {
  id: 'f1',
  experience_id: 'pod2',
  overall: 2,
  categories: [{ category: 'SERVICE', rating: 1 }],
  comment: 'Slow at the counter',
  tags: ['slow', 'legacy-note'],
  follow_up_consent: true,
};
const mine = (over: Record<string, unknown> = {}) => ({
  venue_id: 'v1',
  categories: ['FOOD_BEVERAGE', 'SERVICE'],
  eligible: [visit('pod1', 'Board games night'), visit('pod2', 'Pottery evening')],
  given: [],
  ...over,
});

/** Answers each read with the next of `reads` (the last one stays), and the send with `send`. */
function serve(
  reads: unknown[],
  send: () => unknown = () => ({ submitVenueFeedback: { id: 'f9' } }),
) {
  let count = 0;
  request.mockImplementation(async (doc: unknown) => {
    if (doc === VenueFeedbackSubmitDocument) return send();
    const answer = reads[Math.min(count, reads.length - 1)];
    count += 1;
    if (answer instanceof Error) throw answer;
    return { myVenueFeedback: answer };
  });
}
const sends = () => request.mock.calls.filter(([doc]) => doc === VenueFeedbackSubmitDocument);
/** A note chip reports its state to native readers and to Native Web — either says it. */
const picked = (testID: string) => {
  const { props } = screen.getByTestId(testID);
  return props.accessibilityState?.selected === true || props['aria-pressed'] === true;
};
const checked = (testID: string) => screen.getByTestId(testID).props['aria-checked'];

beforeEach(() => {
  jest.clearAllMocks();
  useAuthStore.setState({ token: 'jwt' } as never);
});

describe('VenueFeedbackScreen', () => {
  it('opens on the first visit with the venue’s own categories', async () => {
    serve([mine()]);
    renderWithProviders(<VenueFeedbackScreen />);
    expect(screen.getByTestId('venue-feedback-loading')).toBeOnTheScreen();
    expect(await screen.findByTestId('venue-feedback-form')).toBeOnTheScreen();
    expect(request).toHaveBeenCalledWith(
      VenueFeedbackFormDocument,
      { venueId: 'v1' },
      { auth: true },
    );
    expect(checked('venue-feedback-visit-pod1')).toBe(true);
    expect(checked('venue-feedback-visit-pod2')).toBe(false);
    expect(screen.getByText('Food & drinks')).toBeOnTheScreen();
    expect(screen.getByText('Service')).toBeOnTheScreen();
    expect(screen.queryByText('Cleanliness')).toBeNull();
    expect(screen.queryByTestId('venue-feedback-editing')).toBeNull();
    expect(screen.getByTestId('venue-feedback-submit')).toHaveProp('aria-label', 'Send feedback');
    // Follow-up is a consent: it starts off.
    expect(screen.getByTestId('venue-feedback-follow-up-switch')).toHaveProp('value', false);
  });

  it('pins Send under the scroll, which keeps room for it', async () => {
    serve([mine()]);
    renderWithProviders(<VenueFeedbackScreen />);
    const submit = await screen.findByTestId('venue-feedback-submit');
    const bar = screen.getByTestId('venue-feedback-send-bar');
    expect(bar).toContainElement(submit);
    expect(screen.getByTestId('venue-feedback-form')).not.toContainElement(submit);
    const padding = () =>
      screen.UNSAFE_getAllByType(ScrollView)[0]?.props.contentContainerStyle.paddingBottom;
    const before = padding();
    fireEvent(bar, 'layout', { nativeEvent: { layout: { height: 90 } } });
    expect(padding()).toBe(before + 90);
  });

  it('refuses to send without overall stars', async () => {
    serve([mine()]);
    renderWithProviders(<VenueFeedbackScreen />);
    fireEvent.press(await screen.findByTestId('venue-feedback-submit'));
    expect(await screen.findByTestId('venue-feedback-overall-error')).toHaveTextContent(
      'Choose a star rating',
    );
    expect(sends()).toHaveLength(0);
  });

  it('sends exactly the shared input, says so and reads the feedback again', async () => {
    serve([mine()]);
    renderWithProviders(<VenueFeedbackScreen />);
    const fourStars = await screen.findByTestId('venue-feedback-overall-4');
    expect(fourStars).toHaveProp('aria-label', '4 out of 5 stars');
    fireEvent.press(fourStars);
    fireEvent.press(screen.getByTestId('venue-feedback-FOOD_BEVERAGE-5'));
    fireEvent.changeText(screen.getByLabelText('Anything else? (optional)'), '  Lovely evening ');
    fireEvent.press(screen.getByTestId('venue-feedback-tag-friendly'));
    fireEvent.press(screen.getByTestId('venue-feedback-tag-tasty'));
    // A second press takes a note back off.
    fireEvent.press(screen.getByTestId('venue-feedback-tag-tasty'));
    fireEvent(screen.getByTestId('venue-feedback-follow-up-switch'), 'valueChange', true);
    fireEvent.press(screen.getByTestId('venue-feedback-submit'));

    expect(await screen.findByTestId('venue-feedback-sent')).toHaveTextContent(
      'Thank you. Your feedback was sent to the venue.',
    );
    expect(sends()).toEqual([
      [
        VenueFeedbackSubmitDocument,
        {
          input: {
            venue_id: 'v1',
            experience: VenueFeedbackExperience.Attendance,
            experience_id: 'pod1',
            overall: 4,
            categories: [{ category: VenueFeedbackCategory.FoodBeverage, rating: 5 }],
            comment: 'Lovely evening',
            tags: ['friendly'],
            follow_up_consent: true,
          },
        },
        { auth: true },
      ],
    ]);
    await waitFor(() =>
      expect(request.mock.calls.filter(([doc]) => doc === VenueFeedbackFormDocument)).toHaveLength(
        2,
      ),
    );
  });

  it('opens feedback already given as itself, edits it and keeps that visit', async () => {
    serve([mine({ given: [given] }), mine({ given: [{ ...given, overall: 3 }] })]);
    renderWithProviders(<VenueFeedbackScreen />);
    fireEvent.press(await screen.findByTestId('venue-feedback-visit-pod2'));
    expect(await screen.findByTestId('venue-feedback-editing')).toHaveTextContent(
      'You already gave feedback on this visit. Sending again updates it.',
    );
    expect(checked('venue-feedback-visit-pod2')).toBe(true);
    expect(checked('venue-feedback-overall-2')).toBe(true);
    expect(checked('venue-feedback-SERVICE-1')).toBe(true);
    expect(screen.getByLabelText('Anything else? (optional)')).toHaveProp(
      'value',
      'Slow at the counter',
    );
    expect(picked('venue-feedback-tag-slow')).toBe(true);
    expect(screen.getByTestId('venue-feedback-submit')).toHaveProp('aria-label', 'Update feedback');

    fireEvent.press(screen.getByTestId('venue-feedback-overall-3'));
    fireEvent.press(screen.getByTestId('venue-feedback-submit'));
    expect(await screen.findByTestId('venue-feedback-sent')).toBeOnTheScreen();
    expect(sends()[0]?.[1]).toEqual({
      input: expect.objectContaining({
        experience_id: 'pod2',
        overall: 3,
        categories: [{ category: VenueFeedbackCategory.Service, rating: 1 }],
        // A note this app does not know is kept as it was.
        tags: ['slow', 'legacy-note'],
        follow_up_consent: true,
      }),
    });
    // Read again after the send, the visit being edited keeps its place, showing what is stored.
    await waitFor(() =>
      expect(request.mock.calls.filter(([doc]) => doc === VenueFeedbackFormDocument)).toHaveLength(
        2,
      ),
    );
    expect(checked('venue-feedback-visit-pod2')).toBe(true);
    expect(checked('venue-feedback-overall-3')).toBe(true);
    expect(screen.getByTestId('venue-feedback-editing')).toBeOnTheScreen();
  });

  it('falls back to the first visit when the one picked is no longer listed', async () => {
    serve([mine(), mine({ eligible: [visit('pod1', 'Board games night')] })]);
    renderWithProviders(<VenueFeedbackScreen />);
    fireEvent.press(await screen.findByTestId('venue-feedback-visit-pod2'));
    fireEvent.press(screen.getByTestId('venue-feedback-overall-5'));
    fireEvent.press(screen.getByTestId('venue-feedback-submit'));
    expect(await screen.findByTestId('venue-feedback-sent')).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByTestId('venue-feedback-visit-pod2')).toBeNull());
    expect(checked('venue-feedback-visit-pod1')).toBe(true);
    // A fresh start on that visit.
    expect(checked('venue-feedback-overall-5')).toBe(false);
  });

  it('stops at the note limit, counting notes saved earlier', async () => {
    const full = ['legacy-note', 'friendly', 'clean', 'tasty', 'cosy', 'slow', 'noisy', 'crowded'];
    serve([mine({ given: [{ ...given, experience_id: 'pod1', tags: full }] })]);
    renderWithProviders(<VenueFeedbackScreen />);
    const pricey = await screen.findByTestId('venue-feedback-tag-pricey');
    fireEvent.press(pricey);
    expect(picked('venue-feedback-tag-pricey')).toBe(false);
    fireEvent.press(screen.getByTestId('venue-feedback-tag-friendly'));
    expect(picked('venue-feedback-tag-friendly')).toBe(false);
    fireEvent.press(screen.getByTestId('venue-feedback-tag-pricey'));
    expect(picked('venue-feedback-tag-pricey')).toBe(true);
  });

  it('says why the server refused, in its own words', async () => {
    const reason = 'You can give feedback only on a visit you checked in to in the last 60 days';
    serve([mine()], () => {
      throw new Error(reason);
    });
    renderWithProviders(<VenueFeedbackScreen />);
    fireEvent.press(await screen.findByTestId('venue-feedback-overall-5'));
    fireEvent.press(screen.getByTestId('venue-feedback-submit'));
    expect(await screen.findByTestId('venue-feedback-failed')).toHaveTextContent(reason);
    expect(screen.queryByTestId('venue-feedback-sent')).toBeNull();
    expect(mockWarn).toHaveBeenCalledWith(
      'venueFeedback',
      'submit',
      expect.objectContaining({ venueId: 'v1' }),
    );
  });

  it('falls back to its own words when the failure carries none', async () => {
    serve([mine()], () => Promise.reject('offline'));
    renderWithProviders(<VenueFeedbackScreen />);
    fireEvent.press(await screen.findByTestId('venue-feedback-overall-1'));
    fireEvent.press(screen.getByTestId('venue-feedback-submit'));
    expect(await screen.findByTestId('venue-feedback-failed')).toHaveTextContent(
      'Your feedback was not sent. Please try again.',
    );
  });

  it('says when feedback opens when there is no visit to rate', async () => {
    serve([mine({ eligible: [], given: [given], categories: [] })]);
    renderWithProviders(<VenueFeedbackScreen />);
    expect(await screen.findByTestId('venue-feedback-not-eligible')).toHaveTextContent(
      /You can give feedback here after you check in to a pod at this venue\.Feedback is open for 60 days after your visit\./,
    );
    expect(screen.queryByTestId('venue-feedback-form')).toBeNull();
  });

  it('rates only overall where the venue has no categories', async () => {
    serve([mine({ categories: [] })]);
    renderWithProviders(<VenueFeedbackScreen />);
    expect(await screen.findByTestId('venue-feedback-form')).toBeOnTheScreen();
    expect(screen.queryByText('Rate the details (optional)')).toBeNull();
  });

  it('says a failed read and tries again', async () => {
    serve([new Error('offline'), mine()]);
    renderWithProviders(<VenueFeedbackScreen />);
    expect(await screen.findByTestId('venue-feedback-load-error')).toHaveTextContent(
      'This page could not load.',
      { exact: false },
    );
    expect(mockWarn).toHaveBeenCalledWith('venueFeedback', 'form', expect.anything());
    fireEvent.press(screen.getByTestId('venue-feedback-load-error-retry'));
    expect(await screen.findByTestId('venue-feedback-form')).toBeOnTheScreen();
  });
});
