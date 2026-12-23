import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logs } from '@duncit/logs';
import { fallbackT } from '../../../i18n/fallback';
import { MY_VENUE_FEEDBACK_HISTORY } from '../queries';
import VenueFeedbackHistoryPage from '../VenueFeedbackHistoryPage';

/*
  Under test: Your venue feedback against its real document — each feedback
  with its stars, words and date and a way to its venue; the empty list; and a
  failed read with a retry (itself logged when it fails).
*/
const h = vi.hoisted(() => ({ meta: vi.fn() }));
vi.mock('../../../app/pageMeta', () => ({ useEntityPageMeta: h.meta }));
vi.mock('../../../utils/dateFormat', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../utils/dateFormat')>()),
  useDateFormat: () => ({ formatDateTime: (value: string) => `at:${value}` }),
}));

const rows = [
  { id: 'f1', venue_id: 'v1', overall: 5, comment: 'Lovely staff', created_at: '2026-12-10T10:00:00.000Z' },
  { id: 'f2', venue_id: 'v2', overall: 2, comment: '', created_at: null },
];
const history = (data: unknown[]): MockedResponse => ({ request: { query: MY_VENUE_FEEDBACK_HISTORY }, result: { data: { myVenueFeedbackHistory: data } } });
const failed = (): MockedResponse => ({ request: { query: MY_VENUE_FEEDBACK_HISTORY }, error: new Error('Network down') });

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

const renderPage = (mocks: MockedResponse[]) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <MemoryRouter initialEntries={['/pod-history', '/venue-feedback']} initialIndex={1}>
        <Routes>
          <Route path="/venue-feedback" element={<VenueFeedbackHistoryPage />} />
          <Route path="*" element={null} />
        </Routes>
        <Where />
      </MemoryRouter>
    </MockedProvider>,
  );

beforeEach(() => {
  vi.spyOn(logs.mWeb, 'warn').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe('VenueFeedbackHistoryPage', () => {
  it('lists each feedback with its stars, words and date, linking to its venue', async () => {
    renderPage([history(rows)]);
    expect(screen.getByTestId('venue-feedback-history-loading')).toBeInTheDocument();
    const first = await screen.findByTestId('venue-feedback-history-f1');
    expect(within(first).getByRole('img', { name: fallbackT('venueFeedback.form.star', { vars: { count: '5' } }) })).toBeInTheDocument();
    expect(first).toHaveTextContent('Lovely staff');
    expect(first).toHaveTextContent('at:2026-12-10T10:00:00.000Z');
    expect(within(first).getByRole('link', { name: fallbackT('venueFeedback.history.open') })).toHaveAttribute('href', '/venue/v1');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(fallbackT('venueFeedback.history.title'));
    expect(h.meta).toHaveBeenCalledWith(fallbackT('venueFeedback.history.title'));
  });

  it('draws no empty words or date for a feedback without them', async () => {
    renderPage([history(rows)]);
    const second = await screen.findByTestId('venue-feedback-history-f2');
    expect(second).not.toHaveTextContent('at:');
    expect(second.querySelectorAll('p')).toHaveLength(0);
    expect(within(second).getByRole('link')).toHaveAttribute('href', '/venue/v2');
  });

  it('says so when no feedback was given yet', async () => {
    renderPage([history([])]);
    expect(await screen.findByTestId('venue-feedback-history-empty')).toHaveTextContent(fallbackT('venueFeedback.history.empty'));
  });

  it('logs a failed read, offers to try again and logs a retry that fails too', async () => {
    renderPage([failed(), failed(), history(rows)]);
    const box = await screen.findByTestId('venue-feedback-history-failed');
    expect(box).toHaveTextContent(fallbackT('venueFeedback.errors.boundary'));
    expect(logs.mWeb.warn).toHaveBeenCalledWith('venueFeedback', 'history', expect.anything());
    const retry = () => fireEvent.click(within(screen.getByTestId('venue-feedback-history-failed')).getByRole('button', { name: fallbackT('mweb.ordersHistory.retry') }));
    retry();
    await waitFor(() => expect(logs.mWeb.warn).toHaveBeenCalledWith('venueFeedback', 'historyRetry', expect.anything()));
    await screen.findByTestId('venue-feedback-history-failed');
    retry();
    expect(await screen.findByTestId('venue-feedback-history-f1')).toBeInTheDocument();
  });

  it('goes back to where the member came from', () => {
    renderPage([history(rows)]);
    fireEvent.click(screen.getByTestId('venue-feedback-history-header-back'));
    expect(screen.getByTestId('where')).toHaveTextContent('/pod-history');
  });
});
