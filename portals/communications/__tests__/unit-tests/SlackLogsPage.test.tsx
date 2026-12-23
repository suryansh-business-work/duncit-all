import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SlackAlertLog } from '@duncit/slack';
import { renderWithProviders } from '../testkit';
import { columnValue, tableProbe } from '../mocks/table-stub';

const m = vi.hoisted(() => ({
  rows: [] as unknown[],
  variables: [] as Array<Record<string, unknown>>,
  summary: null as unknown,
  summaryError: undefined as Error | undefined,
}));
vi.mock('@apollo/client/react', async (io) => {
  const client = {
    query: async ({ variables }: { variables: Record<string, unknown> }) => {
      m.variables.push(variables);
      return { data: { slackAlertLogs: { rows: m.rows, total: m.rows.length, page: 1, page_size: 50 } } };
    },
  };
  return {
    ...(await io<typeof import('@apollo/client/react')>()),
    useApolloClient: () => client,
    useQuery: () => ({ data: m.summary ? { slackAlertLogSummary: m.summary } : undefined, error: m.summaryError }),
  };
});
vi.mock('@duncit/table', async (io) => {
  const { StubTable } = await import('../mocks/table-stub');
  return { ...(await io<typeof import('@duncit/table')>()), DuncitTable: StubTable };
});

import SlackLogsPage from '../../src/pages/slack-logs';

const log = (over: Partial<SlackAlertLog> = {}): SlackAlertLog => ({
  id: 'log-1',
  event: 'SUPPORT_SOS',
  portal: 'SUPPORT',
  status: 'SENT',
  channel_name: 'sos-desk',
  permalink: 'https://duncit.slack.com/archives/C0SOS/p1710000000000100',
  error: '',
  reference: 'SOS-4F2A19',
  title: 'SOS alert',
  summary: 'Riya raised an SOS at Brew Lab',
  link_url: 'https://support.duncit.com/sos/665f',
  created_at: '2026-12-07T08:00:00.000Z',
  ...over,
});

const refused = () =>
  log({
    id: 'log-2',
    event: 'FINANCE_REFUND_REFUSED',
    portal: 'FINANCE',
    status: 'FAILED',
    channel_name: '',
    permalink: '',
    error: 'not_in_channel',
    reference: 'pay_123',
    title: 'Refund refused',
    summary: '',
    link_url: 'https://finance.duncit.com/payment-logs/665e',
  });

beforeEach(() => {
  m.rows = [log(), refused()];
  m.variables = [];
  m.summary = { __typename: 'SlackAlertLogSummary', total: 3, sent: 2, failed: 1, support: 1, finance: 1, onboarding: 1, venues: 2 };
  m.summaryError = undefined;
});

describe('Communications › Slack logs', () => {
  it('shows the counts above the table', async () => {
    renderWithProviders(<SlackLogsPage />);
    expect(screen.getByRole('heading', { name: 'Slack logs' })).toBeInTheDocument();
    for (const label of ['Total: 3', 'Sent: 2', 'Failed: 1', 'Support: 1', 'Finance: 1', 'Onboarding: 1', 'Venues: 2']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    await screen.findByTestId('row-log-1');
  });

  it('links each sent alert to its record and to the Slack post, each in a new tab', async () => {
    renderWithProviders(<SlackLogsPage />);
    const sent = await screen.findByTestId('row-log-1');

    const record = within(sent).getByRole('link', { name: 'Open record' });
    expect(record).toHaveAttribute('href', 'https://support.duncit.com/sos/665f');
    expect(record).toHaveAttribute('target', '_blank');
    expect(record).toHaveAttribute('rel', 'noopener noreferrer');
    expect(within(sent).getByRole('link', { name: 'Open in Slack' })).toHaveAttribute(
      'href',
      'https://duncit.slack.com/archives/C0SOS/p1710000000000100'
    );
    expect(within(sent).getByText('Sent')).toBeInTheDocument();
    expect(within(sent).getByText('Riya raised an SOS at Brew Lab')).toBeInTheDocument();
  });

  it('keeps a failed alert with its reason and record link, and no Slack link it never got', async () => {
    renderWithProviders(<SlackLogsPage />);
    const failed = await screen.findByTestId('row-log-2');

    expect(within(failed).getByText('Failed')).toBeInTheDocument();
    expect(within(failed).getByRole('link', { name: 'Open record' })).toHaveAttribute(
      'href',
      'https://finance.duncit.com/payment-logs/665e'
    );
    expect(within(failed).queryByRole('link', { name: 'Open in Slack' })).not.toBeInTheDocument();
    expect(columnValue('error', refused())).toBe('not_in_channel');
    expect(columnValue('channel_name', refused())).toBe('—');
    expect(columnValue('error', log())).toBe('—');
  });

  it('filters by portal, event and status with readable names, on the fields the server allows', async () => {
    renderWithProviders(<SlackLogsPage />);
    await screen.findByTestId('row-log-1');

    expect(columnValue('portal', refused())).toBe('Finance');
    expect(columnValue('event', log())).toBe('SOS Alerts');
    expect(columnValue('channel_name', log())).toBe('#sos-desk');
    const options = (field: string) =>
      (tableProbe.columns.find((c) => c.field === field) as unknown as { options: Array<{ value: string; label: string }> }).options;
    expect(options('status')).toEqual([
      { value: 'SENT', label: 'Sent' },
      { value: 'FAILED', label: 'Failed' },
    ]);
    expect(options('portal').map((o) => o.value)).toEqual(['SUPPORT', 'FINANCE', 'ONBOARDING', 'VENUES']);
    // All six Support, thirteen Finance, two Onboarding and one Venues event can be picked.
    expect(options('event')).toHaveLength(22);
    expect(options('event').map((o) => o.value)).toContain('ONBOARDING_EXTERNAL_SURVEY_RESPONSE');
    expect(options('event')).toContainEqual({ value: 'VENUES_PLAN_REQUEST', label: 'Plan purchase request' });
    expect(options('event')).toContainEqual({ value: 'FINANCE_EXPENSE_CLAIM', label: 'Expense claim' });
  });

  it('reads an older server without an Onboarding or Venues count as zero', async () => {
    m.summary = { __typename: 'SlackAlertLogSummary', total: 2, sent: 1, failed: 1, support: 1, finance: 1 };
    renderWithProviders(<SlackLogsPage />);
    expect(screen.getByText('Onboarding: 0')).toBeInTheDocument();
    expect(screen.getByText('Venues: 0')).toBeInTheDocument();
    await screen.findByTestId('row-log-1');
  });

  it('says why the counts are missing instead of showing none', async () => {
    m.summary = null;
    m.summaryError = new Error('Not allowed');
    renderWithProviders(<SlackLogsPage />);

    expect(screen.getByText('Not allowed')).toBeInTheDocument();
    expect(screen.queryByText(/Total:/)).not.toBeInTheDocument();
    await screen.findByTestId('row-log-1');
  });
});
