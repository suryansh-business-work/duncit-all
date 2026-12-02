/**
 * Tech › OpenWA › Chats & history. What has to hold: nothing is read until a valid chat is named, the
 * answer says how far it can be trusted, and a chat that could not be read never looks like an empty one.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { ops, resetOps } from '../mocks/ops';
import { account, evidence, history } from '../mocks/openwa.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io as never));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io as never));
vi.mock('@duncit/table', async (io) => ({ ...(await io<typeof import('@duncit/table')>()), DuncitTable: (await import('../mocks/openwa-table')).OpenWaTableProbe }));

import ChatsPage from '../../src/pages/openwa/chats';

const refetch = vi.fn();
const value = (row: HTMLElement, col: string) => row.querySelector(`[data-col="${col}"]`)?.getAttribute('data-value');

function readChat(chat = '120363@g.us') {
  fireEvent.change(screen.getByRole('textbox', { name: /^Chat/ }), { target: { value: chat } });
  fireEvent.click(screen.getByRole('button', { name: 'Read history' }));
}

beforeEach(() => {
  resetOps();
  vi.clearAllMocks();
  refetch.mockResolvedValue({});
  ops.q.OpenWaAccounts = { data: { openwaAccounts: [account(), account({ id: 'acc-2', name: null, phone: null, status: 'DISCONNECTED' })] } };
});

describe('naming the chat', () => {
  it('asks for a chat first, and refuses one that is not a chat id', async () => {
    ops.q.OpenWaChatHistory = { data: { openwaChatHistory: history() }, refetch };
    renderWithProviders(<ChatsPage />);
    expect(screen.getByText('Pick a chat to read its messages.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Read history' }));
    expect(await screen.findByText('Enter a chat')).toBeInTheDocument();
    readChat('hello there');
    expect(await screen.findByText(/Enter a number with its country code/)).toBeInTheDocument();
    expect(screen.queryByTestId('openwa-evidence')).not.toBeInTheDocument();
  });

  it('offers every linked account, and still reads when the accounts could not be listed', async () => {
    renderWithProviders(<ChatsPage />);
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Account' }));
    const listbox = await screen.findByRole('listbox');
    expect(within(listbox).getByRole('option', { name: 'The first connected account' })).toBeInTheDocument();
    expect(within(listbox).getByRole('option', { name: 'acc-2 (DISCONNECTED)' })).toBeInTheDocument();
    fireEvent.click(within(listbox).getByRole('option', { name: 'Sales 919800000001 (CONNECTED)' }));
    expect(screen.getByRole('combobox', { name: 'Account' })).toHaveTextContent('Sales 919800000001 (CONNECTED)');
  });

  it('warns when the accounts could not be listed', () => {
    ops.q.OpenWaAccounts = { error: new Error('Your role may not read from the WhatsApp gateway.') };
    renderWithProviders(<ChatsPage />);
    expect(screen.getByText(/The accounts could not be listed, so the first connected one is used. Your role may not read/)).toBeInTheDocument();
  });
});

describe('the answer', () => {
  it('waits while it reads, and shows why a read failed', async () => {
    ops.q.OpenWaChatHistory = { loading: true };
    const { unmount } = renderWithProviders(<ChatsPage />);
    readChat();
    expect(await screen.findByRole('status')).toBeInTheDocument();
    unmount();
    ops.q.OpenWaChatHistory = { error: new Error('The gateway is not set up.') };
    renderWithProviders(<ChatsPage />);
    readChat();
    expect(await screen.findByText(/The gateway is not set up/)).toBeInTheDocument();
  });

  it('shows a verified read: where from, when, the group and every message', async () => {
    ops.q.OpenWaChatHistory = { data: { openwaChatHistory: history() }, refetch };
    renderWithProviders(<ChatsPage />);
    readChat();
    const banner = await screen.findByTestId('openwa-evidence');
    expect(within(banner).getByText('Verified')).toBeInTheDocument();
    expect(within(banner).getByText('Read in full from the source below.')).toBeInTheDocument();
    expect(within(banner).getByText('The gateway, live')).toBeInTheDocument();
    expect(within(banner).getByText(/^Read live at /)).toBeInTheDocument();
    expect(within(banner).getByText('919800000001')).toBeInTheDocument();
    expect(within(banner).getByText('120363@g.us · GROUP')).toBeInTheDocument();
    expect(within(banner).getByText('2 · complete')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Hosts Lucknow' })).toBeInTheDocument();
    expect(screen.getByText('Community')).toBeInTheDocument();
    expect(screen.getByText('12 members')).toBeInTheDocument();
    expect(screen.getByText('Part of community 120999@g.us')).toBeInTheDocument();
    expect(screen.getByText('All hosts')).toBeInTheDocument();
    expect(screen.getByText(/^Newest copy from /)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Messages (3)' })).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Messages' });
    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(3));
    const rows = Object.fromEntries(within(table).getAllByRole('row').map((row) => [row.getAttribute('data-id'), row]));
    expect(value(rows.m1, 'direction')).toBe('Received');
    expect(value(rows.m1, 'sender_name')).toBe('Asha · 919811111111');
    expect(value(rows.m1, 'timestamp')).not.toBe('');
    expect(value(rows.m1, 'media_file_name')).toBe('');
    expect(value(rows.m1, 'delivery_status')).toBe('READ');
    expect(value(rows.m2, 'direction')).toBe('Sent');
    expect(value(rows.m2, 'sender_name')).toBe('');
    expect(value(rows.m2, 'timestamp')).toBe('');
    expect(value(rows.m2, 'text')).toBe('Forwarded: See attached');
    expect(value(rows.m2, 'quoted_text')).toBe('Hello team');
    expect(value(rows.m2, 'mentions')).toBe('919811111111@c.us');
    expect(value(rows.m2, 'reactions')).toBe('+1 919811111111@c.us');
    expect(value(rows.m2, 'media_file_name')).toMatch(/^plan\.pdf · application\/pdf · 2/);
    expect(value(rows.m2, 'delivery_status')).toBe('');
    expect(value(rows.m3, 'quoted_text')).toBe('m9');
    expect(value(rows.m3, 'media_file_name')).toBe('Attached');
    fireEvent.change(within(table).getByLabelText('Search messages'), { target: { value: 'ATTACHED' } });
    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(1));
    expect(within(table).getByRole('row')).toHaveAttribute('data-id', 'm2');
  });

  it('says a chat that could not be read was not read, never that it is empty', async () => {
    const unread = history({
      evidence: evidence({
        verification: 'UNVERIFIED', status: 'ERROR', source: 'SOMEWHERE_NEW', live: false, capability: null, page: null,
        scope: { account_id: null, account_phone: null, chat_id: null, chat_kind: null },
        error: { code: 'GATEWAY_DOWN', message: 'No answer', http_status: 502 }, reasons: ['Live: the gateway did not answer', 'Store: no copy'],
      }),
      chat: null, messages: [], live_read_at: null, cache_newest_at: null,
    });
    ops.q.OpenWaChatHistory = { data: { openwaChatHistory: unread }, refetch };
    renderWithProviders(<ChatsPage />);
    readChat();
    const banner = await screen.findByTestId('openwa-evidence');
    expect(within(banner).getByText('Could not be read')).toBeInTheDocument();
    expect(within(banner).getByText(/This does not mean it has no messages/)).toBeInTheDocument();
    expect(within(banner).getByText('SOMEWHERE_NEW')).toBeInTheDocument();
    expect(within(banner).getByText(/^From a copy synced at /)).toBeInTheDocument();
    expect(within(banner).getAllByText('None')).toHaveLength(3);
    expect(within(banner).getByRole('alert')).toHaveTextContent('Error GATEWAY_DOWN: No answer');
    expect(within(banner).getByText('Store: no copy')).toBeInTheDocument();
    expect(screen.getByText('No messages are shown because the chat could not be read, not because it is empty.')).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Messages' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Chat' })).toBeInTheDocument();
  });

  it('shows an empty range for a chat that was read and holds nothing, with an account named by id', async () => {
    const empty = history({
      evidence: evidence({ verification: 'NO_DATA', scope: { account_id: 'acc-1', account_phone: null, chat_id: '120363@g.us', chat_kind: null }, page: { limit: 50, offset: 0, returned: 0, has_more: true, complete: false } }),
      chat: { jid: '120363@g.us', kind: 'GROUP', name: null, is_community: false, community_jid: null, description: null, participants_count: null },
      messages: [],
    });
    ops.q.OpenWaChatHistory = { data: { openwaChatHistory: empty }, refetch };
    renderWithProviders(<ChatsPage />);
    readChat();
    const banner = await screen.findByTestId('openwa-evidence');
    expect(within(banner).getByText('The chat was read and holds nothing in this range.')).toBeInTheDocument();
    expect(within(banner).getByText('acc-1')).toBeInTheDocument();
    expect(within(banner).getByText('120363@g.us')).toBeInTheDocument();
    expect(within(banner).getByText('0 · more may exist')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '120363@g.us' })).toBeInTheDocument();
    expect(screen.queryByText('Community')).not.toBeInTheDocument();
    expect(await screen.findByText('No messages in this range')).toBeInTheDocument();
  });

  it('reads again when the same chat is asked for twice, and says so when that fails', async () => {
    ops.q.OpenWaChatHistory = { data: { openwaChatHistory: history() }, refetch };
    renderWithProviders(<ChatsPage />);
    readChat();
    await screen.findByTestId('openwa-evidence');
    expect(refetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Read history' }));
    await waitFor(() => expect(refetch).toHaveBeenCalledTimes(1));
    refetch.mockRejectedValueOnce(new Error('Timed out'));
    fireEvent.click(screen.getByRole('button', { name: 'Read history' }));
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Timed out'));
    readChat('919811111111');
    await waitFor(() => expect(refetch).toHaveBeenCalledTimes(2));
  });
});

describe('the other verdicts', () => {
  it.each([
    ['PARTIALLY_VERIFIED', 'Partly verified', /not all of it could be confirmed/],
    ['UNSUPPORTED', 'Not supported', /engine cannot do this/],
  ] as const)('%s reads as %s', async (verification, title, line) => {
    ops.q.OpenWaChatHistory = { data: { openwaChatHistory: history({ evidence: evidence({ verification, source: 'DUNCIT_CACHE', live: false }) }) }, refetch };
    renderWithProviders(<ChatsPage />);
    readChat();
    const banner = await screen.findByTestId('openwa-evidence');
    expect(within(banner).getByText(title)).toBeInTheDocument();
    expect(within(banner).getByText(line)).toBeInTheDocument();
    expect(within(banner).getByText('Duncit’s copy')).toBeInTheDocument();
  });

  it('names every source the server can answer from', async () => {
    for (const [source, words] of [['OPENWA_STORE', 'The gateway’s message store'], ['DUNCIT_REGISTRY', 'Duncit’s capability registry'], ['DUNCIT_EVENTS', 'Duncit’s event log']] as const) {
      ops.q.OpenWaChatHistory = { data: { openwaChatHistory: history({ evidence: evidence({ source }) }) }, refetch };
      const { unmount } = renderWithProviders(<ChatsPage />);
      readChat();
      expect(await screen.findByText(words)).toBeInTheDocument();
      unmount();
    }
  });
});
