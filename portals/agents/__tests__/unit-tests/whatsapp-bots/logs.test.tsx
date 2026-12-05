import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import LogsTab from '../../../src/pages/whatsapp-bots/logs/LogsTab';
import McpLogsTab from '../../../src/pages/whatsapp-bots/mcp/McpLogsTab';
import { labelOf, optionsOf, wordsOf } from '../../../src/pages/whatsapp-bots/codeWords';
import { AGENTS_BOT_EVENTS, AGENTS_BOT_MCP_CALLS, AGENTS_BOT_NUMBERS, type EventRow, type McpCallRow } from '../../../src/pages/whatsapp-bots/queries';
import { columnOf, fetchCalls, numberRow, overview, renderWith, clearServerRows, setServerRows, tables, valueOf, type Typed } from './harness';

vi.mock('@duncit/table', async (io) => {
  const harness = await import('./harness');
  return { ...(await io<typeof import('@duncit/table')>()), DuncitTable: harness.TableStandIn, useApolloTableFetch: harness.apolloTableFetchStandIn };
});

const event = (over: Partial<EventRow> = {}): Typed<EventRow> => ({
  __typename: 'WhatsappBotEvent',
  id: 'e1',
  account_key: 'a1',
  contact_key: '919811112222',
  type: 'IGNORED',
  reason: 'OPT_OUT_KEYWORD',
  flow_name: 'Welcome bot',
  text: 'STOP',
  detail: '',
  created_at: '2026-12-04T09:30:00.000Z',
  ...over,
});
const call = (over: Partial<McpCallRow> = {}): Typed<McpCallRow> => ({
  __typename: 'WhatsappBotMcpCall',
  id: 'm1',
  tool: 'whatsapp_bot_pause_chat',
  status: 'DENIED',
  risk: 'WRITE',
  client_name: 'ChatGPT',
  user_email: 'ops@duncit.com',
  reason: 'The member asked for a person',
  args_preview: '{"contact":"91981•••"}',
  error_message: 'FORBIDDEN',
  duration_ms: 1250,
  created_at: '2026-12-04T09:30:00.000Z',
  ...over,
});

const NUMBERS: MockedResponse = { request: { query: AGENTS_BOT_NUMBERS, variables: { provider: 'OPENWA' } }, result: { data: overview('OPENWA', [numberRow({ key: 'a1', label: 'Sales' })]) } };

beforeEach(clearServerRows);

describe('codeWords', () => {
  const t = (key: string) => `words:${key}`;

  it('turns every code into a filter option with its words', () => {
    expect(optionsOf({ A: 'k.a', B: 'k.b' }, t as never)).toEqual([
      { value: 'A', label: 'words:k.a' },
      { value: 'B', label: 'words:k.b' },
    ]);
  });

  it('shows a code the server adds later as itself', () => {
    expect(wordsOf({ A: 'k.a' }, 'A', t as never)).toBe('words:k.a');
    expect(wordsOf({ A: 'k.a' }, 'Z', t as never)).toBe('Z');
    expect(labelOf([{ value: 'a1', label: 'Sales' }], 'a1')).toBe('Sales');
    expect(labelOf([{ value: 'a1', label: 'Sales' }], 'a2')).toBe('a2');
  });
});

describe('LogsTab', () => {
  it('reads the provider’s bot log from the server and says what happened and why', async () => {
    const known = event();
    const later = event({ id: 'e2', account_key: 'gone', type: 'MIGRATED', reason: 'Free text from the gateway', detail: 'HTTP 500' });
    setServerRows('whatsappBotEventsTable', [known, later]);
    renderWith(<LogsTab provider="OPENWA" />, [NUMBERS]);
    const row = await screen.findByTestId('row-e1');
    const [, query, , options, deps] = fetchCalls.get('whatsappBotEventsTable') as unknown[];
    expect(query).toBe(AGENTS_BOT_EVENTS);
    expect(options).toEqual({ extraVariables: { provider: 'OPENWA' } });
    expect(deps).toEqual(['OPENWA']);
    expect(tables.get('agents-openwa-bot-logs')?.props.defaultSort).toEqual({ field: 'created_at', dir: 'desc' });
    expect(within(row).getByText('Ignored')).toBeInTheDocument();
    expect(within(row).getByText('Asked to stop')).toBeInTheDocument();
    expect(within(row).getByText('STOP')).toBeInTheDocument();
    expect(valueOf('agents-openwa-bot-logs', 'type', later)).toBe('MIGRATED');
    expect(valueOf('agents-openwa-bot-logs', 'reason', later)).toBe('Free text from the gateway');
    expect(valueOf('agents-openwa-bot-logs', 'account_key', later)).toBe('gone');
    expect(String(valueOf('agents-openwa-bot-logs', 'created_at', known))).toMatch(/2026/);
    await waitFor(() => expect(valueOf('agents-openwa-bot-logs', 'account_key', known)).toBe('Sales'));
    expect(columnOf('agents-openwa-bot-logs', 'type')?.options).toHaveLength(6);
    expect(columnOf('agents-openwa-bot-logs', 'reason')?.options).toHaveLength(12);
  });

  it('says when nothing is logged yet', async () => {
    renderWith(<LogsTab provider="AISENSY" />, [{ ...NUMBERS, request: { query: AGENTS_BOT_NUMBERS, variables: { provider: 'AISENSY' } } }]);
    expect(await screen.findByText('Nothing logged yet.')).toBeInTheDocument();
    expect(screen.getByTestId('table-agents-aisensy-bot-logs')).toHaveAccessibleName('Logs');
  });
});

describe('McpLogsTab', () => {
  it('lists every MCP call to the bot tools with how it ended, its risk and how long it took', async () => {
    const denied = call();
    const later = call({ id: 'm2', status: 'TIMEOUT', risk: 'ADMIN', duration_ms: 0 });
    setServerRows('whatsappBotMcpCallsTable', [denied, later]);
    renderWith(<McpLogsTab />);
    const row = await screen.findByTestId('row-m1');
    const [, query, key] = fetchCalls.get('whatsappBotMcpCallsTable') as unknown[];
    expect(query).toBe(AGENTS_BOT_MCP_CALLS);
    expect(key).toBe('whatsappBotMcpCallsTable');
    expect(screen.getByText(/Arguments are shown with private values hidden/)).toBeInTheDocument();
    expect(within(row).getByText('Denied')).toBeInTheDocument();
    expect(within(row).getByText('Changes')).toBeInTheDocument();
    expect(within(row).getByText('1250 ms')).toBeInTheDocument();
    expect(within(row).getByText('FORBIDDEN')).toBeInTheDocument();
    expect(valueOf('agents-whatsapp-bot-mcp', 'status', later)).toBe('TIMEOUT');
    expect(valueOf('agents-whatsapp-bot-mcp', 'risk', later)).toBe('ADMIN');
    expect(valueOf('agents-whatsapp-bot-mcp', 'duration_ms', later)).toBe('0 ms');
    expect(columnOf('agents-whatsapp-bot-mcp', 'status')?.options?.map((option) => option.label)).toEqual(['Done', 'Error', 'Denied', 'Blocked', 'Invalid']);
  });

  it('says when no call was made yet', async () => {
    renderWith(<McpLogsTab />);
    expect(await screen.findByText('No MCP call yet.')).toBeInTheDocument();
  });
});
