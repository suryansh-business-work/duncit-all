import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { BACKFILL_UPLOADED_FILES, UPLOADS_DASHBOARD } from '../../../src/pages/dashboard/queries';
import { chartLabelled, charts, optionAt, resetCharts } from '../../mocks/charts';
import { dashboard } from '../../mocks/fixtures';
import { renderWithProviders } from '../../testkit';

const m = vi.hoisted(() => ({
  superAdmin: false,
  seen: [] as Array<{ days: number }>,
  confirm: vi.fn(),
  notifySuccess: vi.fn(),
  notifyError: vi.fn(),
}));
vi.mock('../../../src/lib/roles', () => ({ useIsSuperAdmin: () => m.superAdmin, useCanManageUploads: () => m.superAdmin }));
vi.mock('react-chartjs-2', () => import('../../mocks/charts'));
vi.mock('@duncit/dialogs', async (io) => ({
  ...(await io<typeof import('@duncit/dialogs')>()),
  useConfirm: () => m.confirm,
  notifySuccess: m.notifySuccess,
  notifyError: m.notifyError,
}));

import DashboardPage from '../../../src/pages/dashboard/DashboardPage';

const dashboardMock = (data: ReturnType<typeof dashboard>): MockedResponse => ({
  request: {
    query: UPLOADS_DASHBOARD,
    variables: (vars: { days: number }) => {
      m.seen.push(vars);
      return true;
    },
  },
  result: { data: { uploadsDashboard: data } },
  maxUsageCount: 10,
});

beforeEach(() => {
  // Only the clock is fake — Apollo's mocked link still answers on real timers.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-27T06:00:00.000Z'));
  m.superAdmin = false;
  m.seen = [];
  m.confirm.mockReset();
  m.notifySuccess.mockReset();
  m.notifyError.mockReset();
  resetCharts();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('DashboardPage', () => {
  it('asks for the last 30 days and shows the headline numbers', async () => {
    renderWithProviders(<DashboardPage />, { mocks: [dashboardMock(dashboard())] });
    expect(screen.getByRole('heading', { level: 1, name: 'Uploads dashboard' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('uploads-kpi-files')).toHaveTextContent('1,234'));
    expect(m.seen[0]).toEqual({ days: 30 });
    expect(screen.getByTestId('uploads-kpi-size')).toHaveTextContent('5 GB');
    expect(screen.getByTestId('uploads-kpi-imagekit')).toHaveTextContent('1,200 · 3 GB');
    expect(screen.getByTestId('uploads-kpi-vps')).toHaveTextContent('34 · 2 GB');
    expect(screen.getByTestId('uploads-kpi-deleted')).toHaveTextContent('12');
    expect(screen.getByTestId('uploads-kpi-disk')).toHaveTextContent('40 GB');
    expect(screen.getByTestId('uploads-kpi-disk')).toHaveTextContent('40% of 100 GB free · media uses 2 GB');
    expect(screen.getByRole('button', { name: 'Last 30 days' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('draws every chart from the answer, with quiet days filled in as zeros', async () => {
    renderWithProviders(<DashboardPage />, { mocks: [dashboardMock(dashboard())] });
    await screen.findByTestId('uploads-activity-chart');
    const activity = chartLabelled('files uploaded');
    expect(activity?.type).toBe('line');
    expect(activity?.data.datasets[0].data).toHaveLength(30);
    expect(activity?.data.datasets[0].data.at(-2)).toBe(6);
    expect(activity?.data.datasets[1].data.at(-2)).toBe(1);
    expect(activity?.data.datasets[0].data[0]).toBe(0);
    expect(activity?.label).toBe('6 files uploaded and 1 deleted over the last 30 days');

    const bytes = chartLabelled('uploaded over the last');
    expect(bytes?.data.datasets[0].data.at(-2)).toBe(2048);
    expect((optionAt(bytes, 'scales.y.ticks.callback') as (v: number) => string)(1024 ** 2)).toBe('1 MB');
    expect((optionAt(bytes, 'plugins.tooltip.callbacks.label') as (i: { raw: unknown }) => string)({ raw: 2048 })).toBe('2 KB');

    expect(chartLabelled('By kind')?.data.labels).toEqual(['Image', 'Video']);
    expect(chartLabelled('By store')?.data.datasets[0].data).toEqual([1200, 34]);
    expect(chartLabelled('AI audit')?.data.datasets[0].data).toEqual([1, 5, 900, 2, 326]);
    // Bars run largest first; a blank surface reads as Unknown.
    expect(chartLabelled('By surface')?.data.labels).toEqual(['Mobile app', 'Portals', 'Unknown']);
    expect(chartLabelled('By source')?.data.labels).toEqual(['Upload', 'Backfill']);
    expect(charts.every((chart) => chart.options.animation === false)).toBe(true);

    const uploaders = within(screen.getByTestId('uploads-top-uploaders'));
    expect(uploaders.getByText('Asha Rao')).toBeInTheDocument();
    expect(uploaders.getByText('40 files · 1 MB')).toBeInTheDocument();
    expect(uploaders.getByText('Unknown')).toBeInTheDocument();
  });

  it('switches the window from the URL and from the range buttons', async () => {
    renderWithProviders(<DashboardPage />, { mocks: [dashboardMock(dashboard())], initialEntries: ['/?days=90'] });
    await waitFor(() => expect(m.seen[0]).toEqual({ days: 90 }));
    expect(screen.getByRole('button', { name: 'Last 90 days' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Last 7 days' }));
    await waitFor(() => expect(m.seen.at(-1)).toEqual({ days: 7 }));
    expect(screen.getByRole('button', { name: 'Last 7 days' })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(chartLabelled('files uploaded')?.data.datasets[0].data).toHaveLength(7));
  });

  it('falls back to 30 days for a window it does not offer', async () => {
    renderWithProviders(<DashboardPage />, { mocks: [dashboardMock(dashboard())], initialEntries: ['/?days=12'] });
    await waitFor(() => expect(m.seen[0]).toEqual({ days: 30 }));
  });

  it('says nothing is recorded yet instead of drawing empty charts', async () => {
    renderWithProviders(<DashboardPage />, { mocks: [dashboardMock(dashboard({ total_files: 0, by_day: [] }))] });
    expect(await screen.findByTestId('uploads-dashboard-empty')).toHaveTextContent('No files are recorded yet.');
    expect(screen.queryByTestId('line-chart')).not.toBeInTheDocument();
  });

  it('says a split is empty instead of drawing it', async () => {
    renderWithProviders(<DashboardPage />, {
      mocks: [dashboardMock(dashboard({ by_kind: [], by_source: [], top_uploaders: [] }))],
    });
    expect(await screen.findByTestId('uploads-by-kind-empty')).toHaveTextContent('Nothing in this window yet.');
    expect(screen.getByTestId('uploads-by-source-empty')).toBeInTheDocument();
    expect(screen.getByTestId('uploads-top-uploaders-empty')).toBeInTheDocument();
  });

  it('says it could not load, and loads again on Try again', async () => {
    renderWithProviders(<DashboardPage />, {
      mocks: [{ request: { query: UPLOADS_DASHBOARD, variables: () => true }, error: new Error('Failed to fetch') }, dashboardMock(dashboard())],
    });
    expect(await screen.findByText('We could not load this. Please try again.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByTestId('uploads-kpi-files')).toHaveTextContent('1,234'));
  });

  it('offers the ImageKit backfill to a super admin only', async () => {
    renderWithProviders(<DashboardPage />, { mocks: [dashboardMock(dashboard())] });
    await screen.findByTestId('uploads-activity-chart');
    expect(screen.queryByTestId('uploads-backfill')).not.toBeInTheDocument();
  });

  it('backfills once confirmed, says what it added and reloads the numbers', async () => {
    m.superAdmin = true;
    m.confirm.mockResolvedValue(true);
    const backfill: MockedResponse = {
      request: { query: BACKFILL_UPLOADED_FILES },
      result: { data: { backfillUploadedFiles: { __typename: 'UploadsBackfillResult', scanned: 1500, added: 266 } } },
    };
    renderWithProviders(<DashboardPage />, { mocks: [dashboardMock(dashboard()), backfill] });
    fireEvent.click(await screen.findByTestId('uploads-backfill'));
    await waitFor(() => expect(m.notifySuccess).toHaveBeenCalledWith('Checked 1,500 ImageKit files and recorded 266 new ones.'));
    expect(m.confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Backfill from ImageKit?' }));
    await waitFor(() => expect(m.seen.length).toBeGreaterThan(1));
  });

  it('runs nothing when the backfill is declined, and reports a refusal', async () => {
    m.superAdmin = true;
    m.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const refused: MockedResponse = { request: { query: BACKFILL_UPLOADED_FILES }, error: new Error('Only a super admin can backfill') };
    renderWithProviders(<DashboardPage />, { mocks: [dashboardMock(dashboard()), refused] });
    fireEvent.click(await screen.findByTestId('uploads-backfill'));
    await waitFor(() => expect(m.confirm).toHaveBeenCalledTimes(1));
    expect(m.notifySuccess).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('uploads-backfill'));
    await waitFor(() => expect(m.notifyError).toHaveBeenCalledWith('Only a super admin can backfill'));
  });
});
