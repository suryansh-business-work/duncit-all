import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { businessesMock, dashboardMock, makeBusiness, makeDashboard, seeTours, STORE, syncBusinessMock, type Asked } from '../mocks/competitors.mock';

vi.mock('@duncit/table', async () => (await import('../mocks/competitors.mock')).competitorTable());
vi.mock('react-chartjs-2', () => ({ Line: ({ 'aria-label': label }: { 'aria-label': string }) => <div role="img" aria-label={label} />, Bar: ({ 'aria-label': label }: { 'aria-label': string }) => <div role="img" aria-label={label} /> }));
const dates = vi.hoisted(() => ({ formatDateTime: (date: Date | string) => `at ${new Date(date).toISOString().slice(0, 16)}` }));
vi.mock('@duncit/app-settings', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/app-settings')>()), useDateFormat: () => dates }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1', roles: ['MARKETING_EDITOR'] } }),
}));
const dialogs = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notify: dialogs.notify }));
const polls = vi.hoisted(() => [] as boolean[]);
vi.mock('../../src/pages/competitors/usePolling', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/pages/competitors/usePolling')>();
  return {
    ...actual,
    usePolling: (running: boolean, start: (ms: number) => void, stop: () => void) => {
      polls.push(running);
      actual.usePolling(running, start, stop);
    },
  };
});

import CompetitorsDashboardPage from '../../src/pages/competitors/dashboard';

/** Marketing › Competitors › Dashboard: where Duncit stands in one business, and in each of them. */

const open = (mocks: MockedResponse[], path = '/competitors') => renderWithProviders(<CompetitorsDashboardPage />, { mocks, initialEntries: [path] });
const kpi = (key: string) => screen.findByTestId(`kpi-${key}`);

beforeEach(() => {
  vi.clearAllMocks();
  polls.length = 0;
  seeTours();
});

describe('the figures', () => {
  it('waits for them, with nothing in their place', async () => {
    open([businessesMock(), dashboardMock(undefined, { waits: true })]);
    expect(await screen.findByTestId('dashboard-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('analytics-kpis')).not.toBeInTheDocument();
  });

  it('shows each one with what it counts', async () => {
    open([businessesMock(), dashboardMock()]);
    const own = await kpi('own');
    expect(own).toHaveTextContent('Your score');
    expect(own).toHaveTextContent('55.4 of 100');
    expect(own).toHaveTextContent('60% of it was measured');
    expect(await kpi('competitors')).toHaveTextContent('4');
    expect(await kpi('sources')).toHaveTextContent('12');
    expect(await kpi('sources')).toHaveTextContent('2 could not be read');
    expect(await kpi('new')).toHaveTextContent('34');
    expect(await kpi('found')).toHaveTextContent('5');
    expect(await kpi('suggestions')).toHaveTextContent('6');
    expect(screen.getByText('Last read at 2026-11-30T06:00')).toBeInTheDocument();
    expect(screen.queryByTestId('dashboard-loading')).not.toBeInTheDocument();
  });

  it('says our score was not measured when Duncit is not in the ranking, and that nothing was read', async () => {
    open([businessesMock([makeBusiness({ last_synced_at: null })]), dashboardMock(makeDashboard({ ranking: [], business: { id: 'b1', name: 'Pods', syncing: false, last_synced_at: null } }))]);
    const own = await kpi('own');
    expect(own).toHaveTextContent('Not measured');
    expect(own).toHaveTextContent('0% of it was measured');
    expect(screen.getByText('Not read yet')).toBeInTheDocument();
  });

  it('says why they could not be read', async () => {
    open([businessesMock(), dashboardMock(undefined, { failWith: 'Access denied' })]);
    expect(await screen.findByText('Access denied')).toBeInTheDocument();
    expect(screen.queryByTestId('dashboard-loading')).not.toBeInTheDocument();
    expect(screen.queryByTestId('analytics-kpis')).not.toBeInTheDocument();
  });

  it('asks for 30 days, and for the window that is picked; pressing it again keeps it', async () => {
    const asked: Asked = [];
    open([businessesMock(), dashboardMock(undefined, { asked })], '/competitors?business=b2');
    await kpi('own');
    const window = within(screen.getByRole('group', { name: 'Days shown' }));
    expect(window.getByRole('button', { name: '30 days' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(window.getByRole('button', { name: '7 days' }));
    await waitFor(() => expect(window.getByRole('button', { name: '7 days' })).toHaveAttribute('aria-pressed', 'true'));
    await kpi('own');
    fireEvent.click(window.getByRole('button', { name: '7 days' }));
    expect(window.getByRole('button', { name: '7 days' })).toHaveAttribute('aria-pressed', 'true');
    expect(asked).toEqual([
      { business_id: 'b2', days: 30 },
      { business_id: 'b2', days: 7 },
    ]);
  });

  it('keeps the last figures on screen while another window is read', async () => {
    open([businessesMock(), dashboardMock(undefined, { times: 1 }), dashboardMock(undefined, { failWith: 'The server is busy' })], '/competitors?business=b2');
    await kpi('own');
    fireEvent.click(screen.getByRole('button', { name: '7 days' }));
    expect(screen.queryByTestId('dashboard-loading')).not.toBeInTheDocument();
    await kpi('own');
    expect(await screen.findByText('The server is busy')).toBeInTheDocument();
  });

  it('asks for nothing until there is a business', async () => {
    const asked: Asked = [];
    open([businessesMock([]), dashboardMock(undefined, { asked })]);
    expect(await screen.findByTestId('no-business')).toBeInTheDocument();
    expect(asked).toEqual([]);
  });
});

describe('the ways on', () => {
  it('lead to this business’s competitors, suggestions, search results and comparison', async () => {
    open([businessesMock(), dashboardMock()]);
    await kpi('own');
    const to = (name: string) => screen.getAllByRole('link', { name }).map((link) => link.getAttribute('href'));
    expect(to('All competitors')).toEqual(['/competitors/all?business=b1']);
    expect(to('Suggestions')).toEqual(['/competitors/suggestions?business=b1']);
    expect(to('Found online')).toEqual(['/competitors/all?business=b1&selectedtab=found']);
    expect(to('Open comparison')).toEqual(['/competitors/analysis?business=b1']);
  });

  it('the latest comparison is quoted, with when it was made', async () => {
    open([businessesMock(), dashboardMock()]);
    const latest = within(await screen.findByTestId('latest-comparison'));
    expect(latest.getByText('Misfits leads on reach')).toBeInTheDocument();
    expect(latest.getByText('They post twice as often.')).toBeInTheDocument();
    expect(screen.getByText('at 2026-11-29T06:00')).toBeInTheDocument();
  });

  it('before the first comparison says when it will come', async () => {
    open([businessesMock(), dashboardMock(makeDashboard({ latest_analysis: null }))]);
    expect(await screen.findByText('No comparison yet. It runs by itself once a competitor has been read.')).toBeInTheDocument();
    expect(screen.queryByText('at 2026-11-29T06:00')).not.toBeInTheDocument();
  });

  it('works while the server names no business', async () => {
    open([businessesMock(), dashboardMock(makeDashboard({ business: null }))]);
    await kpi('own');
    expect(screen.getByRole('link', { name: 'All competitors' })).toHaveAttribute('href', '/competitors/all');
    expect(screen.getByRole('link', { name: 'Found online' })).toHaveAttribute('href', '/competitors/all?selectedtab=found');
    expect(screen.getByRole('link', { name: 'Open comparison' })).toHaveAttribute('href', '/competitors/analysis');
  });

  it('a business with no competitor is told how to get some, not shown empty charts', async () => {
    const empty = makeDashboard({ totals: { ...makeDashboard().totals, competitors: 0 } });
    open([businessesMock(), dashboardMock(empty)]);
    const card = within(await screen.findByTestId('dashboard-empty'));
    expect(card.getByText('No competitors in this business yet')).toBeInTheDocument();
    expect(card.getByRole('link', { name: 'Add competitors' })).toHaveAttribute('href', '/competitors/all?business=b1');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Ranking' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Your score in every business' })).toBeInTheDocument();
  });
});

describe('Read now', () => {
  it('reads the business that is shown, and then says it is being read', async () => {
    const asked: Asked = [];
    open([businessesMock(undefined, { times: 1 }), businessesMock([makeBusiness({ syncing: true }), STORE]), dashboardMock(), syncBusinessMock({ asked })]);
    fireEvent.click(await screen.findByRole('button', { name: 'Read now' }));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Reading has started. New figures appear here as they come in.', 'success'));
    expect(asked).toEqual([{ business_id: 'b1' }]);
    expect(await screen.findByRole('button', { name: 'Reading…' })).toBeDisabled();
    expect(polls.at(-1)).toBe(true);
  });

  it('says why it could not start, and may be pressed again', async () => {
    open([businessesMock(), dashboardMock(), syncBusinessMock({ failWith: 'Already reading' })]);
    fireEvent.click(await screen.findByRole('button', { name: 'Read now' }));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Already reading', 'error'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Read now' })).toBeEnabled());
  });

  it('cannot be pressed while the business is being read, and the page asks again', async () => {
    open([businessesMock([makeBusiness({ syncing: true })]), dashboardMock(makeDashboard({ business: { id: 'b1', name: 'Pods', syncing: true, last_synced_at: null } }))]);
    expect(await screen.findByRole('button', { name: 'Reading…' })).toBeDisabled();
    expect(polls.at(-1)).toBe(true);
  });

  it('a business that is not being read is not asked about again', async () => {
    open([businessesMock(), dashboardMock()]);
    await kpi('own');
    expect(polls).not.toContain(true);
  });
});
