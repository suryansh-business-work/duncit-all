import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { GraphQLError } from 'graphql';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logs } from '@duncit/logs';
import { fallbackT } from '../../../i18n/fallback';
import { RECORD_VENUE_REVIEW_CLICK, VENUE_REVIEW_LANDING } from '../queries';
import VenueReviewLandingPage from '../VenueReviewLandingPage';

/*
  Under test: the public page a review QR opens, against its real documents.
  Every scanner sees both choices; Google is only clickable once the venue has
  its Google page, opens in a new tab and is counted; Duncit feedback is
  counted and goes to the form (whose route asks a signed-out guest to sign in).
  A lost count is logged and never blocks the guest. A dead link and a failed
  read are told apart. No Google rating is ever shown.
*/
const h = vi.hoisted(() => ({ meta: vi.fn() }));
vi.mock('../../../app/pageMeta', () => ({ useEntityPageMeta: h.meta }));

const LANDING = {
  venue_id: 'v1',
  venue_name: 'Cafe One',
  cover_image_url: 'https://img/cover.jpg',
  google_review_url: 'https://search.google.com/local/writereview?placeid=abc',
};
const QR = '/review/v1?src=table&ref=T4';
const landing = (over: object = {}, variables: object = { venue_id: 'v1', src: 'table', ref: 'T4' }): MockedResponse => ({
  request: { query: VENUE_REVIEW_LANDING, variables },
  result: { data: { venueReviewLanding: { ...LANDING, ...over } } },
});
const landingError = (outcome: Partial<MockedResponse>): MockedResponse => ({
  request: { query: VENUE_REVIEW_LANDING, variables: { venue_id: 'v1', src: 'table', ref: 'T4' } },
  ...outcome,
});
const click = (target: 'GOOGLE' | 'FEEDBACK', outcome: Partial<MockedResponse> = { result: { data: { recordVenueReviewClick: true } } }) => {
  const asked = vi.fn((_vars: Record<string, unknown>) => true);
  const mock: MockedResponse = {
    request: { query: RECORD_VENUE_REVIEW_CLICK, variables: (vars: Record<string, unknown>) => asked(vars) && vars.target === target },
    ...outcome,
  };
  return { mock, asked };
};

function Where() {
  const location = useLocation();
  return <p data-testid="where">{location.pathname}</p>;
}

const renderAt = (mocks: MockedResponse[], path = QR) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/review/:venueId" element={<VenueReviewLandingPage />} />
          <Route path="/review" element={<VenueReviewLandingPage />} />
          <Route path="*" element={null} />
        </Routes>
        <Where />
      </MemoryRouter>
    </MockedProvider>,
  );

let open = vi.fn();
beforeEach(() => {
  vi.spyOn(logs.mWeb, 'warn').mockImplementation(() => undefined);
  open = vi.fn();
  vi.stubGlobal('open', open);
  localStorage.setItem('token', 't');
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('VenueReviewLandingPage', () => {
  it('shows the venue and both choices to a signed-in scanner, with no Google rating', async () => {
    renderAt([landing()]);
    expect(screen.getByTestId('review-landing-loading')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(fallbackT('venueFeedback.landing.title', { vars: { venue: 'Cafe One' } }));
    expect(screen.getByTestId('review-landing-cover')).toHaveAttribute('src', LANDING.cover_image_url);
    expect(screen.getByTestId('review-google')).toBeEnabled();
    expect(screen.getByTestId('review-google')).toHaveAccessibleDescription(fallbackT('venueFeedback.landing.googleHint'));
    expect(screen.getByTestId('review-feedback')).toHaveAccessibleDescription(fallbackT('venueFeedback.landing.duncitHint'));
    expect(screen.getByTestId('review-landing-not-endorsed')).toHaveTextContent(fallbackT('venueFeedback.landing.notEndorsed'));
    expect(screen.queryByRole('img', { name: /star/i })).not.toBeInTheDocument();
    expect(h.meta).toHaveBeenCalledWith('Cafe One');
  });

  it('opens Google’s review page in a new tab and counts the press with the QR’s source', async () => {
    const counted = click('GOOGLE');
    renderAt([landing(), counted.mock]);
    fireEvent.click(await screen.findByTestId('review-google'));
    expect(open).toHaveBeenCalledWith(LANDING.google_review_url, '_blank', 'noopener');
    await waitFor(() => expect(counted.asked).toHaveBeenCalledWith({ venue_id: 'v1', target: 'GOOGLE', src: 'table' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/review/v1');
  });

  it('counts the Duncit press and goes to the feedback form', async () => {
    const counted = click('FEEDBACK');
    renderAt([landing(), counted.mock]);
    fireEvent.click(await screen.findByTestId('review-feedback'));
    expect(screen.getByTestId('where')).toHaveTextContent('/venue/v1/feedback');
    await waitFor(() => expect(counted.asked).toHaveBeenCalledWith({ venue_id: 'v1', target: 'FEEDBACK', src: 'table' }));
    expect(open).not.toHaveBeenCalled();
  });

  it('logs a count that fails and still opens Google', async () => {
    const counted = click('GOOGLE', { error: new Error('Network down') });
    renderAt([landing(), counted.mock]);
    fireEvent.click(await screen.findByTestId('review-google'));
    expect(open).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(logs.mWeb.warn).toHaveBeenCalledWith('venueFeedback', 'recordClick', expect.objectContaining({ venueId: 'v1', target: 'GOOGLE' })),
    );
  });

  it('keeps the Google choice visible but unclickable until the venue adds its Google page, and draws no empty cover', async () => {
    renderAt([landing({ google_review_url: null, cover_image_url: '' })]);
    const google = await screen.findByTestId('review-google');
    expect(google).toBeDisabled();
    expect(screen.getByTestId('review-google-hint')).toHaveTextContent(fallbackT('venueFeedback.landing.noGoogle'));
    expect(screen.getByTestId('review-feedback')).toBeEnabled();
    expect(screen.queryByTestId('review-landing-cover')).not.toBeInTheDocument();
  });

  it('tells a signed-out scanner that Duncit feedback asks them to sign in', async () => {
    localStorage.clear();
    renderAt([landing({}, { venue_id: 'v1', src: null, ref: null })], '/review/v1');
    expect(await screen.findByTestId('review-feedback-hint')).toHaveTextContent(fallbackT('venueFeedback.landing.signIn'));
    expect(screen.getByTestId('review-google')).toBeEnabled();
  });

  it('treats storage it cannot read as signed out', async () => {
    // Only the session read is blocked; anything else on the page reads storage as usual.
    const read = Storage.prototype.getItem;
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function blocked(this: Storage, key: string) {
      if (key === 'token') throw new Error('blocked');
      return read.call(this, key);
    });
    renderAt([landing()]);
    expect(await screen.findByTestId('review-feedback-hint')).toHaveTextContent(fallbackT('venueFeedback.landing.signIn'));
  });

  it('says the link no longer works for a venue the server does not open', async () => {
    renderAt([landingError({ result: { errors: [new GraphQLError('Venue not found', { extensions: { code: 'NOT_FOUND' } })] } })]);
    expect(await screen.findByTestId('review-landing-not-found')).toHaveTextContent(fallbackT('venueFeedback.landing.notFound'));
    expect(logs.mWeb.warn).toHaveBeenCalledWith('venueFeedback', 'landing', expect.objectContaining({ venueId: 'v1' }));
  });

  it('says the link no longer works when there is no venue in it', () => {
    renderAt([], '/review');
    expect(screen.getByTestId('review-landing-not-found')).toBeInTheDocument();
  });

  it('offers to try again when the read failed for another reason, and logs a retry that fails too', async () => {
    renderAt([landingError({ error: new Error('Network down') }), landingError({ error: new Error('Still down') }), landing()]);
    const failed = await screen.findByTestId('review-landing-failed');
    expect(failed).toHaveTextContent(fallbackT('venueFeedback.errors.boundary'));
    fireEvent.click(within(failed).getByRole('button', { name: fallbackT('mweb.ordersHistory.retry') }));
    await waitFor(() => expect(logs.mWeb.warn).toHaveBeenCalledWith('venueFeedback', 'landingRetry', expect.objectContaining({ venueId: 'v1' })));
    fireEvent.click(within(await screen.findByTestId('review-landing-failed')).getByRole('button', { name: fallbackT('mweb.ordersHistory.retry') }));
    expect(await screen.findByTestId('review-choices')).toBeInTheDocument();
  });

  it('offers to try again for a server error with no code', async () => {
    renderAt([landingError({ result: { errors: [new GraphQLError('Boom')] } })]);
    expect(await screen.findByTestId('review-landing-failed')).toBeInTheDocument();
  });
});
