import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { VenueSmartFlagKey } from '@duncit/utils';
import { m, mountReputation, q, reply, REPUTATION, review, reviewsAnswer, sentAs, serverError, settingsAnswer, statusAnswer, VENUE, type SentOperation } from './reputationFixtures';
import type { ScriptedAnswer } from '../pos/scriptedLink';

const REVIEW = 'accounts/1/locations/2/reviews/r1';
const answered = review({ name: 'accounts/1/locations/2/reviews/r2', reviewer: '', comment: '', rating: 2, reply: 'Thanks for telling us.', reply_pending: true });

const open = (answers: Record<string, ScriptedAnswer> = {}, sent: SentOperation[] = [], flags?: VenueSmartFlagKey[]) =>
  mountReputation({ sent, flags, sectionTab: { value: 'reviews', onChange: vi.fn() }, answers: { VenueReputationGoogleReviews: reviewsAnswer([review(), answered]), ...answers } });

/** The card of the review by this reviewer's words. */
const card = async (text: string) => (await screen.findByText(text)).closest('[data-testid="reputation-review"]') as HTMLElement;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Google reviews: reading them', () => {
  it.each([
    ['not connected', statusAnswer({ state: 'NOT_CONNECTED' })],
    ['connected without a location', statusAnswer({ location_chosen: false })],
  ])('asks the owner to connect Google first while it is %s, and reads no reviews', async (_why, status) => {
    const sent: SentOperation[] = [];
    open({ VenueReputationGoogleStatus: status, VenueReputationGoogleLocations: q({ venueGoogleLocations: [] }) }, sent);
    expect(await screen.findByTestId('reputation-reviews-not-connected')).toHaveTextContent('Connect Google first to see your reviews.');
    expect(sentAs(sent, 'VenueReputationGoogleReviews')).toHaveLength(0);
  });

  it('shows each review: who, when, what they wrote and the venue’s reply waiting for approval', async () => {
    const sent: SentOperation[] = [];
    open({}, sent);
    const first = await card('Lovely chai');
    expect(first).toHaveTextContent('Meera');
    expect(first).toHaveTextContent('10 Dec 2026');
    expect(within(first).getByRole('button', { name: 'Write a reply' })).toBeInTheDocument();
    expect(within(first).queryByRole('button', { name: 'Remove reply from Google' })).toBeNull();
    const second = await card('Rating only, no text.');
    expect(second).toHaveTextContent('A Google user');
    expect(within(second).getByTestId('reputation-review-reply')).toHaveTextContent('Your replyThanks for telling us.');
    expect(second).toHaveTextContent('A reply is waiting for approval');
    expect(within(second).getByRole('button', { name: 'Edit reply' })).toBeInTheDocument();
    expect(sentAs(sent, 'VenueReputationGoogleReviews')).toEqual([{ venue_id: VENUE, page_token: null, unanswered_only: false, rating: null }]);
  });

  it('says when there is no review to show', async () => {
    open({ VenueReputationGoogleReviews: reviewsAnswer([]) });
    expect(await screen.findByText('No Google reviews to show.')).toBeInTheDocument();
  });

  it('filters by unanswered and by stars, starting again from the first page', async () => {
    const sent: SentOperation[] = [];
    open({}, sent);
    await card('Lovely chai');
    fireEvent.click(screen.getByRole('switch', { name: 'Only reviews without a reply' }));
    await waitFor(() => expect(sentAs(sent, 'VenueReputationGoogleReviews').at(-1)).toEqual({ venue_id: VENUE, page_token: null, unanswered_only: true, rating: null }));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Stars' }));
    fireEvent.click(screen.getByRole('option', { name: '4 stars' }));
    await waitFor(() => expect(sentAs(sent, 'VenueReputationGoogleReviews').at(-1)).toEqual({ venue_id: VENUE, page_token: null, unanswered_only: true, rating: 4 }));
  });

  it('reads Google’s next page on Show more, keeping the ones already read', async () => {
    const sent: SentOperation[] = [];
    open(
      {
        VenueReputationGoogleReviews: (variables) =>
          variables.page_token === 'tok-2' ? reviewsAnswer([review({ name: 'r3', comment: 'Great music' })], null) : reviewsAnswer([review()], 'tok-2'),
      },
      sent,
    );
    await card('Lovely chai');
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(await screen.findByText('Great music')).toBeInTheDocument();
    expect(screen.getByText('Lovely chai')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
    expect(sentAs(sent, 'VenueReputationGoogleReviews').map((vars) => vars.page_token)).toEqual([null, 'tok-2']);
  });

  it('says nothing more when Google’s next page is empty', async () => {
    open({ VenueReputationGoogleReviews: (variables) => (variables.page_token ? reviewsAnswer([]) : reviewsAnswer([review()], 'tok-2')) });
    await card('Lovely chai');
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull());
    expect(screen.queryByText('No Google reviews to show.')).toBeNull();
  });
});

describe('Google reviews: AI drafts', () => {
  it('drafts a reply in the tone picked (the venue’s default first) into the approval queue', async () => {
    const sent: SentOperation[] = [];
    open({ VenueReputationDraftReply: m({ draftVenueReviewReply: reply({ id: 'reply-9', text: 'Thanks!' }) }) }, sent);
    const first = await card('Lovely chai');
    expect(screen.getByRole('combobox', { name: 'Tone' })).toHaveTextContent('Friendly');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Tone' }));
    fireEvent.click(screen.getByRole('option', { name: 'Short' }));
    fireEvent.click(within(first).getByRole('button', { name: 'Draft a reply with AI' }));
    expect(await screen.findByText('Saved. Approve it to post it on Google.')).toBeInTheDocument();
    expect(sentAs(sent, 'VenueReputationDraftReply')).toEqual([{ venue_id: VENUE, review_name: REVIEW, style: 'CONCISE' }]);
    await waitFor(() => expect(sentAs(sent, 'VenueReputationGoogleReviews').length).toBeGreaterThan(1));
  });

  it('shows why a draft was refused under its review', async () => {
    open({ VenueReputationDraftReply: serverError('BAD_USER_INPUT', 'AI is off for this venue') });
    const first = await card('Lovely chai');
    fireEvent.click(within(first).getByRole('button', { name: 'Draft a reply with AI' }));
    expect(await within(first).findByTestId('reputation-review-error')).toHaveTextContent('AI is off for this venue');
  });

  it.each([
    ['the AI flag is off', [REPUTATION], settingsAnswer()],
    ['the venue switched AI off', undefined, settingsAnswer({ ai_enabled: false })],
  ])('offers no AI draft and no tone while %s', async (_why, flags, venueSettings) => {
    open({ VenueReputationSettings: venueSettings }, [], flags);
    await card('Lovely chai');
    expect(screen.queryByRole('button', { name: 'Draft a reply with AI' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Tone' })).toBeNull();
  });
});

describe('Google reviews: the owner’s own reply', () => {
  it('checks the reply, saves it for approval and closes', async () => {
    const sent: SentOperation[] = [];
    open({ VenueReputationSaveReply: m({ saveVenueReviewReply: reply({ id: 'reply-2', text: 'Thank you!', ai_drafted: false }) }) }, sent);
    fireEvent.click(within(await card('Lovely chai')).getByRole('button', { name: 'Write a reply' }));
    const dialog = await screen.findByRole('dialog', { name: 'Write a reply' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save for approval' }));
    expect(await within(dialog).findByText('Write a reply first')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Reply/ }), { target: { value: '  Thank you!  ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save for approval' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await screen.findByText('Saved. Approve it to post it on Google.')).toBeInTheDocument();
    expect(sentAs(sent, 'VenueReputationSaveReply')).toEqual([{ venue_id: VENUE, review_name: REVIEW, text: 'Thank you!' }]);
  });

  it('keeps the dialog open with the server’s reason when its checks refuse the reply', async () => {
    open({ VenueReputationSaveReply: serverError('BAD_USER_INPUT', 'Take the phone number out of the reply') });
    const second = await card('Rating only, no text.');
    fireEvent.click(within(second).getByRole('button', { name: 'Edit reply' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit reply' });
    expect(within(dialog).getByRole('textbox', { name: /Reply/ })).toHaveValue('Thanks for telling us.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save for approval' }));
    expect(await within(dialog).findByTestId('reputation-reply-error')).toHaveTextContent('Take the phone number out of the reply');
    expect(within(second).queryByTestId('reputation-review-error')).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(within(second).getByTestId('reputation-review-error')).toHaveTextContent('Take the phone number out of the reply');
  });

  it('removes the reply from Google only after the owner confirms', async () => {
    const sent: SentOperation[] = [];
    open({ VenueReputationDeleteGoogleReply: m({ deleteVenueGoogleReply: true }) }, sent);
    const second = await card('Rating only, no text.');
    fireEvent.click(within(second).getByRole('button', { name: 'Remove reply from Google' }));
    const ask = await screen.findByRole('dialog', { name: 'Remove your reply?' });
    expect(ask).toHaveTextContent('Your reply will be taken off this review on Google.');
    fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sentAs(sent, 'VenueReputationDeleteGoogleReply')).toHaveLength(0);
    fireEvent.click(within(second).getByRole('button', { name: 'Remove reply from Google' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove reply from Google' }));
    expect(await screen.findByText('Reply removed from Google.')).toBeInTheDocument();
    expect(sentAs(sent, 'VenueReputationDeleteGoogleReply')).toEqual([{ venue_id: VENUE, review_name: 'accounts/1/locations/2/reviews/r2' }]);
  });

  it('shows why Google kept the reply', async () => {
    open({ VenueReputationDeleteGoogleReply: serverError('FORBIDDEN', 'Duncit staff cannot remove a venue’s reply') });
    const second = await card('Rating only, no text.');
    fireEvent.click(within(second).getByRole('button', { name: 'Remove reply from Google' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove reply from Google' }));
    expect(await within(second).findByTestId('reputation-review-error')).toHaveTextContent('Duncit staff cannot remove a venue’s reply');
    expect(screen.queryByText('Reply removed from Google.')).toBeNull();
  });
});
