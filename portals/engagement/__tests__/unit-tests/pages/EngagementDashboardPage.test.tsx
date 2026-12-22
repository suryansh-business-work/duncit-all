/**
 * Engagement dashboard: number tiles for every partner and one per kind, two
 * charts (partners by kind, pods by kind), the numbers' age, a refresh that
 * says how it went, and a way back when it fails. No account card.
 */
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import EngagementDashboardPage from '../../../src/pages/dashboard/EngagementDashboardPage';
import { ENGAGEMENT_DASHBOARD, REFRESH_ENGAGEMENT_PARTNERS } from '../../../src/lib/queries';
import { barsByLabel, resetCharts } from '../../mocks/charts';
import { renderAt } from '../../fixtures';

const { notifySuccess, notifyError, dashboards } = vi.hoisted(() => ({ notifySuccess: vi.fn(), notifyError: vi.fn(), dashboards: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifySuccess,
  notifyError,
}));

interface Widget {
  id: string;
  title?: string;
  subtitle?: string;
  content: ReactNode;
  defaultLayout: { x: number; y: number; w: number; h: number };
}
// The grid (drag, resize, saved layouts) is the dashboard package's own and tested there; this checks what the console hands it.
vi.mock('@duncit/dashboard', () => ({
  DuncitDashboard: (props: { dashboardId: string; header: ReactNode; widgets: Widget[] }) => {
    dashboards(props);
    return (
      <main>
        {props.header}
        {props.widgets.map((widget) => (
          <section key={widget.id} data-testid={`widget-${widget.id}`} aria-label={widget.title}>
            {widget.subtitle ? <p>{widget.subtitle}</p> : null}
            {widget.content}
          </section>
        ))}
      </main>
    );
  },
}));

const stats = (kind: string, over: Record<string, number> = {}) => ({
  __typename: 'EngagementKindStats',
  kind,
  partners: 10,
  inactive: 4,
  pods_total: 120,
  pods_conducted: 100,
  pods_last_30d: 7,
  units_sold: 0,
  revenue: 0,
  open_tickets: 2,
  never_contacted: 3,
  ...over,
});

const dashboard = (refreshed_at: string | null) => ({
  __typename: 'EngagementDashboard',
  kinds: [stats('HOST'), stats('BRAND', { units_sold: 52, revenue: 15000, inactive: 1 })],
  total: stats('ALL', { partners: 20, inactive: 8, never_contacted: 6, open_tickets: 4 }),
  inactive_after_days: 30,
  refreshed_at,
});

const dashboardMock = (refreshed_at: string | null = '2026-12-20T10:00:00.000Z'): MockedResponse => ({
  request: { query: ENGAGEMENT_DASHBOARD },
  result: { data: { engagementDashboard: dashboard(refreshed_at) } },
});

const refreshMock = (fail = false): MockedResponse => ({
  request: { query: REFRESH_ENGAGEMENT_PARTNERS },
  result: fail ? { errors: [{ message: 'down' }] } : { data: { refreshEngagementPartners: 20 } },
});

const lastWidgets = (): Widget[] => dashboards.mock.lastCall?.[0].widgets ?? [];

beforeEach(() => {
  notifySuccess.mockClear();
  notifyError.mockClear();
  dashboards.mockClear();
  resetCharts();
});

describe('EngagementDashboardPage', () => {
  it('shows the totals, the inactive window and a tile per kind with the number that matters for it', async () => {
    renderAt(<EngagementDashboardPage />, { mocks: [dashboardMock()] });
    expect(screen.getByRole('progressbar', { name: 'Partner engagement' })).toBeInTheDocument();
    expect(screen.getByTestId('engagement-refreshed-at')).toHaveTextContent('How engaged every onboarded host, venue, club admin and Partner Brand is.');
    await screen.findByTestId('engagement-dashboard');

    expect(screen.getByRole('heading', { level: 1, name: 'Partner engagement' })).toBeInTheDocument();
    expect(within(screen.getByTestId('widget-tile-0')).getByText('Onboarded partners').closest('[class*=MuiCard]')).toHaveTextContent('20');
    expect(within(screen.getByTestId('widget-tile-1')).getByText('8')).toBeInTheDocument();
    expect(screen.getByTestId('engagement-open-inactive')).toHaveTextContent('No activity in the last 30 days');
    expect(screen.getByTestId('engagement-open-inactive')).toHaveAttribute('href', '/partners?inactive=1');
    expect(within(screen.getByTestId('widget-tile-2')).getByText('No call logged with them yet')).toBeInTheDocument();
    expect(within(screen.getByTestId('widget-tile-3')).getByText('4')).toBeInTheDocument();
    expect(screen.getByTestId('engagement-refreshed-at')).toHaveTextContent(/^Numbers from .+\. They refresh every 30 minutes\.$/);

    const host = within(screen.getByTestId('engagement-kind-HOST'));
    expect(host.getByText('Hosts')).toBeInTheDocument();
    expect(host.getByText('Pods: 120 · Inactive: 4')).toBeInTheDocument();
    const brand = within(screen.getByTestId('engagement-kind-BRAND'));
    expect(brand.getByText('Partner Brands')).toBeInTheDocument();
    expect(brand.getByText('Units sold: 52 · Inactive: 1')).toBeInTheDocument();
    expect(brand.queryByText(/^Pods:/)).not.toBeInTheDocument();
    expect(screen.getByTestId('engagement-open-partners')).toHaveAttribute('href', '/partners');
    expect(screen.queryByText('Your account')).not.toBeInTheDocument();
  });

  it('lays the tiles out four to a row under its own key, with the two charts side by side below them', async () => {
    renderAt(<EngagementDashboardPage />, { mocks: [dashboardMock()] });
    await screen.findByTestId('engagement-dashboard');
    expect(dashboards).toHaveBeenLastCalledWith(expect.objectContaining({ dashboardId: 'engagement.overview' }));
    const layout = Object.fromEntries(lastWidgets().map((widget) => [widget.id, widget.defaultLayout]));
    expect(layout['tile-0']).toEqual({ x: 0, y: 0, w: 3, h: 2 });
    expect(layout['tile-3']).toEqual({ x: 9, y: 0, w: 3, h: 2 });
    expect(layout['tile-5']).toEqual({ x: 3, y: 2, w: 3, h: 2 });
    expect(layout['partners-by-kind']).toEqual({ x: 0, y: 4, w: 6, h: 5 });
    expect(layout['pods-by-kind']).toEqual({ x: 6, y: 4, w: 6, h: 5 });
  });

  it('charts active against inactive partners per kind, and pods for every kind but brands', async () => {
    renderAt(<EngagementDashboardPage />, { mocks: [dashboardMock()] });
    await screen.findByTestId('engagement-dashboard');

    expect(within(screen.getByRole('region', { name: 'Partners by kind' })).getByText('Active and inactive partners of each kind.')).toBeInTheDocument();
    const byKind = barsByLabel.get('Partners by kind');
    expect(byKind?.data.labels).toEqual(['Hosts', 'Partner Brands']);
    expect(byKind?.data.datasets.map((set) => [set.label, set.data])).toEqual([
      ['Active', [6, 9]],
      ['Inactive', [4, 1]],
    ]);

    expect(screen.getByRole('region', { name: 'Pods by kind' })).toHaveTextContent('Pods run by hosts, held at venues and run in clubs.');
    const pods = barsByLabel.get('Pods by kind');
    expect(pods?.data.labels).toEqual(['Hosts']);
    expect(pods?.data.datasets.map((set) => [set.label, set.data])).toEqual([
      ['Pods', [120]],
      ['Pods held', [100]],
      ['Pods, 30 days', [7]],
    ]);
  });

  it('says the numbers have not been worked out before the first refresh', async () => {
    renderAt(<EngagementDashboardPage />, { mocks: [dashboardMock(null)] });
    await screen.findByTestId('engagement-dashboard');
    expect(screen.getByTestId('engagement-refreshed-at')).toHaveTextContent('The numbers have not been worked out yet. Refresh them to start.');
  });

  it('refreshes the numbers, says how many partners, and reads the dashboard again', async () => {
    renderAt(<EngagementDashboardPage />, { mocks: [dashboardMock(null), refreshMock(), dashboardMock()] });
    fireEvent.click(await screen.findByTestId('engagement-refresh'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Numbers refreshed for 20 partners.'));
    await waitFor(() => expect(screen.getByTestId('engagement-refreshed-at')).toHaveTextContent(/^Numbers from/));
  });

  it('says so when the refresh fails', async () => {
    renderAt(<EngagementDashboardPage />, { mocks: [dashboardMock(), refreshMock(true)] });
    fireEvent.click(await screen.findByTestId('engagement-refresh'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('The numbers could not be refreshed. Please try again.'));
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('treats a refresh answered without a count as a failure', async () => {
    renderAt(<EngagementDashboardPage />, { mocks: [dashboardMock(), { request: { query: REFRESH_ENGAGEMENT_PARTNERS }, result: { data: null } }] });
    fireEvent.click(await screen.findByTestId('engagement-refresh'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('The numbers could not be refreshed. Please try again.'));
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('says so when the dashboard cannot load, and tries again', async () => {
    renderAt(<EngagementDashboardPage />, {
      mocks: [{ request: { query: ENGAGEMENT_DASHBOARD }, result: { errors: [{ message: 'down' }] } }, dashboardMock()],
    });
    expect(await screen.findByTestId('engagement-dashboard-error')).toHaveTextContent('This could not load. Try again in a moment.');
    expect(screen.getByTestId('engagement-open-partners')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('engagement-dashboard-retry'));
    expect(await screen.findByTestId('engagement-dashboard')).toBeInTheDocument();
  });

  it('keeps the error showing when trying again fails too', async () => {
    const down: MockedResponse = { request: { query: ENGAGEMENT_DASHBOARD }, result: { errors: [{ message: 'down' }] } };
    renderAt(<EngagementDashboardPage />, { mocks: [down, down] });
    fireEvent.click(await screen.findByTestId('engagement-dashboard-retry'));
    await waitFor(() => expect(screen.getByTestId('engagement-dashboard-error')).toBeInTheDocument());
    expect(screen.queryByTestId('engagement-dashboard')).not.toBeInTheDocument();
  });
});
