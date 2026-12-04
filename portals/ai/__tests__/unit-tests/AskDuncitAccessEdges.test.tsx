/**
 * User Access, Prompt Context and Prompt Injection at their edges — a person
 * with no name or role, a search that fails, a refusal with no words of its
 * own, an end date that has passed, a rule list that has not come. The main
 * paths are proven in AskDuncitAccess.test.tsx against the real cache.
 */
import type { DocumentNode } from 'graphql';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { notifyError } from '@duncit/dialogs';
import { AskDuncitContextBlockForm, askDuncitContextBlockDefaults } from '../../src/forms/ask-duncit-context-block';
import { AskDuncitUserAccessForm, userAccessValues } from '../../src/forms/ask-duncit-user-access';
import ContextBlockDialog from '../../src/pages/ask-duncit/context/ContextBlockDialog';
import SourcesPanel from '../../src/pages/ask-duncit/context/SourcesPanel';
import AskDuncitGuardPage from '../../src/pages/ask-duncit/guard';
import AskDuncitUsersPage from '../../src/pages/ask-duncit/users';
import {
  ASK_DUNCIT_CONTEXT, ASK_DUNCIT_GUARD, ASK_DUNCIT_PEOPLE, ASK_DUNCIT_USER, ASK_DUNCIT_USER_TOOL_TABLE, ASK_DUNCIT_USERS_TABLE, CREATE_ASK_DUNCIT_CONTEXT_BLOCK,
  RESET_ASK_DUNCIT_USER_ACCESS, SET_ASK_DUNCIT_USER_TOOL_ACCESS, UPDATE_ASK_DUNCIT_CONTEXT, UPDATE_ASK_DUNCIT_GUARD, UPDATE_ASK_DUNCIT_USER_ACCESS,
} from '../../src/pages/ask-duncit/shared/accessQueries';
import { renderWithProviders } from '../testkit';
import { answerQuery, mutationOf, resetApollo } from '../hooks-mock';

const held = vi.hoisted(() => ({ roles: ['SUPER_ADMIN'] as string[], confirm: vi.fn(async () => true), rows: new Map<unknown, object[]>() }));
vi.mock('@apollo/client/react', async (original) => ({ ...(await original<object>()), ...(await import('../hooks-mock')).hooks, useLazyQuery: () => [vi.fn(async () => ({})), {}] }));
vi.mock('@duncit/user-context', async (original) => ({ ...(await original<object>()), useUserData: () => ({ user: { roles: held.roles } }) }));
vi.mock('@duncit/dialogs', async (original) => ({ ...(await original<object>()), notifyError: vi.fn(), notifySuccess: vi.fn(), useConfirm: () => held.confirm }));
vi.mock('@duncit/shell', async (original) => ({ ...(await original<object>()), RhfModelSelect: () => null }));
vi.mock('@duncit/table', async () => ({
  ...(await import('./table-mock')),
  dateColumn: (column: object) => column,
  useApolloTableFetch: (_client: unknown, query: DocumentNode) => async () => {
    const rows = held.rows.get(query) ?? [];
    return { rows, total: rows.length };
  },
}));

const wordless = { errors: [{ message: '' }] };
const user = (over: object = {}) => ({
  id: 'r1', user_id: 'u1', user_name: '', role_key: '', state: 'CUSTOM', access: 'ROLE', allowed_categories: null, approve_all_writes: null, messages_per_minute: null, messages_per_day: null,
  tokens_per_day: null, model: '', disabled_features: [], instructions: '', note: '', expires_at: null, customized: true, suspended_until: null, messages: 0, violations: 0, last_used_at: null, ...over,
});
const person = { user: user(), username: '', account_roles: [], held_roles: ['MEMBER'], active_role: 'MEMBER', messages_today: 0, messages_per_day: 200, tools_allowed: 1, tools_needing_approval: 0, tools_total: 2 };
const tool = { name: 'find_pods', title: 'Find pods', summary: '', category_label: 'Pods', risk: 'READ', built_in: false, standing: 'ALLOWED', approval_required: false, override: 'DEFAULT' };
const sources = { account_snapshot: true, upcoming_bookings: true, selected_city: true, current_page: true, app_guide: true, faqs: true, custom_blocks: true, likely_tools: true, likely_tool_count: 6, knowledge_passages: 4, max_context_chars: 14000 };
const guard = { strictness: 'STANDARD', block_escalation: false, flagged_content: 'FENCE', block_external_links: false, blocked_phrases: [], auto_suspend: false, suspend_after: 5, suspend_window_minutes: 60, suspend_hours: 24 };

beforeEach(() => {
  resetApollo();
  vi.mocked(notifyError).mockReset();
  held.roles = ['SUPER_ADMIN'];
  held.confirm.mockReset().mockResolvedValue(true);
  held.rows.clear();
});

describe('User Access at its edges', () => {
  it('names a person with no name by their id and no role by a dash, read-only for an AI manager', async () => {
    held.roles = ['AI_MANAGER'];
    held.rows.set(ASK_DUNCIT_USERS_TABLE, [user()]);
    renderWithProviders(<AskDuncitUsersPage />);
    const row = await screen.findByTestId('table-row');
    expect(within(row).getByTestId('cell-user_name')).toHaveTextContent('u1');
    expect(within(row).getByTestId('cell-role_key')).toHaveTextContent('—');
    expect(screen.getByText(/^Only a super admin can change these settings/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Set access for someone' })).toBeNull();
  });

  it('labels people found by name only or by id only, says when the search fails, and closes', async () => {
    answerQuery(ASK_DUNCIT_PEOPLE, { data: { askDuncitPeople: [{ id: 'u2', name: 'Meera', username: '' }, { id: 'u3', name: '', username: '' }] } });
    const view = renderWithProviders(<AskDuncitUsersPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Set access for someone' }));
    const box = await screen.findByRole('combobox', { name: 'Find a person' });
    box.focus();
    fireEvent.change(box, { target: { value: 'me' } });
    expect(await screen.findByRole('option', { name: 'Meera' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'u3' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    view.unmount();

    answerQuery(ASK_DUNCIT_PEOPLE, { error: new Error('down') });
    renderWithProviders(<AskDuncitUsersPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Set access for someone' }));
    const again = await screen.findByRole('combobox', { name: 'Find a person' });
    again.focus();
    fireEvent.change(again, { target: { value: 'me' } });
    expect(await screen.findByText('Could not load this page. Try again.')).toBeInTheDocument();
  });

  it('falls back to its own words when a save, a reset or a tool change is refused without any', async () => {
    answerQuery(ASK_DUNCIT_USER, { data: { askDuncitUser: person } });
    held.rows.set(ASK_DUNCIT_USER_TOOL_TABLE, [tool]);
    mutationOf(UPDATE_ASK_DUNCIT_USER_ACCESS).mockRejectedValueOnce(wordless);
    mutationOf(RESET_ASK_DUNCIT_USER_ACCESS).mockRejectedValueOnce(wordless);
    mutationOf(SET_ASK_DUNCIT_USER_TOOL_ACCESS).mockRejectedValueOnce(wordless);
    const view = renderWithProviders(<AskDuncitUsersPage />, { initialEntries: ['/?user=u1'] });
    const form = await screen.findByTestId('ask-duncit-user-access-form');
    fireEvent.change(within(form).getByRole('textbox', { name: 'Why (for operators)' }), { target: { value: 'support ticket' } });
    await waitFor(() => expect(within(form).getByRole('button', { name: 'Save' })).toBeEnabled());
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Could not save. Try again.'));
    fireEvent.click(within(form).getByRole('button', { name: 'Back to the role' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledTimes(2));
    expect(held.confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Put u1 back to what their role says?' }));
    view.unmount();

    renderWithProviders(<AskDuncitUsersPage />, { initialEntries: ['/?user=u1&selectedtab=tools'] });
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'For this person: Find pods' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Block' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledTimes(3));
    expect(notifyError).toHaveBeenLastCalledWith('Could not save. Try again.');
  });

  it('takes the person out of the address when their drawer is closed', async () => {
    answerQuery(ASK_DUNCIT_USER, { data: { askDuncitUser: person } });
    renderWithProviders(<AskDuncitUsersPage />, { initialEntries: ['/?user=u1'] });
    expect(await screen.findByTestId('ask-duncit-user-access-form')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('ask-duncit-user-access-form')).toBeNull());
  });

  it('refuses an end date that has already passed', async () => {
    const onSubmit = vi.fn(async () => undefined);
    const values = { ...userAccessValues(user() as never), expires_at: new Date('2020-01-01T10:00:00.000Z') };
    renderWithProviders(<AskDuncitUserAccessForm initialValues={values} categories={[]} featureLabels={[]} disabled={false} submitting={false} onSubmit={onSubmit} onReset={vi.fn()} />);
    fireEvent.submit(screen.getByTestId('ask-duncit-user-access-form'));
    expect(await screen.findByText('Choose a date and time in the future.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('Prompt Context at its edges', () => {
  it('refuses an end before the start', async () => {
    const onSubmit = vi.fn(async () => undefined);
    const values = { ...askDuncitContextBlockDefaults, title: 'Holi', body: 'Holi pods are on now.', starts_at: new Date('2026-12-10T10:00:00.000Z'), ends_at: new Date('2026-12-09T10:00:00.000Z') };
    renderWithProviders(<AskDuncitContextBlockForm formId="block" initialValues={values} onSubmit={onSubmit} />);
    fireEvent.submit(screen.getByTestId('ask-duncit-context-block-form'));
    expect(await screen.findByText('The end must come after the start.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('keeps new context open, in its own words, when the server refuses it without any', async () => {
    mutationOf(CREATE_ASK_DUNCIT_CONTEXT_BLOCK).mockRejectedValueOnce(wordless);
    const onClose = vi.fn();
    renderWithProviders(<ContextBlockDialog block={null} onClose={onClose} onSaved={vi.fn()} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: 'Holi' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'What the assistant should know' }), { target: { value: 'Holi pods are on now.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Could not save. Try again.'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('says so in its own words when a source switch is refused, and shows no form without sources', async () => {
    answerQuery(ASK_DUNCIT_CONTEXT, { data: { askDuncitSettings: { context: sources } } });
    mutationOf(UPDATE_ASK_DUNCIT_CONTEXT).mockRejectedValueOnce(wordless);
    const view = renderWithProviders(<SourcesPanel />);
    const form = screen.getByTestId('ask-duncit-context-sources-form');
    fireEvent.click(within(form).getByLabelText('FAQs'));
    await waitFor(() => expect(within(form).getByRole('button', { name: 'Save' })).toBeEnabled());
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Could not save. Try again.'));
    view.unmount();
    answerQuery(ASK_DUNCIT_CONTEXT, { data: undefined });
    renderWithProviders(<SourcesPanel />);
    expect(screen.queryByTestId('ask-duncit-context-sources-form')).toBeNull();
  });
});

describe('Prompt Injection at its edges', () => {
  it('shows an empty rule list until the rules come, and finds a rule by its id', async () => {
    answerQuery(ASK_DUNCIT_GUARD, { data: { askDuncitSettings: { guard } } });
    const view = renderWithProviders(<AskDuncitGuardPage />);
    expect(await screen.findByText('No data in this range yet.')).toBeInTheDocument();
    view.unmount();
    answerQuery(ASK_DUNCIT_GUARD, {
      data: { askDuncitSettings: { guard }, askDuncitGuardRules: [{ id: 'ignore_instructions', label: 'Asks to ignore', blocking: true, locked: true }, { id: 'credential_request', label: 'Asks for a password', blocking: false, locked: false }] },
    });
    renderWithProviders(<AskDuncitGuardPage />);
    expect(await screen.findAllByTestId('table-row')).toHaveLength(2);
    fireEvent.change(screen.getByLabelText('table-search'), { target: { value: 'credential' } });
    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(1));
    expect(screen.getByTestId('cell-label')).toHaveTextContent('Asks for a password');
  });

  it('says so in its own words when a settings save is refused without any', async () => {
    answerQuery(ASK_DUNCIT_GUARD, { data: { askDuncitSettings: { guard }, askDuncitGuardRules: [] } });
    mutationOf(UPDATE_ASK_DUNCIT_GUARD).mockRejectedValueOnce(wordless);
    renderWithProviders(<AskDuncitGuardPage />);
    const form = screen.getByTestId('ask-duncit-guard-form');
    fireEvent.click(within(form).getByLabelText('Refuse role claims'));
    await waitFor(() => expect(within(form).getByRole('button', { name: 'Save' })).toBeEnabled());
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Could not save. Try again.'));
  });

  it('shows a spinner while loading, and no settings when the answer carries none', () => {
    answerQuery(ASK_DUNCIT_GUARD, { loading: true });
    const view = renderWithProviders(<AskDuncitGuardPage />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    view.unmount();
    answerQuery(ASK_DUNCIT_GUARD, { data: { askDuncitSettings: { guard: null }, askDuncitGuardRules: [] } });
    renderWithProviders(<AskDuncitGuardPage />);
    expect(screen.queryByTestId('ask-duncit-guard-form')).toBeNull();
    expect(screen.queryByText('Rules')).toBeNull();
  });
});
