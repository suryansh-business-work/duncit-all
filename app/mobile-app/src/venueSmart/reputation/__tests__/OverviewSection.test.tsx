import { act, fireEvent, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { VenueGoogleState } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import { answerFrom } from '../../cameras/__fixtures__/cameras';
import { DASHBOARD } from '../__fixtures__/reputation';
import { VenueSmartReputationSuggestImprovementsDocument } from '../mutations';
import { OverviewSection } from '../overview/OverviewSection';
import { VenueSmartReputationDashboardDocument } from '../queries';

const mockRequest = jest.fn();
let mockFlags: { key: string; enabled: boolean }[] | undefined;

jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));

const on = (...keys: string[]) => keys.map((key) => ({ key, enabled: true }));
const serve = (answers: [unknown, unknown][]) =>
  mockRequest.mockImplementation(answerFrom(new Map(answers)));
const dashboard = (patch: Partial<typeof DASHBOARD> = {}) =>
  [
    VenueSmartReputationDashboardDocument,
    { venueReputationDashboard: { ...DASHBOARD, ...patch } },
  ] as [unknown, unknown];
const asked = () =>
  mockRequest.mock.calls
    .filter(([doc]) => doc === VenueSmartReputationDashboardDocument)
    .map(([, vars]) => vars);
const label = (testID: string) => screen.getByTestId(testID).props['aria-label'];
const render = () => renderWithProviders(<OverviewSection venueId="v1" />);

beforeEach(() => {
  mockRequest.mockReset();
  mockFlags = on(VENUE_SMART_FLAGS.REPUTATION, VENUE_SMART_FLAGS.REPUTATION_AI);
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('Overview', () => {
  it('shows the Duncit and Google ratings apart, the QR counters and the complaints', async () => {
    serve([dashboard()]);
    render();
    expect(await screen.findByText('4.4 out of 5')).toBeTruthy();
    expect(screen.getByText('12 Duncit ratings')).toBeTruthy();
    expect(screen.getByText('4.6 out of 5')).toBeTruthy();
    expect(screen.getByText('210 Google reviews')).toBeTruthy();
    expect(screen.getByText(/^As Google reported it on .+/)).toBeTruthy();
    expect(
      screen.getByText(
        'Duncit and Google ratings come from different people and are never added together.',
      ),
    ).toBeTruthy();
    expect(label('reputation-scans')).toBe('QR scans: 40');
    expect(label('reputation-google-clicks')).toBe('Opened Google review page: 18');
    expect(label('reputation-feedback-clicks')).toBe('Opened Duncit feedback: 9');
    expect(
      screen.getByText(
        'People who opened Google’s review page. Not every one of them posts a review.',
      ),
    ).toBeTruthy();
    expect(label('reputation-complaints-open')).toBe('Open complaints: 2');
    expect(label('reputation-complaints-in-progress')).toBe('In progress: 1');
    expect(label('reputation-complaints-resolved')).toBe('Resolved: 4');
  });

  it('asks for the last 30 days first, then the period picked', async () => {
    serve([dashboard()]);
    render();
    await screen.findByTestId('reputation-links');
    const [first] = asked();
    expect(first).toEqual({ venue_id: 'v1', from: expect.any(String), to: expect.any(String) });
    expect(Date.parse(first.to) - Date.parse(first.from)).toBe(30 * 86_400_000);
    fireEvent.press(screen.getByTestId('reputation-period-7'));
    await screen.findByTestId('reputation-links');
    const second = asked().at(-1);
    expect(Date.parse(second.to) - Date.parse(second.from)).toBe(7 * 86_400_000);
  });

  it('breaks the feedback down: stars five first, categories, feelings and what needs attention', async () => {
    serve([dashboard()]);
    render();
    await screen.findByTestId('reputation-distribution');
    const bars = screen.getAllByTestId(/^reputation-stars-/).map((bar) => bar.props['aria-label']);
    expect(bars).toEqual(['5 stars: 6', '4 stars: 3', '1 stars: 1']);
    expect(label('reputation-category-SERVICE')).toBe('Service: 4.5');
    expect(label('reputation-category-VALUE')).toBe('Value for money: 3.2');
    expect(label('reputation-sentiment-positive')).toBe('Positive: 75%');
    expect(label('reputation-sentiment-neutral')).toBe('Neutral: 17%');
    expect(label('reputation-sentiment-negative')).toBe('Negative: 8%');
    expect(screen.getByTestId('reputation-improve-VALUE')).toHaveTextContent('Value for money');
  });

  it('says so when nothing needs attention, and when there is no Duncit feedback at all', async () => {
    serve([dashboard({ feedback: { ...DASHBOARD.feedback, improve_categories: [] } })]);
    const view = render();
    expect(await screen.findByText('Nothing below 3.5 stars in this period.')).toBeTruthy();
    view.unmount();
    serve([dashboard({ feedback: { ...DASHBOARD.feedback, count: 0 } })]);
    render();
    expect(await screen.findByText('No Duncit feedback in this period yet.')).toBeTruthy();
    expect(screen.getByText('No Duncit ratings yet')).toBeTruthy();
    expect(screen.queryByTestId('reputation-distribution')).toBeNull();
  });

  it.each([
    ['not connected', { ...DASHBOARD.google, state: VenueGoogleState.NotConnected }],
    ['connected without a rating yet', { ...DASHBOARD.google, google_rating: null }],
  ])('hides the Google rating while Google is %s', async (_case, google) => {
    serve([dashboard({ google })]);
    render();
    expect(
      await screen.findByText(
        'Connect your Google Business Profile to see your Google rating here.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText('4.6 out of 5')).toBeNull();
  });

  it('keeps the last Google figures while a check failed, without a count or date Google did not give', async () => {
    serve([
      dashboard({
        google: {
          state: VenueGoogleState.SyncFailed,
          google_rating: 4,
          google_review_count: null,
          metrics_at: null,
        },
      }),
    ]);
    render();
    expect(await screen.findByText('4.0 out of 5')).toBeTruthy();
    expect(screen.getByText('0 Google reviews')).toBeTruthy();
    expect(screen.queryByText(/^As Google reported it on/)).toBeNull();
  });

  it('shows the saved AI idea and asks for a fresh one', async () => {
    serve([
      dashboard(),
      [
        VenueSmartReputationSuggestImprovementsDocument,
        { suggestVenueImprovements: { text: 'Add a second barista.', at: null, cached: false } },
      ],
    ]);
    render();
    expect(await screen.findByText('train the evening team on billing.')).toBeTruthy();
    expect(screen.getByTestId('reputation-ideas-cached')).toHaveTextContent(
      /^Saved suggestion from .+/,
    );
    expect(screen.getByText('AI suggestions can be wrong. Check them before acting.')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByTestId('reputation-ideas-button'));
    });
    expect(screen.getByTestId('reputation-ideas-text')).toHaveTextContent('Add a second barista.');
    expect(screen.queryByTestId('reputation-ideas-cached')).toBeNull();
    expect(mockRequest).toHaveBeenCalledWith(
      VenueSmartReputationSuggestImprovementsDocument,
      { venue_id: 'v1' },
      { auth: true },
    );
  });

  it('starts without an idea and says so plainly when AI could not answer', async () => {
    serve([
      dashboard({ ai_insight: null }),
      [VenueSmartReputationSuggestImprovementsDocument, new Error('')],
    ]);
    render();
    const button = await screen.findByTestId('reputation-ideas-button');
    expect(screen.queryByTestId('reputation-ideas-text')).toBeNull();
    await act(async () => {
      fireEvent.press(button);
    });
    expect(screen.getByTestId('reputation-ideas-error')).toHaveTextContent(
      'That did not work. Please try again.',
    );
  });

  it('shows no saved date for a cached idea without one', async () => {
    serve([dashboard({ ai_insight: { text: 'Idea', at: null, cached: true } })]);
    render();
    expect(await screen.findByText('Idea')).toBeTruthy();
    expect(screen.queryByTestId('reputation-ideas-cached')).toBeNull();
  });

  it.each([
    ['the AI switch is off', on(VENUE_SMART_FLAGS.REPUTATION), true],
    ['the venue turned AI off', on(VENUE_SMART_FLAGS.REPUTATION_AI), false],
  ])('offers no AI ideas while %s', async (_case, flags, aiEnabled) => {
    mockFlags = flags;
    serve([dashboard({ settings: { ai_enabled: aiEnabled } })]);
    render();
    await screen.findByTestId('reputation-links');
    expect(screen.queryByTestId('reputation-ideas')).toBeNull();
  });

  it('offers Retry when the dashboard could not load', async () => {
    serve([[VenueSmartReputationDashboardDocument, new Error('Network request failed')]]);
    render();
    const retry = await screen.findByTestId('reputation-overview-retry');
    serve([dashboard()]);
    fireEvent.press(retry);
    expect(await screen.findByTestId('reputation-links')).toBeTruthy();
  });
});
