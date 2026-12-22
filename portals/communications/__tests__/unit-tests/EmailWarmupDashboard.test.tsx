import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WarmupDashboardData, WarmupDomainHealth } from '../../src/pages/email-warmup/queries';
import { renderWithProviders } from '../testkit';

const m = vi.hoisted(() => ({
  data: undefined as unknown,
  loading: false,
  error: undefined as unknown,
  variables: undefined as unknown,
  check: vi.fn(),
  notify: vi.fn(),
}));
vi.mock('@apollo/client/react', async (io) => ({
  ...(await io<typeof import('@apollo/client/react')>()),
  useQuery: (_doc: unknown, opts: { variables: unknown }) => {
    m.variables = opts.variables;
    return { data: m.data === undefined ? undefined : { emailWarmupDashboard: m.data }, loading: m.loading, error: m.error };
  },
  useMutation: () => [m.check, { loading: false }],
}));
vi.mock('@duncit/dialogs', async (io) => ({ ...(await io<typeof import('@duncit/dialogs')>()), notify: m.notify }));
// The canvas chart cannot draw in jsdom; this stand-in prints what it was handed, including the y-axis tick text.
vi.mock('react-chartjs-2', () => ({
  Line: (p: {
    data: { datasets: Array<{ label: string; data: number[] }> };
    options: { scales: { y: { ticks: { callback: (v: number) => string } } } };
    'aria-label': string;
  }) => (
    <div role="img" aria-label={p['aria-label']}>
      <span>{p.data.datasets.map((d) => `${d.label}:${d.data.join(',')}`).join(';')}</span>
      <span data-testid="y-tick">{p.options.scales.y.ticks.callback(12000)}</span>
    </div>
  ),
}));

import DashboardTab from '../../src/pages/email-warmup/DashboardTab';
import DomainsTab from '../../src/pages/email-warmup/DomainsTab';

const domain = (over: Partial<WarmupDomainHealth> = {}): WarmupDomainHealth => ({
  domain: 'duncit.test',
  score: 85,
  spf: 'v=spf1 include:_spf.google.com ~all',
  dmarc: 'v=DMARC1; p=none',
  dkim_selectors: ['google'],
  mx: ['aspmx.l.google.com'],
  blacklisted_on: [],
  unchecked_lists: ['multi.uribl.com'],
  checked_at: '2026-12-22T05:30:00.000Z',
  ...over,
});
const week = { sent: 40, replies: 12, failed: 1, skipped: 2, inbox: 30, promotions: 4, other_tab: 0, spam: 3, not_found: 0, pending: 3 };
const dashboard = (over: Partial<WarmupDashboardData> = {}): WarmupDashboardData => ({
  max_mailboxes: 100,
  mailboxes: 4,
  warming: 3,
  ready: 1,
  needs_recovery: 0,
  paused: 0,
  errors: 0,
  average_health: 92,
  week,
  daily: [
    { date: '2026-12-21', sent: 5, inbox: 4, spam: 1, replies: 2 },
    { date: '2026-12-22', sent: 7, inbox: 7, spam: 0, replies: 1 },
  ],
  domains: [domain()],
  ...over,
});

beforeEach(() => {
  m.data = dashboard();
  m.loading = false;
  m.error = undefined;
  m.check.mockReset().mockResolvedValue({});
  m.notify.mockReset();
});

describe('Warm-up dashboard', () => {
  it('asks for 14 days and shows a spinner until the first answer', () => {
    m.data = undefined;
    m.loading = true;
    renderWithProviders(<DashboardTab />);
    expect(m.variables).toEqual({ days: 14 });
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('shows the server error when the dashboard cannot be read', () => {
    m.data = undefined;
    m.error = new Error('Dashboard unavailable');
    renderWithProviders(<DashboardTab />);
    expect(screen.getByText('Dashboard unavailable')).toBeInTheDocument();
  });

  it('shows the pool at a glance with no warnings when all is well', () => {
    renderWithProviders(<DashboardTab />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('92%')).toBeInTheDocument();
    expect(screen.getByText('4 / 100')).toBeInTheDocument();
    expect(screen.getByText('3 warming, 0 paused')).toBeInTheDocument();
    expect(screen.getByText('1 failed, 2 skipped')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Daily warm-up (last 14 days)' })).toHaveTextContent('Sent:5,7;Delivered:4,7;Spam:1,0');
    expect(screen.getByTestId('y-tick')).toHaveTextContent((12000).toLocaleString());
  });

  it('lists only the placements that happened', () => {
    renderWithProviders(<DashboardTab />);
    const card = screen.getByText('Where warm-up mail landed (7 days)').closest('.MuiCard-root') as HTMLElement;
    expect(within(card).getByText('Inbox')).toBeInTheDocument();
    expect(within(card).getByText('Checking')).toBeInTheDocument();
    expect(within(card).queryByText('Other tab')).not.toBeInTheDocument();
    expect(within(card).queryByText('Not found')).not.toBeInTheDocument();
  });

  it('warns about a lonely mailbox, lost Google access and mail landing in Spam', () => {
    m.data = dashboard({ mailboxes: 1, errors: 2, needs_recovery: 1, average_health: null });
    renderWithProviders(<DashboardTab />);
    const alerts = screen.getAllByRole('alert').map((a) => a.textContent);
    expect(alerts).toEqual([
      expect.stringContaining('at least two mailboxes'),
      '2 mailbox(es) need to be connected with Google again. See the Mailboxes tab.',
      '1 mailbox(es) are landing in Spam too often. They now send less until their health recovers.',
    ]);
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('says nothing was sent instead of drawing an empty chart, and nothing was checked yet', () => {
    const quiet = { sent: 0, replies: 0, failed: 0, skipped: 0, inbox: 0, promotions: 0, other_tab: 0, spam: 0, not_found: 0, pending: 0 };
    m.data = dashboard({ week: quiet, daily: [{ date: '2026-12-22', sent: 0, inbox: 0, spam: 0, replies: 0 }] });
    renderWithProviders(<DashboardTab />);
    expect(screen.getByTestId('warmup-chart-empty')).toHaveTextContent('Nothing sent in the last 14 days.');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText('No warm-up mail has been checked yet.')).toBeInTheDocument();
  });
});

describe('Warm-up domain health', () => {
  it('shows a spinner, then the server error', () => {
    m.data = undefined;
    m.loading = true;
    const { unmount } = renderWithProviders(<DomainsTab />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    unmount();
    m.loading = false;
    m.error = new Error('Domains unavailable');
    renderWithProviders(<DomainsTab />);
    expect(screen.getByText('Domains unavailable')).toBeInTheDocument();
  });

  it('says no domain was checked yet', () => {
    m.data = dashboard({ domains: [] });
    renderWithProviders(<DomainsTab />);
    expect(screen.getByText(/No domain has been checked yet/)).toBeInTheDocument();
  });

  it('shows each record of a healthy domain and the lists that did not answer', () => {
    renderWithProviders(<DomainsTab />);
    expect(screen.getByText('85/100')).toBeInTheDocument();
    expect(screen.getByText('v=spf1 include:_spf.google.com ~all')).toBeInTheDocument();
    expect(screen.getByText('google')).toBeInTheDocument();
    expect(screen.getByText('aspmx.l.google.com')).toBeInTheDocument();
    expect(screen.getByText('Not listed')).toBeInTheDocument();
    expect(screen.getByText('SPF').closest('.MuiChip-root')).toHaveClass('MuiChip-colorSuccess');
    expect(screen.getByText('Blocklists').closest('.MuiChip-root')).toHaveClass('MuiChip-colorSuccess');
    expect(screen.getByText(/could not be checked: multi.uribl.com/)).toBeInTheDocument();
  });

  it('marks every missing record and a listed domain in red', () => {
    m.data = dashboard({ domains: [domain({ score: 15, spf: '', dmarc: '', dkim_selectors: [], mx: [], blacklisted_on: ['dbl.spamhaus.org'], unchecked_lists: [] })] });
    renderWithProviders(<DomainsTab />);
    expect(screen.getAllByText('Not found')).toHaveLength(4);
    expect(screen.getByText('dbl.spamhaus.org')).toBeInTheDocument();
    for (const check of ['SPF', 'DKIM', 'DMARC', 'MX', 'Blocklists']) {
      expect(screen.getByText(check).closest('.MuiChip-root')).toHaveClass('MuiChip-colorError');
    }
    expect(screen.queryByText(/could not be checked/)).not.toBeInTheDocument();
  });

  it('checks a domain again on request and reports the outcome', async () => {
    m.check.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('DNS lookup timed out'));
    renderWithProviders(<DomainsTab />);
    const button = screen.getByRole('button', { name: 'Check duncit.test now' });
    fireEvent.click(button);
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('duncit.test was checked.', 'success'));
    expect(m.check).toHaveBeenCalledWith({ variables: { domain: 'duncit.test' } });
    await waitFor(() => expect(button).not.toBeDisabled());
    fireEvent.click(button);
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('DNS lookup timed out', 'error'));
  });
});
