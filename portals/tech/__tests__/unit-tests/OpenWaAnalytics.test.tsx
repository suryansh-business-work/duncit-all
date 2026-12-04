/**
 * Tech › OpenWA › Analytics. What has to hold: the period picked is the period asked for, the totals and
 * the daily chart say what they cover, and an empty period says so instead of drawing nothing.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { ops, resetOps } from '../mocks/ops';
import { analytics } from '../mocks/openwa.mock';

const h = vi.hoisted(() => ({ vars: vi.fn() }));
vi.mock('@apollo/client/react', async (io) => {
  const made = await (await import('../mocks/ops')).apolloOpsFactory(io as never);
  return { ...made, useQuery: (doc: never, options?: { variables?: unknown }) => (h.vars(options?.variables), made.useQuery(doc)) };
});
vi.mock('react-chartjs-2', () => ({
  Line: ({ data, ...rest }: { data: { labels: string[]; datasets: Array<{ label: string; data: number[] }> }; role: string; 'aria-label': string }) => (
    <div role={rest.role} aria-label={rest['aria-label']} data-labels={data.labels.join('|')}>
      {data.datasets.map((set) => `${set.label}:${set.data.join(',')}`).join(' / ')}
    </div>
  ),
}));

import AnalyticsPage from '../../src/pages/openwa/analytics';

const lastDays = () => h.vars.mock.calls.map(([vars]) => vars).filter((vars) => vars && 'days' in vars).at(-1)?.days;

beforeEach(() => {
  resetOps();
  vi.clearAllMocks();
});

describe('loading', () => {
  it('waits, then says why the numbers could not load', () => {
    ops.q.OpenWaAnalytics = { loading: true };
    const { unmount } = renderWithProviders(<AnalyticsPage />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    unmount();
    ops.q.OpenWaAnalytics = { error: new Error('Only Tech can manage the WhatsApp gateway.') };
    renderWithProviders(<AnalyticsPage />);
    expect(screen.getByText(/Only Tech can manage the WhatsApp gateway/)).toBeInTheDocument();
  });

  it('keeps the last period on screen while a new one loads', () => {
    ops.q.OpenWaAnalytics = Object.assign({ loading: true, error: new Error('flaky') }, { previousData: { openwaAnalytics: analytics({ calls: 7 }) } });
    renderWithProviders(<AnalyticsPage />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByText('flaky')).not.toBeInTheDocument();
    expect(screen.getByText('7')).toBeInTheDocument();
  });
});

describe('the numbers', () => {
  it('asks for the last 30 days, and shows the totals, the daily chart and every breakdown', () => {
    ops.q.OpenWaAnalytics = { data: { openwaAnalytics: analytics() } };
    renderWithProviders(<AnalyticsPage />);
    expect(lastDays()).toBe(30);
    expect(screen.getByText('25')).toBeInTheDocument();
    expect(screen.getByText(/^Since .+ \(Asia\/Kolkata\)$/)).toBeInTheDocument();
    expect(screen.getByText('80')).toBeInTheDocument();
    expect(screen.getByText('Over 30 days')).toBeInTheDocument();
    const chart = screen.getByRole('img', { name: 'Calls answered, refused and failed over 2 days' });
    expect(chart).toHaveTextContent('Answered:10,9 / Refused:2,1 / Failed:1,2');
    expect(chart.getAttribute('data-labels')?.split('|')).toHaveLength(2);
    expect(screen.getByText('MessageController_getChatHistory')).toBeInTheDocument();
    expect(screen.getByText('Portal')).toBeInTheDocument();
    expect(screen.getByText('AI client (MCP)')).toBeInTheDocument();
    expect(screen.getByText('FORBIDDEN')).toBeInTheDocument();
    expect(screen.getByText('message')).toBeInTheDocument();
    expect(screen.getAllByText('Nothing in this period')).toHaveLength(1);
  });

  it('says a period without calls has none', () => {
    ops.q.OpenWaAnalytics = { data: { openwaAnalytics: analytics({ calls: 0, calls_by_day: [], top_capabilities: [], by_via: [], refusals_by_code: [], events_by_type: [] }) } };
    renderWithProviders(<AnalyticsPage />);
    expect(screen.getByText('No call in this period')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getAllByText('Nothing in this period')).toHaveLength(5);
  });

  it('asks for the period picked', async () => {
    ops.q.OpenWaAnalytics = { data: { openwaAnalytics: analytics() } };
    renderWithProviders(<AnalyticsPage />);
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Period' }));
    const options = within(await screen.findByRole('listbox')).getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual(['Last 7 days', 'Last 30 days', 'Last 90 days']);
    fireEvent.click(options[2]);
    await waitFor(() => expect(lastDays()).toBe(90));
    expect(screen.getByRole('combobox', { name: 'Period' })).toHaveTextContent('Last 90 days');
  });
});
