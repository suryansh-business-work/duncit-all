import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { Route, useLocation } from 'react-router';
import type { ChartData } from 'chart.js';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import { renderWithProviders } from '../testkit';
import { makeDashboardTrend, makeMarketingDashboard, marketingDashboardMock } from '../mocks';

vi.mock('@duncit/table', () => import('./table-mock'));

/** Who is signed in: a manager unless a test says otherwise. */
const session = vi.hoisted(() => ({ user: null as { user_id: string; roles: string[] } | null }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: session.user }),
}));

// jsdom has no canvas: the chart hands back the data it was given for the test to read.
vi.mock('react-chartjs-2', () => ({
  Line: ({ data, 'aria-label': ariaLabel }: { data: ChartData; 'aria-label': string }) => (
    <div
      role="img"
      aria-label={ariaLabel}
      data-labels={JSON.stringify(data.labels)}
      data-series={JSON.stringify(data.datasets.map((set) => set.label))}
    />
  ),
}));

import DashboardPage from '../../src/pages/dashboard-page/DashboardPage';

const MANAGER = { user_id: 'u1', roles: ['MARKETING_MANAGER'] };

afterEach(() => {
  session.user = MANAGER;
  vi.clearAllMocks();
});
session.user = MANAGER;

function Where() {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{`${pathname}${search}`}</output>;
}

const renderDashboard = (mocks = [marketingDashboardMock()]) =>
  renderWithProviders(<DashboardPage />, {
    mocks,
    initialEntries: ['/'],
    routes: (
      <>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/publish/calendar" element={<Where />} />
        <Route path="/social/inbox" element={<Where />} />
        <Route path="/approvals" element={<Where />} />
        <Route path="/activity" element={<Where />} />
        <Route path="/analytics/overview" element={<Where />} />
      </>
    ),
  });

const where = async () => (await screen.findByTestId('where')).textContent;
const board = makeMarketingDashboard();

describe('Dashboard › one request for the board and its trend', () => {
  it('asks for the trend over the same 30 days the board reads, today included, across every network', async () => {
    const asked: Record<string, unknown>[] = [];
    const record = (vars: Record<string, unknown>) => {
      asked.push(vars);
      return true;
    };
    renderDashboard([marketingDashboardMock({}, { variables: record })]);
    await screen.findByTestId('dashboard-insights');
    const { days, trend } = asked[0] as { days: number; trend: { from: string; to: string } };
    expect(days).toBe(30);
    expect(trend.to).toBe(format(new Date(), 'yyyy-MM-dd'));
    expect(differenceInCalendarDays(parseISO(trend.to), parseISO(trend.from))).toBe(29);
    // No platforms: cached apart from the Analytics page's own read of the same days.
    expect(Object.keys(trend)).toEqual(['from', 'to']);
  });
});

describe('Dashboard › Insights', () => {
  it('lists the most urgent observations first, each saying how urgent it is', async () => {
    renderDashboard();
    const card = await screen.findByTestId('dashboard-insights');
    const items = within(card).getAllByRole('link');
    expect(items).toHaveLength(6);
    expect(items[0]).toHaveTextContent('1 post failed to publish — retry it from the calendar');
    expect(within(items[0]).getByTitle('Urgent')).toBeInTheDocument();
    expect(within(card).getByTestId('insight-approvalsWaiting')).toHaveTextContent('2 runs are waiting for approval');
    expect(within(card).getByTestId('insight-inboxUnassigned')).toHaveAttribute('data-severity', 'warning');
  });

  it('opens the page where acting on an insight starts', async () => {
    renderDashboard();
    fireEvent.click(await screen.findByTestId('insight-failedPosts'));
    expect(await where()).toBe('/publish/calendar');
  });

  it('sends a manager to Approvals', async () => {
    renderDashboard();
    fireEvent.click(await screen.findByTestId('insight-approvalsWaiting'));
    expect(await where()).toBe('/approvals');
  });

  it('sends an editor, or anyone whose roles are not known yet, to the same runs on Activity', async () => {
    session.user = { user_id: 'u2', roles: ['MARKETING_EDITOR'] };
    const { unmount } = renderDashboard();
    fireEvent.click(await screen.findByTestId('insight-approvalsWaiting'));
    expect(await where()).toBe('/activity?status=AWAITING_APPROVAL');
    unmount();

    session.user = null;
    renderDashboard();
    fireEvent.click(await screen.findByTestId('dashboard-pipeline-approval'));
    expect(await where()).toBe('/activity?status=AWAITING_APPROVAL');
  });

  it('says nothing stands out on a quiet console', async () => {
    renderDashboard([
      marketingDashboardMock(
        {
          links: { ...board.links, total_clicks: 0, conversions: 0 },
          campaigns: { ...board.campaigns, failed: 0, recipients: 0 },
          social: { ...board.social, failed: 0, attention: 0, by_platform: [] },
          leads: { ...board.leads, found: 0 },
          runs: { awaiting_approval: 0, running: 0, completed: 0, failed: 0, spend: 0 },
          inbox: { open: 0, flagged: 0, unassigned: 0, mine: 0, open_dms: 0 },
        },
        { trend: makeDashboardTrend({ engagement: Array<number>(15).fill(0) }) },
      ),
    ]);
    expect(await screen.findByTestId('dashboard-insights-empty')).toHaveTextContent('Nothing stands out right now');
  });
});

describe('Dashboard › Inbox workload', () => {
  it('counts the Inbox the way its own cards do, each row opening that slice', async () => {
    renderDashboard();
    const card = await screen.findByTestId('dashboard-inbox');
    expect(within(card).getByText('Inbox')).toBeInTheDocument();
    expect(within(card).getByTestId('dashboard-inbox-OPEN')).toHaveTextContent('Open14');
    expect(within(card).getByTestId('dashboard-inbox-FLAGGED')).toHaveTextContent('Flagged3');
    expect(within(card).getByTestId('dashboard-inbox-MINE')).toHaveTextContent('Mine2');
    expect(within(card).getByTestId('dashboard-inbox-DMS')).toHaveTextContent('Open DMs6');
    fireEvent.click(within(card).getByTestId('dashboard-inbox-UNASSIGNED'));
    expect(await where()).toBe('/social/inbox?channel=all&view=UNASSIGNED');
  });

  it('opens the open DMs on the DMs tab', async () => {
    renderDashboard();
    fireEvent.click(await screen.findByTestId('dashboard-inbox-DMS'));
    expect(await where()).toBe('/social/inbox?channel=dms&view=OPEN');
  });

  it('says the Inbox is clear instead of drawing empty bars', async () => {
    renderDashboard([marketingDashboardMock({ inbox: { open: 0, flagged: 0, unassigned: 0, mine: 0, open_dms: 0 } })]);
    const card = await screen.findByTestId('dashboard-inbox');
    expect(within(card).getByText('Nothing open in the Inbox.')).toBeInTheDocument();
    expect(within(card).queryByRole('link')).not.toBeInTheDocument();
  });
});

describe('Dashboard › Publishing pipeline', () => {
  it('shows every stage in the order posts move, a stage with nothing in it included', async () => {
    renderDashboard([marketingDashboardMock({ social: { ...board.social, upcoming: 0 } })]);
    const card = await screen.findByTestId('dashboard-pipeline');
    expect(within(card).getByText('Published in the last 30 days; the rest as it stands now')).toBeInTheDocument();
    expect(within(card).getAllByRole('link').map((row) => row.textContent)).toEqual([
      'Runs waiting for approval2',
      'Scheduled0',
      'Published9',
      'Failed on a network1',
    ]);
    fireEvent.click(within(card).getByTestId('dashboard-pipeline-published'));
    expect(await where()).toBe('/publish/calendar');
  });

  it('says so when nothing has been written, queued or published', async () => {
    renderDashboard([
      marketingDashboardMock({
        social: { ...board.social, published: 0, upcoming: 0, failed: 0 },
        runs: { ...board.runs, awaiting_approval: 0 },
      }),
    ]);
    const card = await screen.findByTestId('dashboard-pipeline');
    expect(within(card).getByText('Nothing scheduled, published or waiting yet.')).toBeInTheDocument();
  });
});

describe('Dashboard › Trend', () => {
  const chart = () => screen.getByTestId('dashboard-trend-chart').querySelector('[role="img"]');

  it('draws engagement, new leads and clicks per day, with the totals as its text alternative', async () => {
    renderDashboard();
    const card = await screen.findByTestId('dashboard-trend');
    expect(within(card).getByText('Engagement, new leads and clicks per day')).toBeInTheDocument();
    expect(chart()).toHaveAttribute('aria-label', 'Engagement, new leads and clicks per day');
    expect(JSON.parse(chart()?.getAttribute('data-series') ?? '[]')).toEqual(['Engagement', 'New leads', 'Link clicks']);
    expect(JSON.parse(chart()?.getAttribute('data-labels') ?? '[]')).toHaveLength(15);
    expect(screen.getByTestId('dashboard-trend-totals')).toHaveTextContent('Last 15 days: 215 engagement · 15 new leads · 60 link clicks');
    fireEvent.click(within(card).getByText('Open analytics'));
    expect(await where()).toBe('/analytics/overview');
  });

  it('says nothing was recorded instead of drawing flat lines', async () => {
    const flat = makeDashboardTrend({ engagement: Array<number>(15).fill(0), new_leads: Array<number>(15).fill(0), clicks: Array<number>(15).fill(0) });
    renderDashboard([marketingDashboardMock({}, { trend: flat })]);
    expect(await screen.findByTestId('dashboard-trend-empty')).toHaveTextContent('Nothing recorded in these days yet.');
    expect(screen.queryByTestId('dashboard-trend-chart')).not.toBeInTheDocument();
  });
});
