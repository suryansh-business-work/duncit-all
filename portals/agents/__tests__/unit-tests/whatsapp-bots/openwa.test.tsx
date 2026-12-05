import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { AUTOMATION_FLOWS } from '@duncit/automation-builder';
import OpenwaNumbersTab from '../../../src/pages/whatsapp-bots/numbers/openwa/OpenwaNumbersTab';
import {
  AGENTS_BOT_NUMBERS,
  AGENTS_WA_ACCOUNTS,
  AGENTS_WA_ADD_ACCOUNT,
  AGENTS_WA_CANCEL_LINKING,
  AGENTS_WA_CONNECT,
  AGENTS_WA_DISCONNECT,
  AGENTS_WA_ENGINES,
  AGENTS_WA_STATUS,
} from '../../../src/pages/whatsapp-bots/queries';
import { flowRow, numberRow, overview, renderWith, valueOf } from './harness';

const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock('@duncit/table', async (io) => ({ ...(await io<typeof import('@duncit/table')>()), DuncitTable: (await import('./harness')).TableStandIn }));
vi.mock('@duncit/dialogs', async (io) => ({ ...(await io<typeof import('@duncit/dialogs')>()), notifySuccess: notify.success, notifyError: notify.error }));

const ROWS = [
  numberRow({ key: 'a1', label: 'Sales', status: 'CONNECTED' }),
  numberRow({ key: 'a2', label: 'Support', status: 'DISCONNECTED', engine: '', bots: [] }),
  numberRow({ key: 'a3', label: 'Events', status: 'ERROR', bots: [] }),
  numberRow({ key: 'a4', label: 'New phone', phone: '', status: 'CONNECTING', bots: [] }),
  numberRow({ key: 'a5', label: 'Waking', status: 'CONNECTING', bots: [] }),
];
const conn = (id: string, status: string) => ({ __typename: 'WaConnection', id, status, phone: null, name: null, is_linked: false, engine: 'baileys', last_error: null });

const numbersMock = (over: Record<string, unknown> = {}): MockedResponse => ({
  request: { query: AGENTS_BOT_NUMBERS, variables: { provider: 'OPENWA' } },
  result: { data: overview('OPENWA', ROWS, over) },
  maxUsageCount: 20,
});
const enginesMock = (available: boolean): MockedResponse => ({
  request: { query: AGENTS_WA_ENGINES },
  result: { data: { waEngines: [{ __typename: 'WaEngineOption', id: 'baileys', available }] } },
});
const ok = (query: unknown, variables: Record<string, unknown>, data: Record<string, unknown>): MockedResponse => ({ request: { query: query as never, variables }, result: { data } });
const fail = (query: unknown, variables: Record<string, unknown>): MockedResponse => ({ request: { query: query as never, variables }, result: { errors: [new GraphQLError('Nope')] } });

const open = (mocks: MockedResponse[] = [], available = true) => {
  renderWith(<OpenwaNumbersTab />, [numbersMock({ events_enabled: false }), enginesMock(available), ...mocks]);
  return screen.findByTestId('row-a1');
};
const menuOf = (label: string) => {
  fireEvent.click(screen.getByRole('button', { name: `Actions for ${label}` }));
  return screen.getAllByRole('menuitem');
};
const pick = (label: string, item: string) => {
  menuOf(label);
  fireEvent.click(screen.getByRole('menuitem', { name: item }));
};

beforeEach(() => {
  notify.success.mockClear();
  notify.error.mockClear();
});

describe('OpenwaNumbersTab', () => {
  it('lists the linked accounts with their engine, and warns that gateway events are off', async () => {
    await open();
    expect(screen.getByTestId('agents-numbers-events-off')).toHaveTextContent('Incoming messages are switched off in OpenWA');
    expect(screen.queryByText(/add \?secret=/)).toBeNull();
    expect(within(screen.getByTestId('row-a1')).getByText('Connected')).toBeInTheDocument();
    expect(within(screen.getByTestId('row-a3')).getByText('Error')).toBeInTheDocument();
    expect(valueOf('agents-openwa-numbers', 'engine', ROWS[0])).toBe('baileys');
    expect(valueOf('agents-openwa-numbers', 'engine', ROWS[1])).toBe('Standard');
  });

  it('offers each number only what fits its state', async () => {
    await open();
    expect(menuOf('Sales').map((item) => item.textContent)).toEqual(['Bots on this number', 'Disconnect']);
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(menuOf('Support').map((item) => item.textContent)).toEqual(['Bots on this number', 'Reconnect']);
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(menuOf('New phone').map((item) => item.textContent)).toEqual(['Bots on this number', 'Continue linking', 'Cancel linking']);
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    menuOf('Waking');
    expect(screen.getByRole('menuitem', { name: 'Reconnect' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('reconnects a stopped number, restarting one that failed', async () => {
    await open([
      ok(AGENTS_WA_CONNECT, { account_id: 'a2', restart: false }, { waConnect: conn('a2', 'CONNECTING') }),
      ok(AGENTS_WA_CONNECT, { account_id: 'a3', restart: true }, { waConnect: conn('a3', 'CONNECTING') }),
    ]);
    pick('Support', 'Reconnect');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled());
    pick('Events', 'Reconnect');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled());
    expect(notify.error).not.toHaveBeenCalled();
  });

  it('says why a reconnect failed', async () => {
    await open([fail(AGENTS_WA_CONNECT, { account_id: 'a2', restart: false })]);
    pick('Support', 'Reconnect');
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith('Nope'));
  });

  it('disconnects a number after asking, and keeps asking when that fails', async () => {
    await open([fail(AGENTS_WA_DISCONNECT, { account_id: 'a1' }), ok(AGENTS_WA_DISCONNECT, { account_id: 'a1' }, { waDisconnect: conn('a1', 'DISCONNECTED') })]);
    pick('Sales', 'Disconnect');
    const confirm = within(screen.getByRole('dialog', { name: 'Disconnect Sales?' }));
    expect(confirm.getByText(/The number stays linked to WhatsApp/)).toBeInTheDocument();
    fireEvent.click(confirm.getByRole('button', { name: 'Disconnect' }));
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith('Nope'));
    expect(screen.getByRole('dialog', { name: 'Disconnect Sales?' })).toBeInTheDocument();
    fireEvent.click(confirm.getByRole('button', { name: 'Disconnect' }));
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith('Number disconnected.'));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Disconnect Sales?' })).toBeNull());
  });

  it('lets a disconnect be called off', async () => {
    await open();
    pick('Sales', 'Disconnect');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('gives up linking a number from its row', async () => {
    await open([ok(AGENTS_WA_CANCEL_LINKING, { account_id: 'a4' }, { waCancelLinking: true })]);
    pick('New phone', 'Cancel linking');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled());
    expect(notify.error).not.toHaveBeenCalled();
  });

  it('continues linking a number and says when it is linked', async () => {
    await open([ok(AGENTS_WA_STATUS, { account_id: 'a4' }, { waStatus: { ...conn('a4', 'CONNECTED'), phone: '919800000004', is_linked: true } })]);
    pick('New phone', 'Continue linking');
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith('Number linked.'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('links a new number and opens its linking step, and closes it', async () => {
    await open([
      ok(AGENTS_WA_ADD_ACCOUNT, { engine: null }, { waAddAccount: conn('a9', 'CONNECTING') }),
      { ...ok(AGENTS_WA_STATUS, { account_id: 'a9' }, { waStatus: conn('a9', 'DISCONNECTED') }), maxUsageCount: 5 },
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Link a number' }));
    expect(await screen.findByRole('dialog', { name: 'Link a WhatsApp number' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('links a number on the groups engine when that engine runs', async () => {
    await open([ok(AGENTS_WA_ADD_ACCOUNT, { engine: 'baileys' }, { waAddAccount: conn('a9', 'CONNECTING') }), { ...ok(AGENTS_WA_STATUS, { account_id: 'a9' }, { waStatus: conn('a9', 'DISCONNECTED') }), maxUsageCount: 5 }]);
    fireEvent.click(screen.getByRole('button', { name: 'Link for groups' }));
    expect(await screen.findByRole('dialog', { name: 'Link a WhatsApp number' })).toBeInTheDocument();
  });

  it('hides the groups link while that engine is not running, and says why a link could not start', async () => {
    await open([fail(AGENTS_WA_ADD_ACCOUNT, { engine: null })], false);
    expect(screen.queryByRole('button', { name: 'Link for groups' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Link a number' }));
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith('Nope'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens no linking step when the server hands back no account', async () => {
    await open([{ request: { query: AGENTS_WA_ADD_ACCOUNT, variables: { engine: null } }, result: { data: null } }]);
    fireEvent.click(screen.getByRole('button', { name: 'Link a number' }));
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeDisabled();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(notify.error).not.toHaveBeenCalled();
  });

  it('asks the gateway about every number again, and says when it could not', async () => {
    await open([
      ok(AGENTS_WA_ACCOUNTS, { refresh: true }, { waAccounts: [conn('a1', 'CONNECTED')] }),
      fail(AGENTS_WA_ACCOUNTS, { refresh: true }),
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(screen.getByRole('button', { name: 'Link a number' })).toBeDisabled();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Link a number' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith('Nope'));
  });

  it('shows the bots of a number', async () => {
    await open([{ request: { query: AUTOMATION_FLOWS, variables: { channel: 'WHATSAPP', provider: 'OPENWA' } }, result: { data: { automationFlows: [flowRow('f1', 'Welcome bot')] } } }]);
    pick('Sales', 'Bots on this number');
    expect(await screen.findByLabelText('Welcome bot')).toBeChecked();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('says why the numbers could not be read', async () => {
    renderWith(<OpenwaNumbersTab />, [{ request: { query: AGENTS_BOT_NUMBERS, variables: { provider: 'OPENWA' } }, result: { errors: [new GraphQLError('Nope')] } }, enginesMock(true)]);
    expect(await screen.findByTestId('query-guard-error')).toHaveTextContent('Nope');
  });
});
