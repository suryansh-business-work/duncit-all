import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { AUTOMATION_FLOWS } from '@duncit/automation-builder';
import SessionsTab from '../../../src/pages/whatsapp-bots/sessions/SessionsTab';
import { AGENTS_BOT_NUMBERS, AGENTS_BOT_SESSIONS, AGENTS_PAUSE_CHAT, AGENTS_RELEASE_CHAT, type SessionRow } from '../../../src/pages/whatsapp-bots/queries';
import { columnOf, fetchCalls, flowRow, numberRow, overview, renderWith, clearServerRows, setServerRows, tables, valueOf, type Typed } from './harness';

/** A status a later server may send that this console has no words for yet. */
const LATER_STATUS = 'ARCHIVED' as string as SessionRow['status'];

const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock('@duncit/table', async (io) => {
  const harness = await import('./harness');
  return { ...(await io<typeof import('@duncit/table')>()), DuncitTable: harness.TableStandIn, useApolloTableFetch: harness.apolloTableFetchStandIn };
});
vi.mock('@duncit/dialogs', async (io) => ({ ...(await io<typeof import('@duncit/dialogs')>()), notifySuccess: notify.success, notifyError: notify.error }));
vi.mock('@duncit/automation-builder', async (io) => ({
  ...(await io<typeof import('@duncit/automation-builder')>()),
  AutomationRunDialog: ({ runId, onClose }: { runId: string | null; onClose: () => void }) =>
    runId ? (
      <div role="dialog" aria-label="Run">
        {`run ${runId}`}
        <button type="button" onClick={onClose}>
          close run
        </button>
      </div>
    ) : null,
}));

const TABLE = 'agents-aisensy-sessions';
const session = (over: Partial<SessionRow> = {}): Typed<SessionRow> => ({
  __typename: 'WhatsappBotSession',
  id: 's1',
  flow_id: 'f1',
  flow_name: 'Welcome bot',
  account_key: 'n1',
  mode: 'LIVE',
  status: 'WAITING_REPLY',
  contact_name: 'Asha',
  contact_phone: '919811112222',
  message_count: 3,
  last_message: 'What time does it start?',
  updated_at: '2026-12-04T09:30:00.000Z',
  ...over,
});
const SESSIONS = [session(), session({ id: 's2', account_key: 'old', mode: 'TEST', status: LATER_STATUS, contact_name: '', contact_phone: '919833334444', updated_at: '' })];

const base: MockedResponse[] = [
  { request: { query: AUTOMATION_FLOWS, variables: { channel: 'WHATSAPP', provider: 'AISENSY' } }, result: { data: { automationFlows: [flowRow('f1', 'Welcome bot')] } } },
  { request: { query: AGENTS_BOT_NUMBERS, variables: { provider: 'AISENSY' } }, result: { data: overview('AISENSY', [numberRow()]) } },
];
const pauseMock = (account: string, contact: string, hours: number, reason: string | null, answer: unknown): MockedResponse => ({
  request: { query: AGENTS_PAUSE_CHAT, variables: { provider: 'AISENSY', account_key: account, contact, hours, reason } },
  result: answer instanceof GraphQLError ? { errors: [answer] } : { data: { pauseWhatsappBotChat: answer } },
});
const releaseMock = (answer: unknown): MockedResponse => ({
  request: { query: AGENTS_RELEASE_CHAT, variables: { provider: 'AISENSY', account_key: 'n1', contact: '919811112222' } },
  result: answer instanceof GraphQLError ? { errors: [answer] } : { data: { releaseWhatsappBotChat: answer } },
});

const open = (mocks: MockedResponse[] = []) => {
  setServerRows('whatsappBotSessionsTable', SESSIONS);
  renderWith(<SessionsTab provider="AISENSY" />, [...base, ...mocks]);
  return screen.findByTestId('row-s1');
};
const pick = (contact: string, item: string) => {
  fireEvent.click(screen.getByRole('button', { name: `Actions for ${contact}` }));
  fireEvent.click(screen.getByRole('menuitem', { name: item }));
};

beforeEach(() => {
  notify.success.mockClear();
  notify.error.mockClear();
  clearServerRows();
});

describe('SessionsTab', () => {
  it('reads the provider’s sessions from the server, newest first', async () => {
    await open();
    expect(screen.getByText('Every chat a bot is having or had. Open one to read it, pause the bot to answer yourself, or hand the chat back.')).toBeInTheDocument();
    const [, query, key, options, deps] = fetchCalls.get('whatsappBotSessionsTable') as unknown[];
    expect(query).toBe(AGENTS_BOT_SESSIONS);
    expect(key).toBe('whatsappBotSessionsTable');
    expect(options).toEqual({ extraVariables: { provider: 'AISENSY' } });
    expect(deps).toEqual(['AISENSY']);
    expect(tables.get(TABLE)?.props.defaultSort).toEqual({ field: 'updated_at', dir: 'desc' });
  });

  it('shows who, which bot on which number, its state and its last message', async () => {
    await open();
    const [named, unnamed] = SESSIONS;
    expect(valueOf(TABLE, 'contact_phone', named)).toBe('Asha (919811112222)');
    expect(valueOf(TABLE, 'contact_phone', unnamed)).toBe('919833334444');
    expect(valueOf(TABLE, 'flow_id', named)).toBe('Welcome bot');
    expect(valueOf(TABLE, 'account_key', named)).toBe('Support line');
    expect(valueOf(TABLE, 'account_key', unnamed)).toBe('old');
    expect(valueOf(TABLE, 'status', named)).toBe('Waiting for a reply');
    expect(valueOf(TABLE, 'status', unnamed)).toBe('ARCHIVED');
    expect(valueOf(TABLE, 'mode', named)).toBe('Live');
    expect(valueOf(TABLE, 'mode', unnamed)).toBe('Test');
    expect(String(valueOf(TABLE, 'updated_at', named))).toMatch(/2026/);
    expect(valueOf(TABLE, 'updated_at', unnamed)).toBe('');
    expect(within(screen.getByTestId('row-s1')).getByText('What time does it start?')).toBeInTheDocument();
    await waitFor(() => expect(columnOf(TABLE, 'flow_id')?.options).toEqual([{ value: 'f1', label: 'Welcome bot' }]));
    await waitFor(() => expect(columnOf(TABLE, 'account_key')?.options).toEqual([{ value: 'n1', label: 'Support line' }]));
    expect(columnOf(TABLE, 'mode')?.options?.map((option) => option.value)).toEqual(['LIVE', 'TEST']);
  });

  it('opens a session’s transcript from its row or its menu', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'open-row-s2' }));
    expect(screen.getByRole('dialog', { name: 'Run' })).toHaveTextContent('run s2');
    fireEvent.click(screen.getByRole('button', { name: 'close run' }));
    expect(screen.queryByRole('dialog', { name: 'Run' })).toBeNull();
    pick('Asha (919811112222)', 'Open chat');
    expect(screen.getByRole('dialog', { name: 'Run' })).toHaveTextContent('run s1');
  });

  it('pauses the bot in a chat until the time the server gives, and stays open when it fails', async () => {
    await open([pauseMock('n1', '919811112222', 4, null, new GraphQLError('Nope')), pauseMock('n1', '919811112222', 4, null, '2026-12-04T13:30:00.000Z')]);
    pick('Asha (919811112222)', 'Pause bot');
    const form = within(screen.getByRole('dialog', { name: 'Pause the bot for Asha' }));
    expect(form.getByLabelText(/^Hours/)).toHaveValue(4);
    expect(form.getByText('From 1 to 168 hours.')).toBeInTheDocument();
    fireEvent.click(form.getByRole('button', { name: 'Pause bot' }));
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith('Nope'));
    expect(screen.getByRole('dialog', { name: 'Pause the bot for Asha' })).toBeInTheDocument();
    fireEvent.click(form.getByRole('button', { name: 'Pause bot' }));
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith(expect.stringMatching(/^Bot paused for this chat until .*2026/)));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Pause the bot for Asha' })).toBeNull());
  });

  it('pauses a chat with no name by its number, with a reason, and checks the hours first', async () => {
    await open([pauseMock('old', '919833334444', 24, 'Calling them back', '')]);
    pick('919833334444', 'Pause bot');
    const form = within(screen.getByRole('dialog', { name: 'Pause the bot for 919833334444' }));
    fireEvent.change(form.getByLabelText(/^Hours/), { target: { value: '0' } });
    fireEvent.click(form.getByRole('button', { name: 'Pause bot' }));
    expect(await form.findByText('Enter whole hours from 1 to 168.')).toBeInTheDocument();
    fireEvent.change(form.getByLabelText(/^Hours/), { target: { value: '24' } });
    fireEvent.change(form.getByLabelText('Reason'), { target: { value: 'Calling them back' } });
    fireEvent.click(form.getByRole('button', { name: 'Pause bot' }));
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith('Bot paused for this chat.'));
  });

  it('closes the pause form on Cancel', async () => {
    await open();
    pick('Asha (919811112222)', 'Pause bot');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('hands a chat back to the bot, and says why when it cannot', async () => {
    await open([releaseMock(new GraphQLError('Nope')), releaseMock(true)]);
    pick('Asha (919811112222)', 'Hand back to bot');
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith('Nope'));
    pick('Asha (919811112222)', 'Hand back to bot');
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith('Chat handed back to the bot.'));
  });

  it('says when there is no session yet', async () => {
    renderWith(<SessionsTab provider="AISENSY" />, base);
    expect(await screen.findByText('No session yet.')).toBeInTheDocument();
  });
});
