import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import {
  dashboard,
  m,
  mountReputation,
  NOW,
  REPUTATION,
  sentAs,
  serverError,
  settingsAnswer,
  STAY_PENDING,
  VENUE,
  type ScriptedResult,
  type SentOperation,
} from './reputationFixtures';

const DAY = 24 * 60 * 60 * 1000;
const ago = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Overview: the figures', () => {
  it('reads the last 30 days and shows Duncit’s rating and Google’s on cards of their own', async () => {
    const sent: SentOperation[] = [];
    mountReputation({ sent, answers: { VenueReputationDashboard: dashboard() } });
    const duncit = await screen.findByTestId('reputation-duncit-rating');
    expect(duncit).toHaveTextContent('Duncit rating');
    expect(duncit).toHaveTextContent('4.2 out of 5');
    expect(duncit).toHaveTextContent('12 Duncit ratings');
    const google = screen.getByTestId('reputation-google-rating');
    expect(google).toHaveTextContent('4.6 out of 5');
    expect(google).toHaveTextContent('210 Google reviews');
    expect(google).toHaveTextContent('As Google reported it on 15 Dec 2026');
    expect(screen.getByText('Duncit and Google ratings come from different people and are never added together.')).toBeInTheDocument();
    expect(sentAs(sent, 'VenueReputationDashboard')).toEqual([{ venue_id: VENUE, from: ago(30), to: NOW.toISOString() }]);
  });

  it('counts the review QRs by placement and the complaints, saying a Google click is not a posted review', async () => {
    mountReputation({ answers: { VenueReputationDashboard: dashboard() } });
    expect(await screen.findByTestId('reputation-scans')).toHaveTextContent('QR scans40');
    expect(screen.getByTestId('reputation-google-clicks')).toHaveTextContent('Opened Google review page18');
    expect(screen.getByTestId('reputation-feedback-clicks')).toHaveTextContent('Opened Duncit feedback9');
    expect(screen.getByTestId('reputation-complaints-open')).toHaveTextContent('Open complaints2');
    expect(screen.getByTestId('reputation-complaints-progress')).toHaveTextContent('In progress1');
    expect(screen.getByTestId('reputation-complaints-resolved')).toHaveTextContent('Resolved3');
    expect(screen.getByText(/Not every one of them posts a review/)).toBeInTheDocument();
    expect(screen.getByTestId('reputation-source-TABLE')).toHaveTextContent('On a table30');
    expect(within(screen.getByTestId('reputation-source-TABLE')).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
    expect(within(screen.getByTestId('reputation-source-POS_RECEIPT')).getByRole('progressbar', { name: 'On the bill' })).toHaveAttribute('aria-valuenow', '33');
  });

  it('draws the stars, categories, weeks and feelings, and the guests’ notes in words', async () => {
    mountReputation({ answers: { VenueReputationDashboard: dashboard() } });
    expect(await screen.findByTestId('reputation-stars-5')).toHaveTextContent('5 stars6');
    expect(within(screen.getByTestId('reputation-stars-1')).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '33');
    expect(screen.getByTestId('reputation-category-SERVICE')).toHaveTextContent('Service4.5 out of 5');
    expect(screen.getByTestId('reputation-category-CLEANLINESS')).toHaveTextContent('Cleanliness3.2 out of 5');
    expect(screen.getByTestId('reputation-week-2026-12-07')).toHaveTextContent('07 Dec 2026');
    expect(screen.getByTestId('reputation-sentiment-positive')).toHaveTextContent('Positive67%');
    expect(screen.getByTestId('reputation-sentiment-negative')).toHaveTextContent('Negative17%');
    // A note the guests' form knows is shown in its words; one it does not is shown as sent.
    expect(screen.getByTestId('reputation-praised-tags')).toHaveTextContent('Friendly staff · 5');
    expect(screen.getByTestId('reputation-issue-tags')).toHaveTextContent('parking · 2');
    expect(screen.getByTestId('reputation-improve')).toHaveTextContent('Cleanliness');
  });

  it('says when nothing is below 3.5 stars', async () => {
    mountReputation({ answers: { VenueReputationDashboard: dashboard({ feedback: { improve_categories: [] } }) } });
    expect(await screen.findByTestId('reputation-improve')).toHaveTextContent('Nothing below 3.5 stars in this period.');
  });

  it('reads another period when the owner picks one', async () => {
    const sent: SentOperation[] = [];
    mountReputation({ sent, answers: { VenueReputationDashboard: dashboard() } });
    await screen.findByTestId('reputation-duncit-rating');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Period' }));
    fireEvent.click(screen.getByRole('option', { name: 'Last 7 days' }));
    await waitFor(() => expect(sentAs(sent, 'VenueReputationDashboard').at(-1)).toEqual({ venue_id: VENUE, from: ago(7), to: NOW.toISOString() }));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Period' }));
    fireEvent.click(screen.getByRole('option', { name: 'Last 90 days' }));
    await waitFor(() => expect(sentAs(sent, 'VenueReputationDashboard').at(-1)).toEqual({ venue_id: VENUE, from: ago(90), to: NOW.toISOString() }));
  });

  it('says so when the period has no Duncit feedback, and draws no empty bars', async () => {
    mountReputation({
      answers: {
        VenueReputationDashboard: dashboard({
          feedback: { count: 0, average: 0, distribution: [], categories: [], trend: [], positive_themes: [], issues: [], improve_categories: [] },
          links: { scans: 0, google_clicks: 0, feedback_clicks: 0, sources: [{ source: 'VENUE', scans: 0, google_clicks: 0, feedback_clicks: 0 }] },
        }),
      },
    });
    expect(await screen.findByTestId('reputation-duncit-rating')).toHaveTextContent('No Duncit ratings yet');
    expect(screen.getByTestId('reputation-overview-empty')).toHaveTextContent('No Duncit feedback in this period yet.');
    expect(screen.queryByTestId('reputation-distribution')).toBeNull();
    expect(screen.queryByTestId('reputation-praised')).toBeNull();
    expect(within(screen.getByTestId('reputation-source-VENUE')).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });

  it('shows a failed read with Try again', async () => {
    let answer: ScriptedResult = serverError('INTERNAL', 'Dashboard is down');
    mountReputation({ answers: { VenueReputationDashboard: () => answer } });
    const alert = await screen.findByTestId('reputation-dashboard-error');
    expect(alert).toHaveTextContent('Dashboard is down');
    answer = dashboard();
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('reputation-duncit-rating')).toBeInTheDocument();
  });
});

describe('Overview: Google’s rating shows only while Google is connected', () => {
  it.each(['NOT_CONNECTED', 'VERIFICATION_REQUIRED', 'API_ACCESS_PENDING', 'AUTHORIZATION_EXPIRED'])('hides it while the profile is %s', async (state) => {
    mountReputation({ answers: { VenueReputationDashboard: dashboard({ google: { state } }) } });
    const card = await screen.findByTestId('reputation-google-rating');
    expect(card).toHaveTextContent('Connect your Google Business Profile to see your Google rating here.');
    expect(card).not.toHaveTextContent('4.6');
  });

  it('hides it while Google has given no rating yet', async () => {
    mountReputation({ answers: { VenueReputationDashboard: dashboard({ google: { google_rating: null } }) } });
    expect(await screen.findByTestId('reputation-google-rating')).toHaveTextContent('Connect your Google Business Profile');
  });

  it('keeps the last figures while Google did not answer the last check', async () => {
    mountReputation({ answers: { VenueReputationDashboard: dashboard({ google: { state: 'SYNC_FAILED', google_review_count: null, metrics_at: null } }) } });
    const card = await screen.findByTestId('reputation-google-rating');
    expect(card).toHaveTextContent('4.6 out of 5');
    expect(card).toHaveTextContent('0 Google reviews');
    expect(card).not.toHaveTextContent('As Google reported it');
  });
});

describe('Overview: AI improvement ideas', () => {
  it('shows the saved suggestion and its date, then a new one when asked', async () => {
    const sent: SentOperation[] = [];
    mountReputation({
      sent,
      answers: {
        VenueReputationDashboard: dashboard({ ai_insight: { text: 'Clean the tables faster', at: '2026-12-14T08:00:00.000Z', cached: true } }),
        VenueReputationSuggestImprovements: m({ suggestVenueImprovements: { text: 'Add a second server at lunch', at: null, cached: false } }),
      },
    });
    expect(await screen.findByTestId('reputation-ideas-text')).toHaveTextContent('Clean the tables faster');
    expect(screen.getByTestId('reputation-ideas-at')).toHaveTextContent('Saved suggestion from 14 Dec 2026');
    expect(screen.getByText('AI suggestions can be wrong. Check them before acting.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Suggest improvements with AI' }));
    expect(await screen.findByText('Add a second server at lunch')).toBeInTheDocument();
    expect(screen.queryByTestId('reputation-ideas-at')).toBeNull();
    expect(sentAs(sent, 'VenueReputationSuggestImprovements')).toEqual([{ venue_id: VENUE }]);
  });

  it('shows the server’s reason when no suggestion could be made', async () => {
    mountReputation({
      answers: { VenueReputationDashboard: dashboard(), VenueReputationSuggestImprovements: serverError('BAD_USER_INPUT', 'Not enough feedback yet') },
    });
    expect(screen.queryByTestId('reputation-ideas-text')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Suggest improvements with AI' }));
    expect(await screen.findByTestId('reputation-ideas-error')).toHaveTextContent('Not enough feedback yet');
    expect(screen.queryByTestId('reputation-ideas-text')).toBeNull();
  });

  it.each([
    ['the AI flag is off', [REPUTATION], settingsAnswer()],
    ['the venue switched AI off', undefined, settingsAnswer({ ai_enabled: false })],
  ])('offers no AI while %s', async (_why, flags, venueSettings) => {
    mountReputation({ flags, answers: { VenueReputationSettings: venueSettings, VenueReputationDashboard: dashboard() } });
    await screen.findByTestId('reputation-duncit-rating');
    expect(screen.queryByTestId('reputation-ideas')).toBeNull();
  });

  it('shows a spinner, and no figures, until the dashboard answers', async () => {
    mountReputation({ answers: { VenueReputationDashboard: STAY_PENDING } });
    expect(await screen.findByTestId('reputation-dashboard-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('reputation-duncit-rating')).toBeNull();
  });
});
