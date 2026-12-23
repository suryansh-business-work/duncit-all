import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { GraphQLError } from 'graphql';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logs } from '@duncit/logs';
import { VENUE_FEEDBACK_WINDOW_DAYS } from '@duncit/utils';
import { fallbackT } from '../../../i18n/fallback';
import { MY_VENUE_FEEDBACK, SUBMIT_VENUE_FEEDBACK } from '../queries';
import VenueFeedbackPage from '../VenueFeedbackPage';

/*
  Under test: the signed-in feedback page against its real GraphQL documents —
  which visit is rated, sending (and what is sent), the server's refusal shown
  as it said it, the re-read that turns a sent visit into an edit, picking a
  visit already rated, the "no visit to rate" state, and a failed read.
*/
const h = vi.hoisted(() => ({ meta: vi.fn() }));
vi.mock('../../../app/pageMeta', () => ({ useEntityPageMeta: h.meta }));
vi.mock('../../../utils/dateFormat', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../utils/dateFormat')>()),
  useDateFormat: () => ({ formatDateTime: (value: string) => `at:${value}` }),
}));

const star = (count: number) => fallbackT('venueFeedback.form.star', { vars: { count: String(count) } });
const visit = (id: string, title: string) => ({ experience: 'ATTENDANCE', experience_id: id, title, at: `2026-12-0${id.slice(1)}T18:00:00.000Z` });
const given = (experienceId: string, over: object = {}) => ({
  id: `f-${experienceId}`,
  experience: 'ATTENDANCE',
  experience_id: experienceId,
  overall: 2,
  categories: [{ category: 'SERVICE', rating: 1 }],
  comment: 'Slow tonight',
  tags: ['slow'],
  follow_up_consent: true,
  created_at: '2026-12-03T10:00:00.000Z',
  updated_at: null,
  ...over,
});
const mine = (over: object = {}) => ({
  venue_id: 'v1',
  categories: ['SERVICE'],
  eligible: [visit('e1', 'Board games night'), visit('e2', 'Quiz night')],
  given: [given('e2')],
  ...over,
});
const read = (data: object): MockedResponse => ({
  request: { query: MY_VENUE_FEEDBACK, variables: { venue_id: 'v1' } },
  result: { data: { myVenueFeedback: data } },
});
const failedRead = (): MockedResponse => ({ request: { query: MY_VENUE_FEEDBACK, variables: { venue_id: 'v1' } }, error: new Error('Network down') });
const FRESH_INPUT = { venue_id: 'v1', experience: 'ATTENDANCE', experience_id: 'e1', overall: 4, categories: [], tags: [], follow_up_consent: false };
const send = (outcome: Partial<MockedResponse>): MockedResponse => ({
  request: { query: SUBMIT_VENUE_FEEDBACK, variables: { input: FRESH_INPUT } },
  ...outcome,
});

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

const renderPage = (mocks: MockedResponse[], path = '/venue/v1/feedback') =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <MemoryRouter initialEntries={['/before', path]} initialIndex={1}>
        <Routes>
          <Route path="/venue/:venueId/feedback" element={<VenueFeedbackPage />} />
          <Route path="/no-venue" element={<VenueFeedbackPage />} />
          <Route path="*" element={null} />
        </Routes>
        <Where />
      </MemoryRouter>
    </MockedProvider>,
  );

const rateFirstVisitFour = async () => {
  const overall = within(await screen.findByTestId('venue-feedback-overall'));
  fireEvent.click(overall.getByLabelText(star(4)));
  fireEvent.click(screen.getByTestId('venue-feedback-submit'));
};

beforeEach(() => {
  vi.spyOn(logs.mWeb, 'warn').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe('VenueFeedbackPage', () => {
  it('shows a placeholder while it reads, then the visits with the first one picked', async () => {
    renderPage([read(mine())]);
    expect(screen.getByTestId('venue-feedback-loading')).toHaveAccessibleName(fallbackT('mweb.a11y.loading'));
    const first = await screen.findByTestId('venue-feedback-visit-e1');
    expect(first).toHaveTextContent('Board games night');
    expect(first).toHaveTextContent('at:2026-12-01T18:00:00.000Z');
    expect(within(first).getByRole('radio')).toBeChecked();
    expect(screen.getByRole('group', { name: fallbackT('venueFeedback.form.pick') })).toBeInTheDocument();
    expect(screen.queryByTestId('venue-feedback-editing')).not.toBeInTheDocument();
    expect(h.meta).toHaveBeenCalledWith(fallbackT('venueFeedback.form.title'));
  });

  it('sends the feedback, says it was sent, and re-reads so the visit becomes an edit', async () => {
    renderPage([read(mine()), send({ result: { data: { submitVenueFeedback: { id: 'f-e1', experience_id: 'e1' } } } }), read(mine({ given: [given('e1', { overall: 4 })] }))]);
    await rateFirstVisitFour();
    expect(await screen.findByTestId('venue-feedback-sent')).toHaveTextContent(fallbackT('venueFeedback.form.sent'));
    expect(await screen.findByTestId('venue-feedback-editing')).toBeInTheDocument();
    expect(screen.getByTestId('venue-feedback-submit')).toHaveTextContent(fallbackT('venueFeedback.form.update'));
  });

  it('logs a re-read that fails after a send, and keeps the sent message', async () => {
    renderPage([read(mine()), send({ result: { data: { submitVenueFeedback: { id: 'f-e1', experience_id: 'e1' } } } }), failedRead()]);
    await rateFirstVisitFour();
    await waitFor(() => expect(logs.mWeb.warn).toHaveBeenCalledWith('venueFeedback', 'reload', expect.objectContaining({ venueId: 'v1' })));
    expect(screen.getByTestId('venue-feedback-sent')).toBeInTheDocument();
  });

  it('shows the server’s own reason when it refuses, and it can be dismissed', async () => {
    renderPage([read(mine()), send({ result: { errors: [new GraphQLError('The feedback window for this visit has closed')] } })]);
    await rateFirstVisitFour();
    expect(await screen.findByTestId('venue-feedback-error')).toHaveTextContent('The feedback window for this visit has closed');
    expect(logs.mWeb.warn).toHaveBeenCalledWith('venueFeedback', 'submit', expect.objectContaining({ venueId: 'v1' }));
    expect(screen.queryByTestId('venue-feedback-sent')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /close/i }));
    expect(screen.queryByTestId('venue-feedback-error')).not.toBeInTheDocument();
  });

  it('says it was not sent when the send never reached the server', async () => {
    renderPage([read(mine()), send({ error: new Error('Network down') })]);
    await rateFirstVisitFour();
    expect(await screen.findByTestId('venue-feedback-error')).toHaveTextContent(fallbackT('venueFeedback.form.failed'));
  });

  it('opens a visit already rated on what was said, and clears the last send’s message', async () => {
    renderPage([read(mine()), send({ error: new Error('Network down') })]);
    await rateFirstVisitFour();
    await screen.findByTestId('venue-feedback-error');
    fireEvent.click(within(screen.getByTestId('venue-feedback-visit-e2')).getByRole('radio'));
    expect(screen.getByTestId('venue-feedback-editing')).toHaveTextContent(fallbackT('venueFeedback.form.editing'));
    expect(within(screen.getByTestId('venue-feedback-overall')).getByLabelText(star(2))).toBeChecked();
    expect(screen.getByLabelText(fallbackT('venueFeedback.form.comment'))).toHaveValue('Slow tonight');
    expect(screen.queryByTestId('venue-feedback-error')).not.toBeInTheDocument();
  });

  it('explains who can give feedback, and the window, when there is no visit to rate', async () => {
    renderPage([read(mine({ eligible: [], given: [] }))]);
    const empty = await screen.findByTestId('venue-feedback-not-eligible');
    expect(empty).toHaveTextContent(fallbackT('venueFeedback.form.notEligible'));
    expect(empty).toHaveTextContent(fallbackT('venueFeedback.form.window', { vars: { days: String(VENUE_FEEDBACK_WINDOW_DAYS) } }));
    expect(within(empty).queryByRole('button')).not.toBeInTheDocument();
  });

  it('points someone whose visits have closed to the feedback they gave', async () => {
    renderPage([read(mine({ eligible: [] }))]);
    const empty = await screen.findByTestId('venue-feedback-not-eligible');
    fireEvent.click(within(empty).getByRole('button', { name: fallbackT('venueFeedback.history.title') }));
    expect(screen.getByTestId('where')).toHaveTextContent('/venue-feedback');
  });

  it('logs a failed read and offers to try again', async () => {
    renderPage([failedRead(), read(mine())]);
    const failed = await screen.findByTestId('venue-feedback-load-failed');
    expect(failed).toHaveTextContent(fallbackT('venueFeedback.errors.boundary'));
    expect(logs.mWeb.warn).toHaveBeenCalledWith('venueFeedback', 'load', expect.objectContaining({ venueId: 'v1' }));
    fireEvent.click(within(failed).getByRole('button', { name: fallbackT('mweb.ordersHistory.retry') }));
    expect(await screen.findByTestId('venue-feedback-visit-e1')).toBeInTheDocument();
  });

  it('asks nothing without a venue in the link', () => {
    renderPage([], '/no-venue');
    expect(screen.getByTestId('venue-feedback-load-failed')).toBeInTheDocument();
  });

  it('goes back to where the guest came from', () => {
    renderPage([read(mine())]);
    fireEvent.click(screen.getByTestId('venue-feedback-header-back'));
    expect(screen.getByTestId('where')).toHaveTextContent('/before');
  });
});
