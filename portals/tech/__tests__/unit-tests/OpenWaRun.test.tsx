/**
 * Tech › OpenWA › Run a capability. What has to hold: only a runnable capability is offered, its
 * arguments are prefilled from its input shape, a read is answered with its evidence, and a change asks
 * first, needs a reason and reaches the server only after a yes.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { capability, coverage, evidence } from '../mocks/openwa.mock';

const h = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('@apollo/client/react', async (io) => {
  const made = await (await import('../mocks/ops')).apolloOpsFactory(io as never);
  return { ...made, useApolloClient: () => ({ query: h.query }) };
});
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io as never));

import RunPage from '../../src/pages/openwa/run';

const answer = evidence({ data_json: '{"chats":2}' });
const args = () => screen.getByRole('textbox', { name: /^Arguments \(JSON\)/ });
const reason = () => screen.getByRole('textbox', { name: /^Reason/ });
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Run' }));
const open = (path = '/openwa/run') => renderWithProviders(<RunPage />, { initialEntries: [path] });

async function choose(option: string) {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: /^Capability/ }));
  fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: option }));
}

beforeEach(() => {
  resetOps();
  vi.clearAllMocks();
  ops.q.OpenWaCoverage = { data: { openwaCoverage: coverage() } };
});

describe('what can be run', () => {
  it('waits, then says why the capabilities could not load', () => {
    ops.q.OpenWaCoverage = { loading: true };
    const { unmount } = open();
    expect(screen.getByRole('status')).toBeInTheDocument();
    unmount();
    ops.q.OpenWaCoverage = { error: new Error('Only Tech can manage the WhatsApp gateway.') };
    open();
    expect(screen.getByText(/Only Tech can manage the WhatsApp gateway/)).toBeInTheDocument();
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
  });

  it('offers only implemented, switched-on capabilities with an input shape, named by tool or operation', async () => {
    ops.q.OpenWaCoverage = { data: { openwaCoverage: coverage({ rows: [...coverage().rows, capability({ op: 'LabelController_list', tool: null })] }) } };
    open();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /^Capability/ }));
    const names = within(await screen.findByRole('listbox')).getAllByRole('option').map((option) => option.textContent);
    expect(names).toEqual(['openwa_chats_list · Read', 'openwa_send_text · Write', 'openwa_group_leave · Destructive', 'LabelController_list · Read']);
  });

  it('opens on the capability named in the address, with its arguments filled in', () => {
    open('/openwa/run?op=MessageController_sendText');
    expect(screen.getByRole('combobox', { name: /^Capability/ })).toHaveTextContent('openwa_send_text · Write');
    expect(JSON.parse((args() as HTMLTextAreaElement).value)).toEqual({ chatId: '919811111111', text: '' });
    expect(screen.getByText('POST /sessions/{id}/messages/text')).toBeInTheDocument();
    expect(screen.getByText('This capability changes something on WhatsApp and can reach real people.')).toBeInTheDocument();
    expect(screen.getByLabelText('Input schema')).toHaveTextContent('"chatId"');
  });

  it('ignores an address naming a capability it cannot run, and asks for one', async () => {
    open('/openwa/run?op=SessionController_forceKill');
    expect(args()).toHaveValue('{}');
    expect(screen.queryByLabelText('Input schema')).not.toBeInTheDocument();
    submit();
    expect(await screen.findByText('Pick a capability')).toBeInTheDocument();
    expect(h.query).not.toHaveBeenCalled();
  });

  it('fills the arguments in again when another capability is picked, and shows its note', async () => {
    open();
    await choose('openwa_chats_list · Read');
    await waitFor(() => expect(JSON.parse((args() as HTMLTextAreaElement).value)).toEqual({ account_id: '', limit: 20 }));
    expect(screen.getByText('Lists chats.')).toBeInTheDocument();
    expect(screen.queryByText(/can reach real people/)).not.toBeInTheDocument();
    await choose('openwa_group_leave · Destructive');
    await waitFor(() => expect(JSON.parse((args() as HTMLTextAreaElement).value)).toEqual({ groupId: '' }));
    expect(screen.queryByText('Lists chats.')).not.toBeInTheDocument();
  });
});

describe('a read', () => {
  it('runs without asking, leaves an empty box and reason out, and shows the answer with its evidence', async () => {
    h.query.mockResolvedValue({ data: { openwaRead: answer } });
    open('/openwa/run?op=ChatController_getChats');
    fireEvent.change(args(), { target: { value: '   ' } });
    submit();
    await waitFor(() => expect(h.query).toHaveBeenCalledWith(expect.objectContaining({ variables: { capability: 'ChatController_getChats', input_json: undefined, reason: undefined }, fetchPolicy: 'network-only' })));
    expect(ops.confirm).not.toHaveBeenCalled();
    expect(await screen.findByRole('heading', { name: 'Answer' })).toBeInTheDocument();
    expect(within(screen.getByTestId('openwa-evidence')).getByText('Verified')).toBeInTheDocument();
    expect(screen.getByLabelText('Answer data')).toHaveTextContent('"chats": 2');
  });

  it('sends the arguments and reason as typed', async () => {
    h.query.mockResolvedValue({ data: { openwaRead: answer } });
    open('/openwa/run?op=ChatController_getChats');
    fireEvent.change(reason(), { target: { value: ' audit check ' } });
    submit();
    await waitFor(() => expect(h.query).toHaveBeenCalled());
    expect(h.query.mock.calls[0][0].variables).toEqual({ capability: 'ChatController_getChats', input_json: '{\n  "account_id": "",\n  "limit": 20\n}', reason: 'audit check' });
  });

  it('shows the server’s refusal, and nothing when it answered nothing', async () => {
    h.query.mockRejectedValueOnce(new Error('Your role may not read from the WhatsApp gateway.'));
    open('/openwa/run?op=ChatController_getChats');
    submit();
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Your role may not read from the WhatsApp gateway.'));
    h.query.mockResolvedValueOnce({ data: undefined });
    submit();
    await waitFor(() => expect(h.query).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('heading', { name: 'Answer' })).not.toBeInTheDocument();
  });

  it('refuses arguments that are not a JSON object', async () => {
    open('/openwa/run?op=ChatController_getChats');
    for (const bad of ['[1]', 'null', '"text"', '{oops']) {
      fireEvent.change(args(), { target: { value: bad } });
      submit();
      expect(await screen.findByText('Enter a JSON object of the capability’s arguments')).toBeInTheDocument();
    }
    expect(h.query).not.toHaveBeenCalled();
  });
});

describe('a change', () => {
  it('needs a reason before it asks', async () => {
    open('/openwa/run?op=MessageController_sendText');
    submit();
    expect(await screen.findByText('Say why: a change is kept in the audit log')).toBeInTheDocument();
    expect(ops.confirm).not.toHaveBeenCalled();
  });

  it('does nothing unless the person says yes', async () => {
    ops.confirm.mockResolvedValue(false);
    open('/openwa/run?op=MessageController_sendText');
    fireEvent.change(reason(), { target: { value: 'Welcome note' } });
    submit();
    await waitFor(() =>
      expect(ops.confirm).toHaveBeenCalledWith({
        title: 'Run MessageController_sendText?',
        message: 'This runs on the live WhatsApp account and can reach real people. It cannot be taken back.',
        confirmLabel: 'Run it',
        destructive: false,
      })
    );
    expect(mutation('OpenWaWrite')).not.toHaveBeenCalled();
  });

  it('writes after a yes, with its reason, and shows the answer', async () => {
    ops.confirm.mockResolvedValue(true);
    mutation('OpenWaWrite').mockResolvedValue({ data: { openwaWrite: evidence({ data_json: '{"sent":true}' }) } });
    open('/openwa/run?op=MessageController_sendText');
    fireEvent.change(reason(), { target: { value: 'Welcome note' } });
    submit();
    await waitFor(() => expect(mutation('OpenWaWrite')).toHaveBeenCalledWith({ variables: { capability: 'MessageController_sendText', input_json: '{\n  "chatId": "919811111111",\n  "text": ""\n}', reason: 'Welcome note' } }));
    expect(await screen.findByLabelText('Answer data')).toHaveTextContent('"sent": true');
  });

  it('marks a destructive capability as such, and shows nothing when the write answered nothing', async () => {
    ops.confirm.mockResolvedValue(true);
    mutation('OpenWaWrite').mockResolvedValue({ data: undefined });
    open('/openwa/run?op=GroupController_leave');
    fireEvent.change(reason(), { target: { value: 'Old group' } });
    submit();
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledWith(expect.objectContaining({ destructive: true })));
    await waitFor(() => expect(mutation('OpenWaWrite')).toHaveBeenCalled());
    expect(screen.queryByRole('heading', { name: 'Answer' })).not.toBeInTheDocument();
  });

  it('shows the server’s refusal', async () => {
    ops.confirm.mockResolvedValue(true);
    mutation('OpenWaWrite').mockRejectedValue(new Error('This capability is switched off.'));
    open('/openwa/run?op=MessageController_sendText');
    fireEvent.change(reason(), { target: { value: 'Welcome note' } });
    submit();
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('This capability is switched off.'));
  });
});
