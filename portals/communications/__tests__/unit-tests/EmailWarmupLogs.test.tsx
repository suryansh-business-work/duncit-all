import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WarmupMessageRow } from '../../src/pages/email-warmup/queries';
import { renderWithProviders } from '../testkit';
import { columnValue } from '../mocks/table-stub';

const m = vi.hoisted(() => ({ rows: [] as unknown[], variables: [] as unknown[] }));
vi.mock('@apollo/client/react', async (io) => {
  const client = {
    query: async ({ variables }: { variables: unknown }) => {
      m.variables.push(variables);
      return { data: { emailWarmupMessagesTable: { rows: m.rows, total: m.rows.length } } };
    },
  };
  return { ...(await io<typeof import('@apollo/client/react')>()), useApolloClient: () => client };
});
vi.mock('@duncit/table', async (io) => ({
  ...(await io<typeof import('@duncit/table')>()),
  DuncitTable: (await import('../mocks/table-stub')).StubTable,
}));

import LogsTab from '../../src/pages/email-warmup/LogsTab';

const message = (over: Partial<WarmupMessageRow> = {}): WarmupMessageRow => ({
  id: 'w1',
  kind: 'SEND',
  from_email: 'asha@duncit.test',
  to_email: 'ravi@duncit.test',
  subject: 'Quick catch-up',
  status: 'SENT',
  error: '',
  placement: 'INBOX',
  rescued: false,
  replied: false,
  sent_at: '2026-12-22T05:30:00.000Z',
  ...over,
});

beforeEach(() => {
  m.variables = [];
  m.rows = [
    message({ rescued: true, replied: true, placement: 'SPAM' }),
    message({ id: 'w2', kind: 'REPLY', status: 'FAILED', error: 'Daily sending limit reached', placement: 'NOT_FOUND' }),
    message({ id: 'w3', status: 'SKIPPED', placement: 'LOST_TRACK' }),
  ];
});

describe('Warm-up logs', () => {
  it('reads the messages table from the server', async () => {
    renderWithProviders(<LogsTab />);
    await screen.findByTestId('row-w1');
    expect(m.variables[0]).toMatchObject({ query: expect.objectContaining({ page: 1 }) });
  });

  it('shows where each mail landed and what happened after', async () => {
    renderWithProviders(<LogsTab />);
    const rescued = await screen.findByTestId('row-w1');
    expect(within(rescued).getByText('New')).toBeInTheDocument();
    expect(within(rescued).getByText('Sent')).toBeInTheDocument();
    expect(within(rescued).getByText('Spam')).toBeInTheDocument();
    expect(within(rescued).getByText('Moved out of Spam · Replied')).toBeInTheDocument();

    const failed = screen.getByTestId('row-w2');
    expect(within(failed).getByText('Reply')).toBeInTheDocument();
    expect(within(failed).getByText('Failed')).toBeInTheDocument();
    expect(within(failed).getByText('Not found')).toBeInTheDocument();
    expect(within(failed).getByText('Daily sending limit reached')).toBeInTheDocument();
  });

  it('shows a placement it does not know as the server sent it, and no note when there is none', async () => {
    renderWithProviders(<LogsTab />);
    const skipped = await screen.findByTestId('row-w3');
    expect(within(skipped).getByText('Skipped')).toBeInTheDocument();
    expect(within(skipped).getByText('LOST_TRACK')).toBeInTheDocument();
    expect(skipped.querySelector('[data-field="error"]')?.textContent).toBe('');
  });

  it('notes only the rescue when the mail was not answered', async () => {
    m.rows = [message({ rescued: true })];
    renderWithProviders(<LogsTab />);
    const row = await screen.findByTestId('row-w1');
    expect(within(row).getByText('Moved out of Spam')).toBeInTheDocument();
  });

  it('sorts and filters by the words the table shows', async () => {
    renderWithProviders(<LogsTab />);
    await screen.findByTestId('row-w1');
    expect(columnValue('kind', message({ kind: 'REPLY' }))).toBe('Reply');
    expect(columnValue('status', message({ status: 'FAILED' }))).toBe('Failed');
    expect(columnValue('placement', message({ placement: 'PROMOTIONS' }))).toBe('Promotions');
    expect(columnValue('error', message({ error: 'Bounced' }))).toBe('Bounced');
  });
});
