import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { VenueReplyStyle } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import { answerFrom } from '../../cameras/__fixtures__/cameras';
import {
  GOOGLE_CONNECTED,
  REVIEW_ANSWERED,
  REVIEW_UNANSWERED,
  SETTINGS,
} from '../__fixtures__/reputation';
import {
  VenueSmartReputationDeleteReplyDocument,
  VenueSmartReputationDraftReplyDocument,
  VenueSmartReputationSaveReplyDocument,
} from '../mutations';
import {
  VenueSmartReputationGoogleReviewsDocument,
  VenueSmartReputationGoogleStateDocument,
  VenueSmartReputationSettingsDocument,
} from '../queries';
import { ReviewsSection } from '../reviews/ReviewsSection';

const mockRequest = jest.fn();
let mockFlags: { key: string; enabled: boolean }[] | undefined;
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));

const PAGE = { reviews: [REVIEW_ANSWERED, REVIEW_UNANSWERED], next_page_token: null };
const ANSWERED_ID = `reputation-review-${REVIEW_ANSWERED.name}`;
const UNANSWERED_ID = `reputation-review-${REVIEW_UNANSWERED.name}`;

const serve = (more: [unknown, unknown][] = [], settings: unknown = SETTINGS) =>
  mockRequest.mockImplementation(
    answerFrom(
      new Map<unknown, unknown>([
        [VenueSmartReputationGoogleStateDocument, { venueGoogleStatus: GOOGLE_CONNECTED }],
        [VenueSmartReputationSettingsDocument, { venueReputationSettings: settings }],
        [VenueSmartReputationGoogleReviewsDocument, { venueGoogleReviews: PAGE }],
        ...more,
      ]),
    ),
  );
const reviewAsks = () =>
  mockRequest.mock.calls
    .filter(([doc]) => doc === VenueSmartReputationGoogleReviewsDocument)
    .map(([, vars]) => vars);
const render = () => renderWithProviders(<ReviewsSection venueId="v1" />);
const press = async (testID: string) => {
  const target = screen.getByTestId(testID);
  await act(async () => {
    fireEvent.press(target);
  });
};

beforeEach(() => {
  mockRequest.mockReset();
  mockFlags = on(VENUE_SMART_FLAGS.REPUTATION_AI);
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});
function on(...keys: string[]) {
  return keys.map((key) => ({ key, enabled: true }));
}

describe('Google reviews', () => {
  it('lists each review with its stars, words and reply, unnamed and wordless ones plainly', async () => {
    serve();
    render();
    const answered = await screen.findByTestId(ANSWERED_ID);
    expect(within(answered).getByText('Asha')).toBeTruthy();
    expect(within(answered).getByLabelText('5 stars')).toBeTruthy();
    expect(within(answered).getByText('Lovely coffee')).toBeTruthy();
    expect(within(answered).getByText('Thank you, Asha!')).toBeTruthy();
    expect(within(answered).getByLabelText('Edit reply: Asha')).toBeTruthy();
    const unanswered = screen.getByTestId(UNANSWERED_ID);
    expect(within(unanswered).getByText('A Google user')).toBeTruthy();
    expect(within(unanswered).getByText('Rating only, no text.')).toBeTruthy();
    expect(within(unanswered).queryByText('Your reply')).toBeNull();
    expect(screen.queryByTestId(`${UNANSWERED_ID}-delete`)).toBeNull();
    expect(screen.queryByTestId('reputation-reviews-more')).toBeNull();
  });

  it('filters to unanswered reviews and by stars', async () => {
    serve();
    render();
    await screen.findByTestId(ANSWERED_ID);
    expect(reviewAsks()[0]).toEqual({
      venue_id: 'v1',
      page_token: null,
      unanswered_only: false,
      rating: null,
    });
    fireEvent(screen.getByTestId('reputation-reviews-unanswered-switch'), 'valueChange', true);
    await waitFor(() => expect(reviewAsks().at(-1)).toMatchObject({ unanswered_only: true }));
    fireEvent.press(await screen.findByTestId('reputation-reviews-rating-2'));
    await waitFor(() =>
      expect(reviewAsks().at(-1)).toMatchObject({ unanswered_only: true, rating: 2 }),
    );
    fireEvent.press(await screen.findByTestId('reputation-reviews-rating-all'));
    await waitFor(() => expect(reviewAsks().at(-1)).toMatchObject({ rating: null }));
    expect(await screen.findByTestId(ANSWERED_ID)).toBeTruthy();
  });

  it('shows more a page at a time, and says so when the next page fails', async () => {
    const next = { reviews: [{ ...REVIEW_UNANSWERED, name: 'reviews/c' }], next_page_token: null };
    serve([
      [
        VenueSmartReputationGoogleReviewsDocument,
        (vars: { page_token: string | null }) =>
          vars.page_token
            ? { venueGoogleReviews: next }
            : { venueGoogleReviews: { ...PAGE, next_page_token: 'p2' } },
      ],
    ]);
    render();
    await screen.findByTestId('reputation-reviews-more');
    await press('reputation-reviews-more');
    expect(reviewAsks().at(-1)).toMatchObject({ page_token: 'p2' });
    expect(screen.getByTestId('reputation-review-reviews/c')).toBeTruthy();
    expect(screen.getByTestId(ANSWERED_ID)).toBeTruthy();
    expect(screen.queryByTestId('reputation-reviews-more')).toBeNull();
  });

  it('keeps the page and explains when Show more fails', async () => {
    serve([
      [
        VenueSmartReputationGoogleReviewsDocument,
        (vars: { page_token: string | null }) =>
          vars.page_token
            ? Promise.reject(new Error(''))
            : { venueGoogleReviews: { ...PAGE, next_page_token: 'p2' } },
      ],
    ]);
    render();
    await screen.findByTestId('reputation-reviews-more');
    await press('reputation-reviews-more');
    expect(screen.getByTestId('reputation-reviews-more-error')).toHaveTextContent(
      'That did not work. Please try again.',
    );
    expect(screen.getByTestId('reputation-reviews-more')).toBeTruthy();
  });

  it('says so when Google has no review to show', async () => {
    serve([
      [
        VenueSmartReputationGoogleReviewsDocument,
        { venueGoogleReviews: { reviews: [], next_page_token: null } },
      ],
    ]);
    render();
    expect(await screen.findByTestId('reputation-reviews-empty')).toHaveTextContent(
      'No Google reviews to show.',
    );
  });

  it('saves a written reply for approval, asking for words first', async () => {
    mockFlags = undefined;
    serve([[VenueSmartReputationSaveReplyDocument, { saveVenueReviewReply: { id: 'r9' } }]]);
    render();
    fireEvent.press(await screen.findByTestId(`${UNANSWERED_ID}-write`));
    expect(
      within(screen.getByTestId('reputation-reply-dialog')).getByText('Write a reply'),
    ).toBeTruthy();
    expect(screen.queryByTestId('reputation-reply-draft')).toBeNull();
    await press('reputation-reply-save');
    expect(screen.getByTestId('text-error')).toHaveTextContent('Write a reply first');
    fireEvent.changeText(screen.getByTestId('field-text'), '  Sorry, we will do better.  ');
    await press('reputation-reply-save');
    expect(mockRequest).toHaveBeenCalledWith(
      VenueSmartReputationSaveReplyDocument,
      { venue_id: 'v1', review_name: REVIEW_UNANSWERED.name, text: 'Sorry, we will do better.' },
      { auth: true },
    );
    expect(screen.queryByTestId('reputation-reply-dialog')).toBeNull();
    expect(screen.getByTestId('reputation-reviews-done')).toHaveTextContent(
      'Saved. Approve it to post it on Google.',
    );
    expect(screen.getByTestId(`${UNANSWERED_ID}-pending`)).toHaveTextContent(
      'A reply is waiting for approval',
    );
  });

  it('keeps the dialog open with the reason when saving fails, and clears it on Cancel', async () => {
    serve([
      [VenueSmartReputationSaveReplyDocument, new Error('Keep the reply under 4000 characters')],
    ]);
    render();
    fireEvent.press(await screen.findByTestId(`${ANSWERED_ID}-write`));
    expect(
      within(screen.getByTestId('reputation-reply-dialog')).getByText('Edit reply'),
    ).toBeTruthy();
    expect(screen.getByTestId('field-text').props.value).toBe('Thank you, Asha!');
    await press('reputation-reply-save');
    expect(screen.getByTestId('reputation-reply-error')).toHaveTextContent(
      'Keep the reply under 4000 characters',
    );
    fireEvent.press(screen.getByTestId('reputation-reply-cancel'));
    expect(screen.queryByTestId('reputation-reply-dialog')).toBeNull();
    fireEvent.press(screen.getByTestId(`${ANSWERED_ID}-write`));
    expect(screen.queryByTestId('reputation-reply-error')).toBeNull();
  });

  it('drafts a reply with AI in the venue’s tone or the one picked, then saves it', async () => {
    serve([
      [
        VenueSmartReputationDraftReplyDocument,
        { draftVenueReviewReply: { id: 'r8', text: 'Thanks for the honest rating.' } },
      ],
      [VenueSmartReputationSaveReplyDocument, { saveVenueReviewReply: { id: 'r8' } }],
    ]);
    render();
    fireEvent.press(await screen.findByTestId(`${UNANSWERED_ID}-write`));
    expect(
      screen.getByTestId(`reputation-reply-style-${VenueReplyStyle.Friendly}`).props[
        'aria-checked'
      ],
    ).toBe(true);
    fireEvent.press(screen.getByTestId(`reputation-reply-style-${VenueReplyStyle.Concise}`));
    await press('reputation-reply-draft');
    expect(mockRequest).toHaveBeenCalledWith(
      VenueSmartReputationDraftReplyDocument,
      { venue_id: 'v1', review_name: REVIEW_UNANSWERED.name, style: VenueReplyStyle.Concise },
      { auth: true },
    );
    expect(screen.getByTestId('field-text').props.value).toBe('Thanks for the honest rating.');
    await press('reputation-reply-save');
    expect(mockRequest).toHaveBeenCalledWith(
      VenueSmartReputationSaveReplyDocument,
      expect.objectContaining({ text: 'Thanks for the honest rating.' }),
      { auth: true },
    );
  });

  it('leaves the reply as it was when the AI draft fails', async () => {
    serve([[VenueSmartReputationDraftReplyDocument, new Error('')]]);
    render();
    fireEvent.press(await screen.findByTestId(`${ANSWERED_ID}-write`));
    await press('reputation-reply-draft');
    expect(screen.getByTestId('reputation-reply-error')).toHaveTextContent(
      'That did not work. Please try again.',
    );
    expect(screen.getByTestId('field-text').props.value).toBe('Thank you, Asha!');
  });

  it('says AI replies are off when the venue switched them off', async () => {
    serve([], { ...SETTINGS, ai_enabled: false });
    render();
    expect(await screen.findByTestId('reputation-reviews-ai-off')).toHaveTextContent(
      'AI replies are switched off for this venue.',
    );
    fireEvent.press(await screen.findByTestId(`${UNANSWERED_ID}-write`));
    expect(screen.queryByTestId('reputation-reply-draft')).toBeNull();
  });

  it('removes a reply from Google only after a confirmation', async () => {
    serve([[VenueSmartReputationDeleteReplyDocument, { deleteVenueGoogleReply: true }]]);
    render();
    fireEvent.press(await screen.findByTestId(`${ANSWERED_ID}-delete`));
    expect(screen.getByText('Remove your reply?')).toBeTruthy();
    expect(screen.getByText('Your reply will be taken off this review on Google.')).toBeTruthy();
    await press(`${ANSWERED_ID}-delete-confirm-confirm`);
    expect(mockRequest).toHaveBeenCalledWith(
      VenueSmartReputationDeleteReplyDocument,
      { venue_id: 'v1', review_name: REVIEW_ANSWERED.name },
      { auth: true },
    );
    expect(screen.queryByTestId(`${ANSWERED_ID}-reply`)).toBeNull();
    expect(screen.getByTestId('reputation-reviews-done')).toHaveTextContent(
      'Reply removed from Google.',
    );
    expect(
      within(screen.getByTestId(ANSWERED_ID)).getByLabelText('Write a reply: Asha'),
    ).toBeTruthy();
  });

  it('keeps the reply and says why when removing it fails; Cancel closes', async () => {
    serve([
      [
        VenueSmartReputationDeleteReplyDocument,
        new Error('Only the venue can reply on its Google profile'),
      ],
    ]);
    render();
    fireEvent.press(await screen.findByTestId(`${ANSWERED_ID}-delete`));
    await press(`${ANSWERED_ID}-delete-confirm-confirm`);
    expect(screen.getByText('Only the venue can reply on its Google profile')).toBeTruthy();
    fireEvent.press(screen.getByTestId(`${ANSWERED_ID}-delete-confirm-cancel`));
    expect(screen.queryByText('Remove your reply?')).toBeNull();
    expect(screen.getByTestId(`${ANSWERED_ID}-reply`)).toBeTruthy();
  });
});
