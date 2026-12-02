import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../testkit';
import { searchRows } from '../mocks/table-stub';
import WaActivity from '../../src/pages/whatsapp-page/wa-hub/activity';
import { WHATSAPP_ACTIVITY } from '../../src/pages/whatsapp-page/wa-hub/queries';
import { labelOf, CHANNEL_LABEL } from '../../src/pages/whatsapp-page/wa-hub/labels';

const logs = vi.hoisted(() => ({
  messages: [
    { id: 'm1', provider: 'OPENWA', recipient_kind: 'GROUP', destination_name: 'Sketchers', destination: 'g1@g.us', text: '\n🎨 Lucknow Sketchers', source: 'AUTOMATION', trigger: 'POD_ANNOUNCEMENT', initiated_by_name: 'Club automation', status: 'FAILED', error: 'OpenWA POST failed (500)', created_at: '2026-12-01T06:00:00.000Z' },
    { id: 'm2', provider: 'AISENSY', recipient_kind: 'INDIVIDUAL', destination_name: '', destination: '919800000002', text: '', source: 'MANUAL', trigger: 'TEST', initiated_by_name: 'Ravi', status: 'SENT', error: '', created_at: '2026-12-01T07:00:00.000Z' },
  ],
  actions: [
    { id: 'a1', action: 'CREATED', group_name: 'Sketchers', group_jid: 'g1@g.us', people_count: 3, source: 'MANUAL', initiated_by_name: 'Ravi', ok: true, error: '', created_at: '2026-12-01T06:00:00.000Z' },
    { id: 'a2', action: 'MEMBERS_REMOVED', group_name: '', group_jid: 'g2@g.us', people_count: 1, source: 'MCP', initiated_by_name: 'Ravi', ok: false, error: 'not an admin', created_at: '2026-12-01T06:30:00.000Z' },
  ],
}));

vi.mock('@duncit/table', async (io) => ({
  ...(await io<typeof import('@duncit/table')>()),
  DuncitTable: (await import('../mocks/table-stub')).StubTable,
  useApolloTableFetch: (_client: unknown, _document: unknown, root: string) => async () => {
    const rows = root === 'whatsappCommunicationsTable' ? logs.messages : logs.actions;
    return { rows, total: rows.length };
  },
}));
vi.mock('react-chartjs-2', () => ({ Bar: (props: { data: { labels: string[]; datasets: { data: number[] }[] } }) => <div data-testid="bar">{JSON.stringify(props.data.datasets.map((set) => set.data))}</div> }));
vi.mock('../../src/pages/whatsapp-page/useWaCurrency', () => ({ useWaCurrency: () => '₹' }));

const tally = (over: Record<string, number> = {}) => ({ total: 4, sent: 3, delivered: 1, read: 1, failed: 1, skipped: 0, pending: 0, ...over });
const activity = {
  __typename: 'WhatsappActivity',
  from: '2026-11-02T00:00:00.000Z',
  to: '2026-12-02T00:00:00.000Z',
  totals: { __typename: 'WhatsappTotals', ...tally({ total: 10, sent: 6 }), cost: 0.9 },
  by_provider: [
    { __typename: 'WhatsappProviderTally', provider: 'OPENWA', ...tally(), cost: 0 },
    { __typename: 'WhatsappProviderTally', provider: 'AISENSY', ...tally({ sent: 2 }), cost: 0.9 },
  ],
  by_channel: [{ __typename: 'WhatsappChannelTally', provider: 'AISENSY', channel: 'AISENSY_CAMPAIGN', ...tally(), cost: 0.78 }],
  by_recipient: [{ __typename: 'WhatsappRecipientTally', recipient_kind: 'GROUP', ...tally() }],
  daily: [{ __typename: 'WhatsappDay', day: '2026-12-01', openwa: 3, aisensy: 2 }],
  top_failures: [{ __typename: 'WhatsappFailureReason', reason: 'NOT_ON_WHATSAPP', provider: 'AISENSY', count: 1 }],
  group_actions: [
    { __typename: 'WhatsappGroupActionCount', action: 'CREATED', count: 2, failed: 0, people: 5 },
    { __typename: 'WhatsappGroupActionCount', action: 'RENAMED', count: 0, failed: 0, people: 0 },
  ],
  top_groups: [{ __typename: 'WhatsappTopGroup', group_jid: 'g1@g.us', group_name: '', messages: 3, failed: 1 }],
  top_senders: [{ __typename: 'WhatsappTopSender', name: 'Ravi', messages: 2 }],
};

// Apollo 4 matches variables by a function on the request; it ignores a mock's variableMatcher.
const ok: MockedResponse = { request: { query: WHATSAPP_ACTIVITY, variables: () => true }, result: { data: { whatsappActivity: activity } }, maxUsageCount: 5 };

describe('WhatsApp activity', () => {
  it('shows the totals, each provider, the days and every summary', async () => {
    renderWithProviders(<WaActivity />, { mocks: [ok] });
    expect(await screen.findByText('Groups created')).toBeInTheDocument();
    expect(screen.getAllByText('OpenWA (linked number)').length).toBeGreaterThan(0);
    expect(screen.getByText('3 / 4')).toBeInTheDocument();
    expect(screen.getByTestId('bar')).toHaveTextContent('[[3],[2]]');
    for (const id of ['wa-hub-by-channel', 'wa-hub-by-recipient', 'wa-hub-group-actions', 'wa-hub-top-groups', 'wa-hub-failures']) expect(screen.getByTestId(id)).toBeInTheDocument();
    expect(within(screen.getByTestId('wa-hub-top-groups')).getByText('g1@g.us')).toBeInTheDocument();
  });

  it('names each code in words, or shows a new one as it is', () => {
    const t = (key: string) => `T:${key}`;
    expect(labelOf(CHANNEL_LABEL, 'CRM_CHAT', t)).toBe('T:marketing.waHub.channel.CRM_CHAT');
    expect(labelOf(CHANNEL_LABEL, 'SOMETHING_NEW', t)).toBe('SOMETHING_NEW');
  });

  it('reads another period when one is picked, and says what went wrong', async () => {
    const week = (vars: Record<string, unknown> | undefined) => typeof vars?.from === 'string' && Date.parse(String(vars.to)) - Date.parse(String(vars.from)) < 8 * 86_400_000;
    const failing: MockedResponse = { request: { query: WHATSAPP_ACTIVITY, variables: week }, result: { errors: [new GraphQLError('Access Denied')] } };
    renderWithProviders(<WaActivity />, { mocks: [failing, ok] });
    await screen.findByText('Groups created');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Period' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Last 7 days' }));
    expect(await screen.findByText('Access Denied')).toBeInTheDocument();
  });

  it('lists every message and every group change in words, with the reason for each failure', async () => {
    renderWithProviders(<WaActivity />, { mocks: [ok] });
    await screen.findByText('Groups created');
    expect(await screen.findByText('FAILED · OpenWA POST failed (500)')).toBeInTheDocument();
    expect(screen.getByText('Groups · Sketchers')).toBeInTheDocument();
    expect(screen.getByText('People · 919800000002')).toBeInTheDocument();
    expect(screen.getByText('🎨 Lucknow Sketchers')).toBeInTheDocument();
    expect(screen.getAllByText('TEST').length).toBeGreaterThan(0);
    expect(screen.getByText('Refused: not an admin')).toBeInTheDocument();
    expect(screen.getByText('Worked')).toBeInTheDocument();
    expect(screen.getByText('g2@g.us')).toBeInTheDocument();
    expect(screen.getByText('People removed')).toBeInTheDocument();
    // Every summary searches the same way: any value of the row.
    await expect(searchRows('zzz')).resolves.toMatchObject({ total: 0 });
  });
});
