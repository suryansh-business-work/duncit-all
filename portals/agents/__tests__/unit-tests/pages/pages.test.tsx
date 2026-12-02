import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import AutomationDashboard from '../../../src/pages/AutomationDashboard';
import MessagesPage from '../../../src/pages/MessagesPage';
import { CLUB_WHATSAPP_OVERVIEW, type MessageRow, type OverviewRow } from '../../../src/queries';

type Column = { field: string; headerName: string; valueGetter?: (row: never) => unknown };
const seen = vi.hoisted(() => ({ tables: new Map<string, { columns: Column[]; getRowId: (row: never) => string; rows?: (search?: string) => Promise<{ rows: unknown[] }>; fetchArgs?: unknown[] }>() }));

vi.mock('@duncit/table', async (io) => ({
  ...(await io<typeof import('@duncit/table')>()),
  useApolloTableFetch: (...args: unknown[]) => {
    seen.tables.set('fetch', { columns: [], getRowId: () => '', fetchArgs: args });
    return vi.fn();
  },
  DuncitTable: (props: { tableId: string; ariaLabel: string; emptyText: string; columns: Column[]; getRowId: (row: never) => string; fetchRows: (q: object) => Promise<{ rows: unknown[] }> }) => {
    seen.tables.set(props.tableId, { columns: props.columns, getRowId: props.getRowId, rows: (search = '') => props.fetchRows({ search, page: 1, pageSize: 25, sortBy: null, sortDir: 'asc', filters: [] }) });
    return <div data-testid={`table-${props.tableId}`}>{`${props.ariaLabel}|${props.emptyText}`}</div>;
  },
}));

const renderWith = (ui: ReactElement, mocks: MockedResponse[] = []) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      {ui}
    </MockedProvider>,
  );

const row = (over: Partial<OverviewRow> = {}): OverviewRow => ({
  __typename: 'ClubWhatsappOverviewRow',
  club_id: 'c1',
  club_slug: 'lucknow-sketchers',
  club_name: 'Lucknow Sketchers',
  enabled: true,
  paused: false,
  groups: 2,
  pending: 3,
  failed: 1,
  suppressed: 4,
  sent_24h: 12,
  failed_24h: 1,
  last_sent_at: '2026-12-02T10:00:00.000Z',
  ...over,
});

const overview = (over: Record<string, unknown> = {}) => ({
  request: { query: CLUB_WHATSAPP_OVERVIEW },
  result: {
    data: {
      clubWhatsappOverview: { __typename: 'ClubWhatsappOverview', global_paused: false, global_reason: '', clubs_enabled: 2, clubs_paused: 1, groups: 3, pending: 3, failed: 1, suppressed: 4, sent_24h: 12, failed_24h: 1, rows: [row(), row({ club_id: 'c2', club_name: '', paused: true }), row({ club_id: 'c3', enabled: false, last_sent_at: null })], ...over },
    },
  },
  maxUsageCount: 5,
});

const value = (table: string, field: string, data: unknown) => seen.tables.get(table)?.columns.find((c) => c.field === field)?.valueGetter?.(data as never);

describe('AutomationDashboard', () => {
  it('shows that it runs, every total and one row per club', async () => {
    renderWith(<AutomationDashboard />, [overview()]);
    expect(await screen.findByText('The automation is running.')).toBeInTheDocument();
    expect(screen.getByText('Clubs running').nextSibling).toHaveTextContent('2');
    expect(screen.getByText('Held back as repeats').nextSibling).toHaveTextContent('4');
    expect(screen.getByText('Sent in 24 hours').nextSibling).toHaveTextContent('12');
    expect(screen.getByTestId('table-agents-club-whatsapp')).toHaveTextContent('Clubs|No club runs WhatsApp automation yet.');
    const [on, paused, off] = (await seen.tables.get('agents-club-whatsapp')!.rows!()).rows as OverviewRow[];
    expect(value('agents-club-whatsapp', 'enabled', on)).toBe('On');
    expect(value('agents-club-whatsapp', 'enabled', paused)).toBe('Paused');
    expect(value('agents-club-whatsapp', 'enabled', off)).toBe('Off');
    expect(value('agents-club-whatsapp', 'club_name', paused)).toBe('c2');
    expect(value('agents-club-whatsapp', 'club_name', on)).toBe('Lucknow Sketchers');
    expect(String(value('agents-club-whatsapp', 'last_sent_at', on))).toMatch(/2026/);
    expect(value('agents-club-whatsapp', 'last_sent_at', off)).toBe('');
    expect(seen.tables.get('agents-club-whatsapp')!.getRowId(on as never)).toBe('c1');
    // The search reads the club name and its slug.
    expect((await seen.tables.get('agents-club-whatsapp')!.rows!('lucknow-sketchers')).rows).toHaveLength(3);
    expect((await seen.tables.get('agents-club-whatsapp')!.rows!('nobody')).rows).toHaveLength(0);
  });

  it('says when an administrator stopped every club, with the reason when there is one', async () => {
    const { unmount } = renderWith(<AutomationDashboard />, [overview({ global_paused: true, global_reason: 'Meta review' })]);
    expect(await screen.findByTestId('agents-stopped')).toHaveTextContent('Reason: Meta review');
    unmount();
    renderWith(<AutomationDashboard />, [overview({ global_paused: true, global_reason: '' })]);
    expect(await screen.findByTestId('agents-stopped')).not.toHaveTextContent('Reason');
  });

  it('reads it again on Refresh', async () => {
    const answer = vi.fn(() => overview().result);
    renderWith(<AutomationDashboard />, [{ ...overview(), result: answer }]);
    await screen.findByText('The automation is running.');
    const refresh = screen.getByRole('button', { name: 'Refresh' });
    await waitFor(() => expect(refresh).toBeEnabled());
    fireEvent.click(refresh);
    await waitFor(() => expect(answer).toHaveBeenCalledTimes(2));
  });

  it('says why the overview cannot be read', async () => {
    renderWith(<AutomationDashboard />, [{ request: { query: CLUB_WHATSAPP_OVERVIEW }, result: { errors: [new GraphQLError('Not allowed')] } }]);
    expect(await screen.findByText('Not allowed')).toBeInTheDocument();
    expect(screen.queryByTestId('table-agents-club-whatsapp')).not.toBeInTheDocument();
  });
});

describe('MessagesPage', () => {
  const message = (over: Partial<MessageRow> = {}): MessageRow => ({ id: 'm1', provider: 'OPENWA', destination_name: 'Sketchers', destination: '1203@g.us', text: '\nSunday walk\nmore', trigger: 'POD_ANNOUNCEMENT', initiated_by_name: 'Club automation', status: 'SENT', error: '', created_at: '2026-12-02T10:00:00.000Z', ...over });

  it('pages the communication log from the server, newest first', () => {
    renderWith(<MessagesPage />);
    expect(screen.getByTestId('table-agents-messages')).toHaveTextContent('Messages|No message yet.');
    expect(seen.tables.get('fetch')!.fetchArgs!.slice(2)).toEqual(['whatsappCommunicationsTable']);
    expect(value('agents-messages', 'text', message())).toBe('Sunday walk');
    expect(value('agents-messages', 'text', message({ text: '' }))).toBe('');
    expect(value('agents-messages', 'destination_name', message())).toBe('Sketchers');
    expect(value('agents-messages', 'destination_name', message({ destination_name: '' }))).toBe('1203@g.us');
    expect(String(value('agents-messages', 'created_at', message()))).toMatch(/2026/);
    expect(seen.tables.get('agents-messages')!.getRowId(message() as never)).toBe('m1');
  });
});
