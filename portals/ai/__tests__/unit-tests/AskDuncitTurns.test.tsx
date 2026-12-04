/**
 * Ask Duncit Logs › Questions — one row per question, filtered by outcome and
 * person through the address, and the drawer that says why an answer was
 * what it was. These are the gaps the page-level spec does not reach: rows
 * with nothing to show, a trace with nothing found, and the filters moving.
 */
import type { DocumentNode } from 'graphql';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, useLocation } from 'react-router';
import TurnDrawer from '../../src/pages/ask-duncit/logs/TurnDrawer';
import TurnTable from '../../src/pages/ask-duncit/logs/TurnTable';
import { ASK_DUNCIT_TURN, ASK_DUNCIT_TURN_TABLE } from '../../src/pages/ask-duncit/shared/accessQueries';
import { ASK_DUNCIT_CONVERSATION_DETAIL } from '../../src/pages/ask-duncit/shared/queries';
import { usd } from '../../src/lib/usd';
import { renderWithProviders } from '../testkit';
import { answerQuery, queryOptions, resetApollo } from '../hooks-mock';

const held = vi.hoisted(() => ({ rows: [] as object[], sent: [] as unknown[] }));
vi.mock('@apollo/client/react', async (original) => ({ ...(await original<object>()), ...(await import('../hooks-mock')).hooks }));
vi.mock('@duncit/table', async () => ({
  ...(await import('./table-mock')),
  dateColumn: (column: object) => column,
  useApolloTableFetch: (_client: unknown, _query: DocumentNode, _key: string, options?: { extraVariables?: object }) => async () => {
    held.sent.push(options?.extraVariables);
    return { rows: held.rows, total: held.rows.length };
  },
}));

const turn = (over: object = {}) => ({
  id: 't1', conversation_id: 'c1', user_id: 'u1', user_name: 'Aarav', role_key: 'MEMBER', surface: 'MWEB', question: 'Find pods near me', answer: 'Here are two', outcome: 'ANSWERED',
  tools: ['Find pods: OK'], confidence: 0.9, feedback_rating: 'UP', model: 'gpt-4o', tokens: 1200, cost_usd: 0.01, latency_ms: 2500, first_token_ms: 400, created_at: '2026-12-01T10:00:00.000Z', ...over,
});
const detail = (over: object = {}, turnOver: object = {}) => ({
  turn: { ...turn(turnOver), locale: '', page_route: '', error_code: '' }, answer: 'Here are two pods', eval_reason: 'Grounded', feedback_comment: '', prompt_tokens: 1000, completion_tokens: 200,
  knowledge: [], attachments: 0, tools_available: 12, rounds: 1,
  tool_calls: [{ name: 'find_pods', title: 'Find pods', risk: 'READ', status: 'RETRYING', duration_ms: 40, error_code: '' }],
  trace_context: [{ key: 'selected_city', chars: 7 }], trace_searches: [], actions: [], events: [{ id: 'e', type: 'QUERY', status: 'OK', violation_kind: null, tool: '', error_message: '', created_at: '2026-12-01T10:00:00.000Z' }],
  ...over,
});

function Address() {
  const { search } = useLocation();
  return <output data-testid="address">{search}</output>;
}
const openTable = (at = '/ask-duncit/logs') =>
  renderWithProviders(<></>, { initialEntries: [at], routes: <Route path="/ask-duncit/logs" element={<><TurnTable /><Address /></>} /> });

beforeEach(() => {
  resetApollo();
  held.rows = [];
  held.sent = [];
});

describe('Questions table', () => {
  it('fills a row that has no question, person name, role, app, tools, confidence, rating or model', async () => {
    held.rows = [turn({ question: '', user_name: '', role_key: '', surface: '', tools: [], confidence: null, feedback_rating: null, model: '' })];
    openTable();
    const row = await screen.findByTestId('table-row');
    expect(within(row).getByTestId('cell-question')).toHaveTextContent('(only an attachment)');
    expect(within(row).getByTestId('cell-user_name')).toHaveTextContent('u1');
    for (const field of ['role_key', 'surface', 'tools', 'confidence', 'feedback.rating', 'model']) expect(within(row).getByTestId(`cell-${field}`)).toHaveTextContent('—');
    expect(within(row).getByTestId('cell-outcome')).toHaveTextContent('Answered');
    expect(within(row).getByTestId('cell-cost_usd')).toHaveTextContent(usd(0.01));
  });

  it('filters by outcome through the address, and back to every outcome', async () => {
    openTable();
    await screen.findByTestId('table-empty');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Outcome' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Blocked' }));
    await waitFor(() => expect(screen.getByTestId('address')).toHaveTextContent('?outcome=BLOCKED'));
    await waitFor(() => expect(held.sent).toContainEqual({ outcome: 'BLOCKED', userId: null }));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Outcome' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Every outcome' }));
    await waitFor(() => expect(screen.getByTestId('address')).toBeEmptyDOMElement());
  });

  it('ignores an outcome it does not know, and names a person by id when the address has no name', async () => {
    openTable('/ask-duncit/logs?outcome=WHATEVER&user=u7');
    await screen.findByTestId('table-empty');
    expect(held.sent[0]).toEqual({ outcome: null, userId: 'u7' });
    expect(screen.getByText('Only u7')).toBeInTheDocument();
  });

  it('opens a question in the drawer and closes it again', async () => {
    held.rows = [turn()];
    answerQuery(ASK_DUNCIT_TURN, { data: { askDuncitTurn: detail() } });
    openTable();
    fireEvent.click(await screen.findByTestId('table-row'));
    expect(queryOptions.get(ASK_DUNCIT_TURN)).toMatchObject({ variables: { id: 't1' }, skip: false });
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(queryOptions.get(ASK_DUNCIT_TURN)).toMatchObject({ variables: { id: null }, skip: true }));
  });
});

describe('Question drawer', () => {
  it('shows an answer with no confidence, attachments or rating, and a trace with nothing found', () => {
    answerQuery(ASK_DUNCIT_TURN, {
      data: {
        askDuncitTurn: detail(
          { trace_searches: [{ query: 'pods', found: ['find_pods', 'list_pods'] }, { query: 'near me', found: [] }], actions: [{ id: 'x', tool_title: 'Book pod', risk: 'WRITE', status: 'PROPOSED', args_preview: '', error_message: '' }] },
          { confidence: null, feedback_rating: null, user_name: '', question: '' }
        ),
      },
    });
    renderWithProviders(<TurnDrawer turnId="t1" onClose={vi.fn()} />);
    expect(screen.getByText(/^u1 · /)).toBeInTheDocument();
    expect(screen.getByText('(only an attachment)')).toBeInTheDocument();
    expect(screen.getByText('Grounded')).toBeInTheDocument();
    expect(screen.queryByText('Their feedback')).toBeNull();
    expect(screen.getByText(`2.5 s in all · first words after 0.4 s · 1000 in · 200 out · ${usd(0.01)} · gpt-4o`)).toBeInTheDocument();
    expect(screen.getByText('RETRYING')).toBeInTheDocument();
    expect(screen.getByText('find_pods · READ · 40 ms')).toBeInTheDocument();
    expect(screen.getByText('“pods” → find_pods, list_pods')).toBeInTheDocument();
    expect(screen.getByText('“near me” → nothing found')).toBeInTheDocument();
    expect(screen.getByText('Book pod · WRITE · PROPOSED')).toBeInTheDocument();
    expect(screen.getByText(/ · QUERY · OK$/)).toBeInTheDocument();
  });

  it('says it searched for no tool when the trace was kept, and opens the conversation', async () => {
    answerQuery(ASK_DUNCIT_TURN, { data: { askDuncitTurn: detail() } });
    answerQuery(ASK_DUNCIT_CONVERSATION_DETAIL, { data: { askDuncitConversationDetail: null } });
    renderWithProviders(<TurnDrawer turnId="t1" onClose={vi.fn()} />);
    expect(screen.getByText('It did not search for a tool.')).toBeInTheDocument();
    expect(screen.getByText('Sources and their size in characters. 12 tools were open to this person; the answer took 1 round(s).')).toBeInTheDocument();
    expect(screen.queryByText('Changes it proposed')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open conversation' }));
    expect(queryOptions.get(ASK_DUNCIT_CONVERSATION_DETAIL)).toMatchObject({ variables: { id: 'c1' }, skip: false });
    const backdrops = document.querySelectorAll('.MuiBackdrop-root');
    fireEvent.click(backdrops[backdrops.length - 1] as HTMLElement);
    await waitFor(() => expect(queryOptions.get(ASK_DUNCIT_CONVERSATION_DETAIL)).toMatchObject({ variables: { id: null }, skip: true }));
  });

  it('shows a spinner, an error, or nothing for a question that is gone', () => {
    answerQuery(ASK_DUNCIT_TURN, { loading: true });
    const { unmount } = renderWithProviders(<TurnDrawer turnId="t1" onClose={vi.fn()} />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    unmount();
    answerQuery(ASK_DUNCIT_TURN, { error: new Error('down') });
    const second = renderWithProviders(<TurnDrawer turnId="t1" onClose={vi.fn()} />);
    expect(screen.getByText('Could not load this page. Try again.')).toBeInTheDocument();
    second.unmount();
    answerQuery(ASK_DUNCIT_TURN, { data: { askDuncitTurn: null } });
    renderWithProviders(<TurnDrawer turnId="t1" onClose={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Open conversation' })).toBeNull();
  });
});
