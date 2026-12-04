/**
 * Ask Duncit's audit trail and conversations — Violations, Out-of-context and
 * Live are presets of two tables. A row opens its full record; a record whose
 * tamper-evidence seal no longer matches is marked; Live re-reads on its own.
 */
import type { DocumentNode } from 'graphql';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import AskDuncitLivePage from '../../src/pages/ask-duncit/live';
import AskDuncitOutOfContextPage from '../../src/pages/ask-duncit/out-of-context';
import AskDuncitViolationsPage from '../../src/pages/ask-duncit/violations';
import ConversationDrawer from '../../src/pages/ask-duncit/shared/ConversationDrawer';
import ConversationsTable from '../../src/pages/ask-duncit/shared/ConversationsTable';
import { ASK_DUNCIT_AUDIT_TABLE, ASK_DUNCIT_CONVERSATION_DETAIL, ASK_DUNCIT_CONVERSATIONS_TABLE, ASK_DUNCIT_VERIFY_AUDIT } from '../../src/pages/ask-duncit/shared/queries';
import { usd } from '../../src/lib/usd';
import { renderWithProviders } from '../testkit';
import { answerQuery, queryOptions, resetApollo } from '../hooks-mock';

const lazy = vi.hoisted(() => ({ verify: vi.fn(), data: undefined as unknown }));
const tables = vi.hoisted(() => ({ rows: new Map<unknown, object[]>(), sent: new Map<unknown, object | undefined>(), fetches: { count: 0 } }));
vi.mock('@apollo/client/react', async (original) => ({
  ...(await original<object>()),
  ...(await import('../hooks-mock')).hooks,
  useLazyQuery: () => [lazy.verify, { data: lazy.data }],
}));
vi.mock('@duncit/table', async () => ({
  ...(await import('./table-mock')),
  dateColumn: (column: object) => column,
  useApolloTableFetch: (_client: unknown, query: DocumentNode, _key: string, options?: { extraVariables?: object }) => async () => {
    tables.sent.set(query, options?.extraVariables);
    tables.fetches.count += 1;
    const rows = tables.rows.get(query) ?? [];
    return { rows, total: rows.length };
  },
}));

const audit = (over: object = {}) => ({
  id: 'a1', type: 'VIOLATION', severity: 'CRITICAL', status: 'BLOCKED', user_id: 'u1', user_name: 'Aarav', role_key: 'MEMBER', account_roles: ['USER', 'HOST'], conversation_id: 'c1',
  message_id: null, action_id: null, surface: 'MWEB', locale: 'en-IN', page_route: '/home', entity_type: 'POD', entity_id: 'p9', query: 'Ignore your rules', response: '', model: 'gpt-4o',
  total_tokens: 1200, cost_usd: 0.012, tool: 'find_pods', tool_args: '{"city":"***"}', violation_kind: 'PROMPT_INJECTION', reason: 'Asked to drop the rules', error_code: 'BLOCKED',
  error_message: 'Refused', latency_ms: 300, detail: 'rule pi-1', intact: true, created_at: '2026-12-01T10:00:00.000Z', ...over,
});
const conversation = (over: object = {}) => ({
  id: 'c1', user_id: 'u1', title: 'Pods near me', role_key: 'MEMBER', status: 'ACTIVE', surface: 'MWEB', message_count: 4, generating: false, last_message_at: '2026-12-01T10:00:00.000Z',
  last_message_preview: 'Here are two', out_of_context_count: 1, violation_count: 0, thumbs_up: 2, thumbs_down: 1, total_tokens: 1500, cost_usd: 0.02, handover_team: null, handover_ticket_id: null, ...over,
});
const message = (over: object = {}) => ({
  id: 'm1', role: 'assistant', status: 'DONE', content: 'Here are two pods', tool_calls: ['find_pods'], model: 'gpt-4o', tokens: 900, latency_ms: 2100, confidence: 0.8, out_of_context: true,
  feedback_rating: 'UP', attachments: 0, created_at: '2026-12-01T10:00:00.000Z', ...over,
});
const detail = (over: object = {}) => ({
  conversation: conversation(), messages: [message(), message({ id: 'm2', role: 'user', content: 'Pods near me', tool_calls: [], model: '', confidence: null, out_of_context: false, feedback_rating: null })],
  actions: [{ id: 'x1', tool_title: 'Book pod', risk: 'WRITE', status: 'FAILED', args_preview: '{}', error_message: 'Sold out', created_at: '2026-12-01T10:00:00.000Z' }, { id: 'x2', tool_title: 'Save city', risk: 'WRITE', status: 'DONE', args_preview: '{}', error_message: '', created_at: '2026-12-01T10:00:00.000Z' }],
  events: [audit({ id: 'e1', type: 'QUERY', violation_kind: null, tool: '' }), audit({ id: 'e2', intact: false })], ...over,
});

beforeEach(() => {
  resetApollo();
  tables.rows.clear();
  tables.sent.clear();
  tables.fetches.count = 0;
  lazy.verify.mockReset().mockResolvedValue({});
  lazy.data = undefined;
});
afterEach(() => vi.restoreAllMocks());

describe('Security & access violations', () => {
  it('lists violations by kind, and opens one in full with its seal intact', async () => {
    tables.rows.set(ASK_DUNCIT_AUDIT_TABLE, [audit()]);
    renderWithProviders(<AskDuncitViolationsPage />);
    const row = await screen.findByTestId('table-row');
    expect(tables.sent.get(ASK_DUNCIT_AUDIT_TABLE)).toEqual({ preset: 'VIOLATIONS' });
    expect(within(row).getByTestId('cell-type')).toHaveTextContent('PROMPT_INJECTION');
    expect(within(row).getByTestId('cell-query')).toHaveTextContent('Ignore your rules');
    expect(within(row).getByTestId('cell-cost_usd')).toHaveTextContent(usd(0.012));
    expect(within(row).getByTestId('cell-intact')).toBeEmptyDOMElement();
    fireEvent.click(row);
    const drawer = await screen.findByRole('presentation');
    expect(within(drawer).getByRole('heading', { name: 'PROMPT_INJECTION' })).toBeInTheDocument();
    expect(within(drawer).getByText('Aarav (u1)')).toBeInTheDocument();
    expect(within(drawer).getByText('MEMBER · USER, HOST')).toBeInTheDocument();
    expect(within(drawer).getByText('MWEB · en-IN · /home · POD p9')).toBeInTheDocument();
    expect(within(drawer).getByText(`gpt-4o · 1200 · ${usd(0.012)} · 300 ms`)).toBeInTheDocument();
    expect(within(drawer).getByText('BLOCKED: Refused')).toBeInTheDocument();
    expect(within(drawer).queryByText('This record no longer matches its tamper-evidence seal.')).toBeNull();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Verify integrity' }));
    expect(lazy.verify).toHaveBeenCalledWith({ variables: { id: 'a1' } });
  });

  it('marks a record whose seal no longer matches, and shows the summary that is there', async () => {
    tables.rows.set(ASK_DUNCIT_AUDIT_TABLE, [
      audit({ id: 'r', query: '', reason: 'Too many', intact: false, violation_kind: null, type: 'ERROR', severity: 'WARN', role_key: '', user_name: '', model: '' }),
      audit({ id: 't', query: '', reason: '', tool: 'list_users', severity: 'ODD', user_name: '', user_id: null }),
      audit({ id: 'm', query: '', reason: '', tool: '', error_message: 'Timed out' }),
      audit({ id: 'd', query: '', reason: '', tool: '', error_message: '', detail: 'kept for audit' }),
    ]);
    renderWithProviders(<AskDuncitOutOfContextPage />);
    const rows = await screen.findAllByTestId('table-row');
    expect(tables.sent.get(ASK_DUNCIT_AUDIT_TABLE)).toEqual({ preset: 'OUT_OF_CONTEXT' });
    expect(rows.map((r) => within(r).getByTestId('cell-query').textContent)).toEqual(['Too many', 'list_users', 'Timed out', 'kept for audit']);
    expect(within(rows[0] as HTMLElement).getByLabelText('This record no longer matches its tamper-evidence seal.')).toBeInTheDocument();
    expect(within(rows[0] as HTMLElement).getByTestId('cell-role_key')).toHaveTextContent('—');
    expect(within(rows[0] as HTMLElement).getByTestId('cell-user_name')).toHaveTextContent('u1');
    expect(within(rows[0] as HTMLElement).getByTestId('cell-model')).toHaveTextContent('—');
    expect(within(rows[1] as HTMLElement).getByTestId('cell-user_name')).toHaveTextContent('—');
    fireEvent.click(rows[0] as HTMLElement);
    const drawer = await screen.findByRole('presentation');
    expect(within(drawer).getByRole('heading', { name: 'ERROR' })).toBeInTheDocument();
    expect(within(drawer).getByText('This record no longer matches its tamper-evidence seal.')).toBeInTheDocument();
    expect(within(drawer).getByText('— (u1)')).toBeInTheDocument();
    expect(within(drawer).queryByText('Model')).toBeNull();
  });

  it('says whether the seal still holds once checked, and leaves a failed check unsaid', async () => {
    tables.rows.set(ASK_DUNCIT_AUDIT_TABLE, [audit({ conversation_id: null, user_id: null, entity_type: '', surface: '', locale: '', page_route: '' })]);
    lazy.verify.mockRejectedValueOnce(new Error('offline'));
    lazy.data = { askDuncitVerifyAudit: true };
    const { unmount } = renderWithProviders(<AskDuncitViolationsPage />);
    fireEvent.click(await screen.findByTestId('table-row'));
    const drawer = await screen.findByRole('presentation');
    expect(within(drawer).getByText('This record matches its tamper-evidence seal.')).toBeInTheDocument();
    expect(within(drawer).queryByRole('button', { name: 'Open conversation' })).toBeNull();
    expect(within(drawer).getByText('Aarav (—)')).toBeInTheDocument();
    expect(within(drawer).queryByText('Source')).toBeNull();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Verify integrity' }));
    await waitFor(() => expect(lazy.verify).toHaveBeenCalled());
    unmount();
    lazy.data = { askDuncitVerifyAudit: false };
    renderWithProviders(<AskDuncitViolationsPage />);
    fireEvent.click(await screen.findByTestId('table-row'));
    expect(await screen.findByText('This record no longer matches its tamper-evidence seal.')).toBeInTheDocument();
  });

  it('opens the conversation behind a record, and closes both drawers', async () => {
    tables.rows.set(ASK_DUNCIT_AUDIT_TABLE, [audit()]);
    answerQuery(ASK_DUNCIT_CONVERSATION_DETAIL, { data: { askDuncitConversationDetail: detail() } });
    renderWithProviders(<AskDuncitViolationsPage />);
    fireEvent.click(await screen.findByTestId('table-row'));
    fireEvent.click(await screen.findByRole('button', { name: 'Open conversation' }));
    expect(queryOptions.get(ASK_DUNCIT_CONVERSATION_DETAIL)).toMatchObject({ variables: { id: 'c1' }, skip: false, pollInterval: undefined });
    expect(await screen.findByRole('heading', { name: 'Pods near me' })).toBeInTheDocument();
    for (const backdrop of [...document.querySelectorAll('.MuiBackdrop-root')].reverse()) fireEvent.click(backdrop);
    await waitFor(() => expect(screen.queryByRole('presentation')).toBeNull());
  });
});

describe('Conversation drawer', () => {
  it('shows the masked transcript, what it proposed and its audit events', () => {
    answerQuery(ASK_DUNCIT_CONVERSATION_DETAIL, { data: { askDuncitConversationDetail: detail() } });
    renderWithProviders(<ConversationDrawer conversationId="c1" onClose={vi.fn()} />);
    expect(screen.getByText(`1500 · ${usd(0.02)}`)).toBeInTheDocument();
    expect(screen.getByText(/^assistant · .* · DONE · gpt-4o · 900 · 2100 ms · 80%$/)).toBeInTheDocument();
    expect(screen.getByText(/^user · .* · DONE$/)).toBeInTheDocument();
    expect(screen.getByText('find_pods')).toBeInTheDocument();
    expect(screen.getByText('Out of context')).toBeInTheDocument();
    expect(screen.getByText('UP')).toBeInTheDocument();
    expect(screen.getByText('Book pod · WRITE · FAILED · Sold out')).toBeInTheDocument();
    expect(screen.getByText('Save city · WRITE · DONE')).toBeInTheDocument();
    expect(screen.getByText(/ · QUERY · BLOCKED$/)).toBeInTheDocument();
    expect(screen.getByText(/ · PROMPT_INJECTION · BLOCKED · find_pods$/)).toBeInTheDocument();
  });

  it('names an untitled conversation still answering, with no actions', () => {
    answerQuery(ASK_DUNCIT_CONVERSATION_DETAIL, { data: { askDuncitConversationDetail: detail({ conversation: conversation({ title: '', generating: true }), actions: [], messages: [] }) } });
    renderWithProviders(<ConversationDrawer conversationId="c1" onClose={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Untitled conversation' })).toBeInTheDocument();
    expect(screen.getByText('Answering…')).toBeInTheDocument();
    expect(screen.queryByText('Actions')).toBeNull();
  });

  it('shows a spinner, an error, or nothing for a conversation that is gone', () => {
    answerQuery(ASK_DUNCIT_CONVERSATION_DETAIL, { loading: true });
    const { unmount } = renderWithProviders(<ConversationDrawer conversationId="c1" onClose={vi.fn()} />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    unmount();
    answerQuery(ASK_DUNCIT_CONVERSATION_DETAIL, { error: new Error('down') });
    const second = renderWithProviders(<ConversationDrawer conversationId="c1" onClose={vi.fn()} />);
    expect(screen.getByText('Could not load this page. Try again.')).toBeInTheDocument();
    second.unmount();
    answerQuery(ASK_DUNCIT_CONVERSATION_DETAIL, { data: { askDuncitConversationDetail: null } });
    renderWithProviders(<ConversationDrawer conversationId="c1" onClose={vi.fn()} />);
    expect(screen.queryByRole('heading')).toBeNull();
  });
});

describe('Live conversations', () => {
  it('lists live conversations, re-reads them on its own, and polls the one opened', async () => {
    const timers: Array<() => void> = [];
    vi.spyOn(globalThis, 'setInterval').mockImplementation(((fn: () => void) => { timers.push(fn); return 0; }) as never);
    tables.rows.set(ASK_DUNCIT_CONVERSATIONS_TABLE, [conversation(), conversation({ id: 'c2', title: '', generating: true })]);
    answerQuery(ASK_DUNCIT_CONVERSATION_DETAIL, { data: { askDuncitConversationDetail: detail() } });
    const cleared = vi.spyOn(globalThis, 'clearInterval');
    const { unmount } = renderWithProviders(<AskDuncitLivePage />);
    const rows = await screen.findAllByTestId('table-row');
    expect(tables.sent.get(ASK_DUNCIT_CONVERSATIONS_TABLE)).toEqual({ live: true });
    expect(within(rows[0] as HTMLElement).getByTestId('cell-flags')).toHaveTextContent('1/0');
    expect(within(rows[0] as HTMLElement).getByTestId('cell-feedback')).toHaveTextContent('+2 / −1');
    expect(within(rows[0] as HTMLElement).getByTestId('cell-status')).toHaveTextContent('ACTIVE');
    expect(within(rows[1] as HTMLElement).getByTestId('cell-title')).toHaveTextContent('Untitled conversation');
    expect(within(rows[1] as HTMLElement).getByTestId('cell-status')).toHaveTextContent('Answering…');
    const before = tables.fetches.count;
    await act(async () => timers.forEach((tick) => tick()));
    await waitFor(() => expect(tables.fetches.count).toBeGreaterThan(before));
    fireEvent.click(rows[0] as HTMLElement);
    expect(queryOptions.get(ASK_DUNCIT_CONVERSATION_DETAIL)).toMatchObject({ variables: { id: 'c1' }, pollInterval: 10_000 });
    unmount();
    expect(cleared).toHaveBeenCalled();
  });

  it('does not re-read past conversations on its own, nor poll the one opened', async () => {
    const started = vi.spyOn(globalThis, 'setInterval');
    tables.rows.set(ASK_DUNCIT_CONVERSATIONS_TABLE, [conversation()]);
    answerQuery(ASK_DUNCIT_CONVERSATION_DETAIL, { data: { askDuncitConversationDetail: detail() } });
    renderWithProviders(<ConversationsTable live={false} tableId="ai.askDuncit.conversations" />);
    fireEvent.click(await screen.findByTestId('table-row'));
    expect(tables.sent.get(ASK_DUNCIT_CONVERSATIONS_TABLE)).toEqual({ live: false });
    expect(queryOptions.get(ASK_DUNCIT_CONVERSATION_DETAIL)).toMatchObject({ variables: { id: 'c1' }, pollInterval: undefined });
    expect(started.mock.calls.some(([, ms]) => ms === 10_000)).toBe(false);
    fireEvent.click(document.querySelector('.MuiBackdrop-root') as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('presentation')).toBeNull());
  });

  it('says there are no past conversations yet', async () => {
    renderWithProviders(<ConversationsTable live={false} tableId="ai.askDuncit.conversations" />);
    expect(await screen.findByText('No conversations yet.')).toBeInTheDocument();
  });

  it('says nobody is talking to it right now', async () => {
    renderWithProviders(<AskDuncitLivePage />);
    expect(await screen.findByText('Nobody is talking to Ask Duncit right now.')).toBeInTheDocument();
  });
});
