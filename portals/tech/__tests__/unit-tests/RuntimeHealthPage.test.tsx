import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import type { RuntimeHealthErrorSample, RuntimeHealthOverview } from '../../src/pages/runtime-health/queries';
import { deploymentStatusMeta, percent, shortSha } from '../../src/pages/runtime-health/queries';

type QueryState = { data?: unknown; loading?: boolean; error?: Error };
const state: Record<string, QueryState> = {};
const calls: Array<{ name: string; options: { variables?: Record<string, unknown>; skip?: boolean } }> = [];
const refetch = vi.fn().mockResolvedValue({});

const nameOf = (doc: { definitions: Array<{ name?: { value: string } }> }) => doc.definitions[0]?.name?.value ?? '';

vi.mock('@apollo/client/react', async (io) => ({
  ...(await io<typeof import('@apollo/client/react')>()),
  useQuery: (doc: Parameters<typeof nameOf>[0], options: { variables?: Record<string, unknown>; skip?: boolean }) => {
    const name = nameOf(doc);
    calls.push({ name, options });
    if (options?.skip) return { loading: false, refetch };
    return { loading: false, refetch, ...state[name] };
  },
}));

// Chart.js needs a real canvas; jsdom has none. The stand-in renders the
// series it was handed so the test still checks what the chart is given.
vi.mock('react-chartjs-2', () => ({
  Bar: ({ data }: { data: { labels: string[]; datasets: Array<{ label: string; data: number[] }> } }) => (
    <div data-testid="bar">
      {data.datasets.map((d) => `${d.label}:${d.data.join(',')}`).join('|')}
    </div>
  ),
}));

import RuntimeHealthPage from '../../src/pages/runtime-health';

const overview = (over: Partial<RuntimeHealthOverview> = {}): RuntimeHealthOverview => ({
  environment: 'staging',
  hours: 24,
  generatedAt: '2026-12-02T10:00:00.000Z',
  release: 'abcdef1234567890',
  totalErrors: 7,
  totalCrashes: 2,
  apps: [{ source: 'portal:crm', errors: 5, crashes: 2, warnings: 1, lastSeenAt: '2026-12-02T09:00:00.000Z', latestRelease: '1.4.0' }],
  failedRoutes: [{ source: 'portal:crm', page: '/leads', errors: 5, lastMessage: 'x is undefined', lastSeenAt: null }],
  apiFailures: [{ operation: 'CrmLeads', errors: 3, requests: 40, errorRate: 0.075 }],
  trend: [
    { bucket: '2026-12-02T08:00:00.000Z', errors: 3, crashes: 1 },
    { bucket: '2026-12-02T09:00:00.000Z', errors: 4, crashes: 1 },
  ],
  deployments: [
    {
      id: 'd1',
      environment: 'staging',
      release: '1234567890abcdef',
      services: ['server', 'crm'],
      status: 'ROLLED_BACK',
      smokePassed: false,
      smokeSummary: 'critical crm: pageerror boom',
      rolledBack: true,
      startedAt: '2026-12-02T09:30:00.000Z',
      finishedAt: null,
      runUrl: 'https://github.com/org/repo/actions/runs/1',
    },
  ],
  ...over,
});

const sample = (over: Partial<RuntimeHealthErrorSample> = {}): RuntimeHealthErrorSample => ({
  id: 's1',
  message: 'x is undefined',
  name: 'TypeError',
  stack: 'at Leads (leads.tsx:10)',
  release: 'fedcba9876543210',
  url: null,
  createdAt: '2026-12-02T09:00:00.000Z',
  ...over,
});

beforeEach(() => {
  for (const key of Object.keys(state)) delete state[key];
  calls.length = 0;
  refetch.mockClear();
});

describe('Runtime Health page', () => {
  it('shows the totals, the running release, the last deploy and every section', async () => {
    state.RuntimeHealthOverview = { data: { runtimeHealthOverview: overview() } };
    renderWithProviders(<RuntimeHealthPage />);
    expect(screen.getByTestId('runtime-total-errors')).toHaveTextContent('7');
    expect(screen.getByTestId('runtime-total-crashes')).toHaveTextContent('2');
    expect(screen.getByTestId('runtime-release')).toHaveTextContent('abcdef123');
    expect(screen.getByText('Running on staging')).toBeInTheDocument();
    expect(within(screen.getByTestId('runtime-last-deploy')).getByText('Rolled back')).toBeInTheDocument();
    expect(screen.getByTestId('bar')).toHaveTextContent('Errors:3,4|Crashes:1,1');
    expect(await screen.findByText('/leads')).toBeInTheDocument();
    expect(await screen.findByText('CrmLeads')).toBeInTheDocument();
    expect(await screen.findByText('7.5%')).toBeInTheDocument();
    expect(await screen.findByText('server, crm')).toBeInTheDocument();
    expect(screen.getByText('Failed')).toBeInTheDocument();
  });

  it('asks for the window picked, 24 hours by default', () => {
    state.RuntimeHealthOverview = { data: { runtimeHealthOverview: overview() } };
    renderWithProviders(<RuntimeHealthPage />);
    expect(calls.find((c) => c.name === 'RuntimeHealthOverview')?.options.variables).toEqual({ hours: 24 });
    fireEvent.click(screen.getByRole('button', { name: '7 days' }));
    expect(calls.filter((c) => c.name === 'RuntimeHealthOverview').at(-1)?.options.variables).toEqual({ hours: 168 });
  });

  it('keeps the window when the selected button is clicked again', () => {
    state.RuntimeHealthOverview = { data: { runtimeHealthOverview: overview() } };
    renderWithProviders(<RuntimeHealthPage />);
    fireEvent.click(screen.getByRole('button', { name: '24 hours' }));
    expect(calls.filter((c) => c.name === 'RuntimeHealthOverview').at(-1)?.options.variables).toEqual({ hours: 24 });
  });

  it('shows a spinner while loading with nothing yet', () => {
    state.RuntimeHealthOverview = { loading: true };
    renderWithProviders(<RuntimeHealthPage />);
    expect(screen.getByLabelText('Loading runtime health…')).toBeInTheDocument();
  });

  it('says so when the board fails to load, and retries', () => {
    state.RuntimeHealthOverview = { error: new Error('down') };
    renderWithProviders(<RuntimeHealthPage />);
    expect(screen.getByText('Runtime health could not be loaded.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(refetch).toHaveBeenCalledTimes(2);
  });

  it('shows the empty states of a quiet environment with no deploys', () => {
    state.RuntimeHealthOverview = {
      data: {
        runtimeHealthOverview: overview({ totalErrors: 0, totalCrashes: 0, trend: [], deployments: [], release: '' }),
      },
    };
    renderWithProviders(<RuntimeHealthPage />);
    expect(screen.getByTestId('runtime-release')).toHaveTextContent('Unknown');
    expect(screen.getByTestId('runtime-last-deploy')).toHaveTextContent('No deploy recorded yet.');
    expect(screen.getByText('No errors in this window.')).toBeInTheDocument();
  });

  it('reads deploys without a smoke verdict or run link, an unknown status, and daily buckets', async () => {
    const base = overview().deployments[0];
    state.RuntimeHealthOverview = {
      data: {
        runtimeHealthOverview: overview({
          trend: [{ bucket: '2026-11-30', errors: 2, crashes: 0 }],
          deployments: [
            { ...base, id: 'a', status: 'HEALTHY', smokePassed: true, release: 'aaaaaaaaa111', runUrl: null },
            { ...base, id: 'b', status: 'MYSTERY', smokePassed: null, release: 'bbbbbbbbb222', services: ['tech'] },
          ],
        }),
      },
    };
    renderWithProviders(<RuntimeHealthPage />);
    expect(within(screen.getByTestId('runtime-last-deploy')).getByText('Healthy')).toBeInTheDocument();
    expect(await screen.findByText('Passed')).toBeInTheDocument();
    expect(screen.getByText('Not run')).toBeInTheDocument();
    expect(screen.getByText('MYSTERY')).toBeInTheDocument();
    // No run link: the release is plain text; with one it is a link to the run.
    expect(screen.getByText('aaaaaaaaa').closest('a')).toBeNull();
    expect(screen.getByText('bbbbbbbbb').closest('a')).toHaveAttribute('href', base.runUrl);
    expect(screen.getByTestId('bar')).toHaveTextContent('Errors:2');
  });

  it('searches every table by what its rows are about', async () => {
    state.RuntimeHealthOverview = { data: { runtimeHealthOverview: overview() } };
    renderWithProviders(<RuntimeHealthPage />);
    await screen.findByText('/leads');
    const [apps, routes, api, deploys] = screen.getAllByTestId('table-toolbar-search');
    // A term that matches a row keeps it; one that matches nothing empties the table.
    fireEvent.change(routes, { target: { value: 'undefined' } });
    fireEvent.change(apps, { target: { value: 'zzz-no-app' } });
    fireEvent.change(api, { target: { value: 'zzz-no-op' } });
    fireEvent.change(deploys, { target: { value: 'zzz-no-deploy' } });
    expect(await screen.findByText('No app logged an error in this window.')).toBeInTheDocument();
    expect(await screen.findByText('No API operation failed in this window.')).toBeInTheDocument();
    expect(await screen.findByText('No deploy recorded yet.')).toBeInTheDocument();
    expect(screen.getByText('/leads')).toBeInTheDocument();
  });

  it('copes with a route without a message, a deploy without a summary, and an unknown latest status', async () => {
    const base = overview().deployments[0];
    state.RuntimeHealthOverview = {
      data: {
        runtimeHealthOverview: overview({
          apps: [{ source: 'portal:crm', errors: 1, crashes: 0, warnings: 0, lastSeenAt: null, latestRelease: null }],
          failedRoutes: [{ source: 'mWeb', page: '/pods', errors: 1, lastMessage: null, lastSeenAt: null }],
          deployments: [{ ...base, status: 'MYSTERY', smokeSummary: null }],
        }),
      },
    };
    renderWithProviders(<RuntimeHealthPage />);
    expect(within(screen.getByTestId('runtime-last-deploy')).getByText('MYSTERY')).toBeInTheDocument();
    expect(await screen.findByText('/pods')).toBeInTheDocument();
    expect(screen.getByText('Failed')).not.toHaveAttribute('title', expect.stringMatching(/./));
    // Searching still works on rows missing their message or version.
    const [apps, routes] = screen.getAllByTestId('table-toolbar-search');
    fireEvent.change(routes, { target: { value: 'pods' } });
    fireEvent.change(apps, { target: { value: 'crm' } });
    expect(await screen.findByText('/pods')).toBeInTheDocument();
    // Opening the run from the release link does not also select the row.
    fireEvent.click(screen.getByText('123456789'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens the errors behind a failing page and closes again', async () => {
    state.RuntimeHealthOverview = { data: { runtimeHealthOverview: overview() } };
    state.RuntimeHealthRouteErrors = { data: { runtimeHealthRouteErrors: [sample(), sample({ id: 's2', name: null, stack: null, release: null, message: 'plain' })] } };
    renderWithProviders(<RuntimeHealthPage />);
    fireEvent.click(await screen.findByText('/leads'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Errors on /leads (portal:crm)')).toBeInTheDocument();
    expect(within(dialog).getByText('TypeError: x is undefined')).toBeInTheDocument();
    expect(within(dialog).getByText(/· version fedcba987$/)).toBeInTheDocument();
    expect(within(dialog).getByText('at Leads (leads.tsx:10)')).toBeInTheDocument();
    expect(within(dialog).getByText('plain')).toBeInTheDocument();
    expect(calls.filter((c) => c.name === 'RuntimeHealthRouteErrors').at(-1)?.options.variables).toEqual({
      source: 'portal:crm',
      page: '/leads',
      hours: 24,
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('shows the empty and failed states of the page errors dialog', async () => {
    state.RuntimeHealthOverview = { data: { runtimeHealthOverview: overview() } };
    state.RuntimeHealthRouteErrors = { data: { runtimeHealthRouteErrors: [] } };
    const view = renderWithProviders(<RuntimeHealthPage />);
    fireEvent.click(await screen.findByText('/leads'));
    expect(await screen.findByText('No errors left for this page in this window.')).toBeInTheDocument();
    view.unmount();

    state.RuntimeHealthRouteErrors = { error: new Error('nope') };
    renderWithProviders(<RuntimeHealthPage />);
    fireEvent.click(await screen.findByText('/leads'));
    expect(await screen.findByText('The errors for this page could not be loaded.')).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('shows a loading spinner inside the dialog', async () => {
    state.RuntimeHealthOverview = { data: { runtimeHealthOverview: overview() } };
    state.RuntimeHealthRouteErrors = { loading: true };
    renderWithProviders(<RuntimeHealthPage />);
    fireEvent.click(await screen.findByText('/leads'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText('Loading runtime health…')).toBeInTheDocument();
  });
});

describe('Runtime Health helpers', () => {
  it('maps deploy statuses to copy and colour, and an unknown one to itself', () => {
    expect(deploymentStatusMeta('HEALTHY')).toEqual({ key: 'tech.runtimeHealth.statusHealthy', color: 'success' });
    expect(deploymentStatusMeta('STARTED').color).toBe('info');
    expect(deploymentStatusMeta('WEIRD')).toEqual({ key: null, color: 'default' });
  });

  it('shortens a sha and formats a rate', () => {
    expect(shortSha('abcdef1234567890')).toBe('abcdef123');
    expect(shortSha(null)).toBe('');
    expect(percent(0.075)).toBe('7.5%');
    expect(percent(0)).toBe('0.0%');
  });
});
