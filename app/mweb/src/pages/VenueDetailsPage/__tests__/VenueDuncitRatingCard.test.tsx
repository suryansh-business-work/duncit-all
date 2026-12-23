import '@testing-library/jest-dom/vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logs } from '@duncit/logs';
import { fallbackT } from '../../../i18n/fallback';
import { VENUE_DUNCIT_RATING } from '../../venue-feedback/queries';
import VenueDuncitRatingCard from '../VenueDuncitRatingCard';

/*
  Under test: the venue's Duncit rating on its public page, against the real
  document — the average to one decimal with its count, the spread over 5..1
  stars (a star nobody gave is an empty bar), the newest feedback with its
  notes in the guest's language, the "Google is not part of it" line, the way
  to rate, the "no ratings yet" state, and staying away while it cannot be read.
*/
vi.mock('../../../utils/dateFormat', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../utils/dateFormat')>()),
  useDateFormat: () => ({ formatDateTime: (value: string) => `at:${value}` }),
}));

const RATING = {
  venue_id: 'v1',
  average: 4.26,
  count: 4,
  distribution: [
    { stars: 5, count: 2 },
    { stars: 4, count: 1 },
    { stars: 2, count: 1 },
  ],
  recent: [
    { id: 'r1', overall: 5, comment: 'Lovely staff', tags: ['friendly', 'legacy_note'], created_at: '2026-12-10T10:00:00.000Z' },
    { id: 'r2', overall: 4, comment: '', tags: [], created_at: null },
  ],
};
const answer = (over: object = {}): MockedResponse => ({
  request: { query: VENUE_DUNCIT_RATING, variables: { venue_id: 'v1' } },
  result: { data: { venueDuncitRating: { ...RATING, ...over } } },
});

const renderCard = (mocks: MockedResponse[]) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <MemoryRouter>
        <VenueDuncitRatingCard venueId="v1" />
      </MemoryRouter>
    </MockedProvider>,
  );

const star = (count: string) => fallbackT('venueFeedback.form.star', { vars: { count } });

beforeEach(() => {
  vi.spyOn(logs.mWeb, 'warn').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe('VenueDuncitRatingCard', () => {
  it('shows the average to one decimal, named for a screen reader, with how many ratings it holds', async () => {
    renderCard([answer()]);
    const card = await screen.findByRole('region', { name: fallbackT('venueFeedback.rating.title') });
    expect(within(card).getByTestId('venue-duncit-rating-average')).toHaveTextContent('4.3');
    expect(within(card).getByRole('img', { name: star('4.3') })).toBeInTheDocument();
    expect(within(card).getByTestId('venue-duncit-rating-count')).toHaveTextContent(fallbackT('venueFeedback.rating.count', { vars: { count: '4' } }));
  });

  it('spreads the ratings over 5 to 1 stars, a star nobody gave as an empty bar', async () => {
    renderCard([answer()]);
    const bars = await screen.findByTestId('venue-duncit-rating-bars');
    const bar = (stars: number) => within(bars).getByRole('progressbar', { name: star(String(stars)) });
    expect(bar(5)).toHaveAttribute('aria-valuenow', '50');
    expect(bar(4)).toHaveAttribute('aria-valuenow', '25');
    expect(bar(3)).toHaveAttribute('aria-valuenow', '0');
    expect(bar(2)).toHaveAttribute('aria-valuenow', '25');
    expect(bar(1)).toHaveAttribute('aria-valuenow', '0');
    expect(within(bars).getByTestId('venue-duncit-rating-bar-3')).toHaveTextContent('0');
  });

  it('lists the newest feedback, a known note in the guest’s words and an unknown one as stored', async () => {
    renderCard([answer()]);
    const recent = await screen.findByTestId('venue-duncit-rating-recent');
    expect(recent).toHaveTextContent(fallbackT('venueFeedback.rating.recent'));
    const first = within(recent).getByTestId('venue-duncit-rating-recent-r1');
    expect(first).toHaveTextContent('Lovely staff');
    expect(first).toHaveTextContent(fallbackT('venueFeedback.tags.friendly'));
    expect(first).toHaveTextContent('legacy_note');
    expect(first).toHaveTextContent('at:2026-12-10T10:00:00.000Z');
    expect(within(first).getByRole('img', { name: star('5') })).toBeInTheDocument();
    const second = within(recent).getByTestId('venue-duncit-rating-recent-r2');
    expect(second).not.toHaveTextContent('at:');
    expect(within(second).getByRole('img', { name: star('4') })).toBeInTheDocument();
  });

  it('says Google reviews are not part of it, and links to the feedback form', async () => {
    renderCard([answer()]);
    expect(await screen.findByTestId('venue-duncit-rating-about')).toHaveTextContent(fallbackT('venueFeedback.rating.about'));
    expect(screen.getByRole('link', { name: fallbackT('venueFeedback.rating.rate') })).toHaveAttribute('href', '/venue/v1/feedback');
  });

  it('draws no recent list when ratings carry no feedback (food-order ratings only)', async () => {
    renderCard([answer({ recent: [] })]);
    await screen.findByTestId('venue-duncit-rating-bars');
    expect(screen.queryByTestId('venue-duncit-rating-recent')).not.toBeInTheDocument();
  });

  it('says there are no Duncit ratings yet, never a score of zero, and still offers to rate', async () => {
    renderCard([answer({ average: 0, count: 0, distribution: [], recent: [] })]);
    expect(await screen.findByTestId('venue-duncit-rating-none')).toHaveTextContent(fallbackT('venueFeedback.rating.none'));
    expect(screen.queryByTestId('venue-duncit-rating-average')).not.toBeInTheDocument();
    expect(screen.queryByTestId('venue-duncit-rating-bars')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: fallbackT('venueFeedback.rating.rate') })).toBeInTheDocument();
  });

  it('stays away while the rating cannot be read, and logs why', async () => {
    renderCard([{ request: { query: VENUE_DUNCIT_RATING, variables: { venue_id: 'v1' } }, error: new Error('Network down') }]);
    await waitFor(() =>
      expect(logs.mWeb.warn).toHaveBeenCalledWith('venueFeedback', 'duncitRating', expect.objectContaining({ venueId: 'v1' })),
    );
    expect(screen.queryByTestId('venue-duncit-rating')).not.toBeInTheDocument();
  });
});
