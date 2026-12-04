/**
 * Ask Duncit › Model & LLM Settings, MCP & Tool Management, Prompt Management,
 * Cost and Dashboard — what each page sends, and what it shows when the
 * answer is missing, loading or refused.
 */
import type { ReactElement } from 'react';
import type { DocumentNode } from 'graphql';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import AskDuncitCostPage from '../../src/pages/ask-duncit/cost';
import { buildCostWidgets } from '../../src/pages/ask-duncit/cost/widgets';
import AskDuncitDashboardPage from '../../src/pages/ask-duncit/dashboard';
import AskDuncitModelsPage from '../../src/pages/ask-duncit/models';
import AskDuncitPromptsPage from '../../src/pages/ask-duncit/prompts';
import AskDuncitToolsPage from '../../src/pages/ask-duncit/tools';
import { SET_ASK_DUNCIT_TOOL_ACCESS, UPDATE_ASK_DUNCIT_MODEL_SETTINGS } from '../../src/pages/ask-duncit/shared/mutations';
import { ASK_DUNCIT_COST, ASK_DUNCIT_DASHBOARD, ASK_DUNCIT_PROMPT_KEYS, ASK_DUNCIT_SETTINGS, ASK_DUNCIT_TOOL_TABLE } from '../../src/pages/ask-duncit/shared/queries';
import { renderWithProviders } from '../testkit';
import { answerQuery, mutationOf, resetApollo } from '../hooks-mock';

const held = vi.hoisted(() => ({ roles: ['SUPER_ADMIN'] as string[], rows: new Map<unknown, object[]>(), sent: new Map<unknown, unknown>(), fetches: { count: 0 } }));
vi.mock('@apollo/client/react', async (original) => ({ ...(await original<object>()), ...(await import('../hooks-mock')).hooks }));
vi.mock('@duncit/user-context', async (original) => ({ ...(await original<object>()), useUserData: () => ({ user: { roles: held.roles } }) }));
vi.mock('@duncit/dialogs', async (original) => ({ ...(await original<object>()), notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/shell', async (original) => ({ ...(await original<object>()), RhfModelSelect: () => null }));
vi.mock('@duncit/table', async () => ({
  ...(await import('./table-mock')),
  useApolloTableFetch: (_client: unknown, query: DocumentNode, _key: string, options?: { extraVariables?: object }) => async () => {
    held.sent.set(query, options?.extraVariables);
    held.fetches.count += 1;
    const rows = held.rows.get(query) ?? [];
    return { rows, total: rows.length };
  },
}));

const wordless = { errors: [{ message: '' }] };
const models = { default_model: 'gpt-4o', evaluator_model: 'gpt-4o-mini', transcription_model: 'whisper-1', speech_model: 'tts-1', speech_voice: 'alloy', temperature: 0.3, max_output_tokens: 900, max_tool_rounds: 4, history_turns: 12, low_confidence_threshold: 0.5 };
const tool = (over: object = {}) => ({
  name: 'find_pods', title: 'Find pods', summary: 'Upcoming pods', category: 'pods', category_label: 'Pods', risk: 'WRITE', confirm: false, outward: false, allowed: true, blocked: false,
  explicitly_allowed: false, approval_required: false, built_in: true, standing: 'ALLOWED', calls: 40, failures: 2, ...over,
});

beforeEach(() => {
  resetApollo();
  vi.mocked(notifyError).mockReset();
  vi.mocked(notifySuccess).mockReset();
  held.roles = ['SUPER_ADMIN'];
  held.rows.clear();
  held.sent.clear();
  held.fetches.count = 0;
});

describe('Model & LLM settings', () => {
  it('saves the limits, reads them again and says so; says why when refused', async () => {
    const refetch = answerQuery(ASK_DUNCIT_SETTINGS, { data: { askDuncitSettings: { ...models, roles: [] } } });
    mutationOf(UPDATE_ASK_DUNCIT_MODEL_SETTINGS).mockResolvedValueOnce({}).mockRejectedValueOnce(wordless);
    renderWithProviders(<AskDuncitModelsPage />);
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Tool rounds per answer' }), { target: { value: '6' } });
    const save = screen.getByRole('button', { name: 'Save' });
    await waitFor(() => expect(save).toBeEnabled());
    fireEvent.click(save);
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Saved'));
    expect(mutationOf(UPDATE_ASK_DUNCIT_MODEL_SETTINGS)).toHaveBeenCalledWith({ variables: { input: { ...models, max_tool_rounds: 6 } } });
    expect(refetch).toHaveBeenCalled();
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Messages remembered' }), { target: { value: '10' } });
    await waitFor(() => expect(save).toBeEnabled());
    fireEvent.click(save);
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Could not save. Try again.'));
  });

  it('shows no form until the settings are there, and a spinner while they load', () => {
    answerQuery(ASK_DUNCIT_SETTINGS, { data: undefined });
    const { unmount } = renderWithProviders(<AskDuncitModelsPage />);
    expect(screen.queryByTestId('ask-duncit-models-form')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    unmount();
    answerQuery(ASK_DUNCIT_SETTINGS, { loading: true });
    renderWithProviders(<AskDuncitModelsPage />);
    expect(screen.getByRole('status')).toBeInTheDocument();
  });
});

describe('MCP & tool management', () => {
  it('lists one role’s tools and blocks, allows or makes one wait for approval', async () => {
    held.rows.set(ASK_DUNCIT_TOOL_TABLE, [tool(), tool({ name: 'cancel_pod', title: 'Cancel pod', risk: 'DESTRUCTIVE', built_in: false, standing: 'BLOCKED', allowed: false }), tool({ name: 'note', risk: 'ODD' })]);
    renderWithProviders(<AskDuncitToolsPage />);
    const [find, cancel] = await screen.findAllByTestId('table-row');
    expect(held.sent.get(ASK_DUNCIT_TOOL_TABLE)).toEqual({ role: 'MEMBER' });
    expect(within(find as HTMLElement).getByText('find_pods · Built in')).toBeInTheDocument();
    expect(within(cancel as HTMLElement).getByText('cancel_pod')).toBeInTheDocument();
    expect(within(cancel as HTMLElement).getByTestId('cell-standing')).toHaveTextContent('Blocked');
    expect(within(cancel as HTMLElement).getByRole('switch', { name: 'Needs approval' })).toBeDisabled();

    fireEvent.click(within(find as HTMLElement).getByRole('switch', { name: 'Allowed for this role' }));
    await waitFor(() => expect(mutationOf(SET_ASK_DUNCIT_TOOL_ACCESS)).toHaveBeenCalledWith({ variables: { role: 'MEMBER', tool: 'find_pods', access: 'BLOCK', forceApproval: null } }));
    fireEvent.click(within(cancel as HTMLElement).getByRole('switch', { name: 'Allowed for this role' }));
    await waitFor(() => expect(mutationOf(SET_ASK_DUNCIT_TOOL_ACCESS)).toHaveBeenLastCalledWith({ variables: { role: 'MEMBER', tool: 'cancel_pod', access: 'ALLOW', forceApproval: null } }));
    const before = held.fetches.count;
    fireEvent.click(within(find as HTMLElement).getByRole('switch', { name: 'Needs approval' }));
    await waitFor(() => expect(mutationOf(SET_ASK_DUNCIT_TOOL_ACCESS)).toHaveBeenLastCalledWith({ variables: { role: 'MEMBER', tool: 'find_pods', access: 'DEFAULT', forceApproval: true } }));
    await waitFor(() => expect(held.fetches.count).toBeGreaterThan(before));
  });

  it('never lets a look-up, a confirmed or an outward tool lose its approval', async () => {
    held.rows.set(ASK_DUNCIT_TOOL_TABLE, [tool({ name: 'a', risk: 'READ' }), tool({ name: 'b', confirm: true }), tool({ name: 'c', outward: true })]);
    renderWithProviders(<AskDuncitToolsPage />);
    const rows = await screen.findAllByTestId('table-row');
    for (const row of rows) expect(within(row).getByRole('switch', { name: 'Needs approval' })).toBeDisabled();
  });

  it('says why a change was refused, and shows the switches read-only to an AI manager', async () => {
    held.rows.set(ASK_DUNCIT_TOOL_TABLE, [tool()]);
    mutationOf(SET_ASK_DUNCIT_TOOL_ACCESS).mockRejectedValueOnce(wordless);
    const { unmount } = renderWithProviders(<AskDuncitToolsPage />);
    fireEvent.click(within(await screen.findByTestId('table-row')).getByRole('switch', { name: 'Allowed for this role' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Could not save. Try again.'));
    unmount();
    held.roles = ['AI_MANAGER'];
    renderWithProviders(<AskDuncitToolsPage />);
    expect(screen.getByText('Only a super admin can change these settings. You can view them.')).toBeInTheDocument();
    expect(within(await screen.findByTestId('table-row')).getByRole('switch', { name: 'Allowed for this role' })).toBeDisabled();
  });
});

describe('Prompt management', () => {
  it('opens each prompt Ask Duncit runs on in the AI Library', () => {
    answerQuery(ASK_DUNCIT_PROMPT_KEYS, { data: { askDuncitPromptKeys: ['ask_duncit.system'] } });
    renderWithProviders(<AskDuncitPromptsPage />);
    expect(screen.getByText('ask_duncit.system')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open in the AI Library' }).getAttribute('href')).toContain('ask_duncit.system');
    expect(screen.getByRole('link', { name: 'AI Agent Control Center' })).toHaveAttribute('href', '/ask-duncit/control-center');
  });

  it('lists nothing while the keys are missing', () => {
    answerQuery(ASK_DUNCIT_PROMPT_KEYS, { data: undefined });
    renderWithProviders(<AskDuncitPromptsPage />);
    expect(screen.queryByRole('link', { name: 'Open in the AI Library' })).toBeNull();
  });
});

describe('Cost and dashboard', () => {
  it('names spend with no feature, model or role as unknown', () => {
    const cost = {
      days: 7, total_cost_usd: 1.5, total_tokens: 9000, by_day: [{ date: '2026-12-01', calls: 3, tokens: 9000, cost: 1.5 }], unpriced_models: [],
      by_task: [{ key: null, tokens: 10, cost: 0.5 }, { key: 'chat', tokens: 10, cost: 1 }], by_model: [{ key: '', tokens: 1, cost: 0.2 }], by_role: [],
    };
    const widgets = buildCostWidgets(cost, ((key: string) => (key === 'ai.askDuncit.unknown' ? 'Unknown' : key)) as never, (day) => day);
    const labels = (id: string) => (widgets.find((w) => w.id === id)?.content as ReactElement<{ labels: string[] }>).props.labels;
    expect(labels('task')).toEqual(['chat', 'Unknown']);
    expect(labels('model')).toEqual(['Unknown']);
    expect(labels('role')).toEqual([]);
  });

  it('shows only the header when there is no cost or dashboard to draw yet', () => {
    answerQuery(ASK_DUNCIT_COST, { data: undefined });
    answerQuery(ASK_DUNCIT_DASHBOARD, { data: undefined });
    const { unmount } = renderWithProviders(<AskDuncitCostPage />);
    expect(screen.getByRole('heading', { name: 'Cost & usage analytics' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByTestId('query-guard-error')).toBeNull();
    unmount();
    renderWithProviders(<AskDuncitDashboardPage />);
    expect(screen.getByRole('heading', { name: 'Ask Duncit dashboard' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByTestId('query-guard-error')).toBeNull();
  });
});
