/**
 * Ask Duncit › AI Agent Control Center and Feature Flags — the levers a super
 * admin pulls: the emergency stop (needs a reason to pull, none to release),
 * each role's policy, and the assistant's own feature switches. An AI manager
 * sees all of it read-only. The server refuses anyone else; these prove what
 * the page sends and says.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import AskDuncitControlCenterPage from '../../src/pages/ask-duncit/control-center';
import AskDuncitFlagsPage from '../../src/pages/ask-duncit/flags';
import { RESET_ASK_DUNCIT_ROLE_POLICY, SET_ASK_DUNCIT_KILL_SWITCH, UPDATE_ASK_DUNCIT_CONTROL, UPDATE_ASK_DUNCIT_ROLE_POLICY } from '../../src/pages/ask-duncit/shared/mutations';
import { ASK_DUNCIT_SETTINGS, ASK_DUNCIT_TOOL_CATEGORIES } from '../../src/pages/ask-duncit/shared/queries';
import { renderWithProviders } from '../testkit';
import { answerQuery, mutationOf, resetApollo } from '../hooks-mock';

const held = vi.hoisted(() => ({ roles: ['SUPER_ADMIN'] as string[], confirm: true }));
vi.mock('@apollo/client/react', async (original) => ({ ...(await original<object>()), ...(await import('../hooks-mock')).hooks }));
vi.mock('@duncit/user-context', async (original) => ({ ...(await original<object>()), useUserData: () => ({ user: { roles: held.roles } }) }));
vi.mock('@duncit/dialogs', async (original) => ({ ...(await original<object>()), notifyError: vi.fn(), notifySuccess: vi.fn(), useConfirm: () => async () => held.confirm }));
vi.mock('@duncit/shell', async (original) => ({ ...(await original<object>()), RhfModelSelect: () => null }));

const policy = (over: object = {}) => ({
  role_key: 'MEMBER', enabled: true, kill_switch: false, model: '', max_output_tokens: 800, allow_write: false, allowed_categories: [], allowed_tools: [], blocked_tools: [], approval_tools: [],
  app_tools_only: true, approve_all_writes: true, messages_per_minute: 5, messages_per_day: 100, tokens_per_day: 200000, instructions: '', ...over,
});
const settings = (over: object = {}) => ({
  enabled: true, kill_switch: false, kill_switch_reason: '',
  features: { voice: true, uploads: false, memory: true, proactive_alerts: true, knowledge_base: true, write_actions: false, evaluation: true, rollback: true, handover: true, chat_history: true },
  roles: [policy(), policy({ role_key: 'HOST', kill_switch: true })], ...over,
});
const refused = new Error('Only a super admin can do that');
/** A refusal with no words of its own: the page falls back to its own. */
const wordless = { errors: [{ message: '' }] };

beforeEach(() => {
  resetApollo();
  vi.mocked(notifyError).mockReset();
  vi.mocked(notifySuccess).mockReset();
  held.roles = ['SUPER_ADMIN'];
  held.confirm = true;
  answerQuery(ASK_DUNCIT_TOOL_CATEGORIES, { data: { askDuncitToolCategories: [{ key: 'pods', label: 'Pods' }] } });
});

describe('Control Center — emergency stop', () => {
  it('asks for a reason before stopping everyone, sends it, and reads the settings again', async () => {
    const refetch = answerQuery(ASK_DUNCIT_SETTINGS, { data: { askDuncitSettings: settings() } });
    renderWithProviders(<AskDuncitControlCenterPage />);
    expect(screen.getByText('Emergency stop — every role')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Stop now' })[0] as HTMLElement);
    const dialog = await screen.findByRole('dialog', { name: 'Stop Ask Duncit for every role?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Stop now' }));
    expect(await within(dialog).findByText('Give a reason (at least 3 characters).')).toBeInTheDocument();
    expect(mutationOf(SET_ASK_DUNCIT_KILL_SWITCH)).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Reason' }), { target: { value: 'Model leaking data' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Stop now' }));
    await waitFor(() => expect(mutationOf(SET_ASK_DUNCIT_KILL_SWITCH)).toHaveBeenCalledWith({ variables: { on: true, reason: 'Model leaking data', role: null } }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(refetch).toHaveBeenCalled();
  });

  it('closes the reason dialog on Cancel without stopping anything', async () => {
    answerQuery(ASK_DUNCIT_SETTINGS, { data: { askDuncitSettings: settings() } });
    renderWithProviders(<AskDuncitControlCenterPage />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Stop now' })[0] as HTMLElement);
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(screen.getAllByRole('button', { name: 'Stop now' })[0] as HTMLElement);
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(mutationOf(SET_ASK_DUNCIT_KILL_SWITCH)).not.toHaveBeenCalled();
  });

  it('shows a spinner while the settings load, and says so when they cannot be read', () => {
    answerQuery(ASK_DUNCIT_SETTINGS, { loading: true });
    const { unmount } = renderWithProviders(<AskDuncitControlCenterPage />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    unmount();
    answerQuery(ASK_DUNCIT_SETTINGS, { error: new Error('down') });
    renderWithProviders(<AskDuncitControlCenterPage />);
    expect(screen.getByText('Could not load this page. Try again.')).toBeInTheDocument();
  });

  it('resumes a stopped role with no reason, and shows why everyone was stopped', async () => {
    answerQuery(ASK_DUNCIT_SETTINGS, { data: { askDuncitSettings: settings({ kill_switch: true, kill_switch_reason: 'Leak under review' }) } });
    renderWithProviders(<AskDuncitControlCenterPage />);
    expect(screen.getByText('Leak under review')).toBeInTheDocument();
    expect(screen.getAllByText('Stopped. Nobody in this scope can use Ask Duncit.')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    await waitFor(() => expect(mutationOf(SET_ASK_DUNCIT_KILL_SWITCH)).toHaveBeenCalledWith({ variables: { on: false, reason: '', role: null } }));
  });

  it('says why the server refused a stop, falling back to its own words when it gives none', async () => {
    answerQuery(ASK_DUNCIT_SETTINGS, { data: { askDuncitSettings: settings({ kill_switch: true }) } });
    mutationOf(SET_ASK_DUNCIT_KILL_SWITCH).mockRejectedValueOnce(refused).mockRejectedValueOnce(wordless);
    renderWithProviders(<AskDuncitControlCenterPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Only a super admin can do that'));
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    await waitFor(() => expect(notifyError).toHaveBeenLastCalledWith('Could not save. Try again.'));
  });
});

describe('Control Center — role policy', () => {
  it('saves the role picked with what the form holds, and says so', async () => {
    const refetch = answerQuery(ASK_DUNCIT_SETTINGS, { data: { askDuncitSettings: settings() } });
    renderWithProviders(<AskDuncitControlCenterPage />);
    fireEvent.click(screen.getByRole('switch', { name: 'May make changes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pods' }));
    fireEvent.click(screen.getByRole('button', { name: 'All areas the person’s consoles allow' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pods' }));
    const save = screen.getByRole('button', { name: 'Save' });
    await waitFor(() => expect(save).toBeEnabled());
    fireEvent.click(save);
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Saved'));
    const sent = mutationOf(UPDATE_ASK_DUNCIT_ROLE_POLICY).mock.calls[0]?.[0]?.variables as { role: string; input: Record<string, unknown> };
    expect(sent.role).toBe('MEMBER');
    expect(sent.input).toMatchObject({ allow_write: true, allowed_categories: ['*'], messages_per_day: 100 });
    expect(refetch).toHaveBeenCalled();
  });

  it('keeps the form and says why when a save is refused', async () => {
    answerQuery(ASK_DUNCIT_SETTINGS, { data: { askDuncitSettings: settings() } });
    mutationOf(UPDATE_ASK_DUNCIT_ROLE_POLICY).mockRejectedValueOnce(wordless);
    renderWithProviders(<AskDuncitControlCenterPage />);
    fireEvent.click(screen.getByRole('switch', { name: 'On for this role' }));
    const save = screen.getByRole('button', { name: 'Save' });
    await waitFor(() => expect(save).toBeEnabled());
    fireEvent.click(save);
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Could not save. Try again.'));
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('resets a role only after a yes, and says when that is refused', async () => {
    answerQuery(ASK_DUNCIT_SETTINGS, { data: { askDuncitSettings: settings() } });
    renderWithProviders(<AskDuncitControlCenterPage />);
    held.confirm = false;
    fireEvent.click(screen.getByRole('button', { name: 'Reset to default' }));
    await waitFor(() => expect(mutationOf(RESET_ASK_DUNCIT_ROLE_POLICY)).not.toHaveBeenCalled());
    held.confirm = true;
    fireEvent.click(screen.getByRole('button', { name: 'Reset to default' }));
    await waitFor(() => expect(mutationOf(RESET_ASK_DUNCIT_ROLE_POLICY)).toHaveBeenCalledWith({ variables: { role: 'MEMBER' } }));
    mutationOf(RESET_ASK_DUNCIT_ROLE_POLICY).mockRejectedValueOnce(refused).mockRejectedValueOnce(wordless);
    fireEvent.click(screen.getByRole('button', { name: 'Reset to default' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Only a super admin can do that'));
    fireEvent.click(screen.getByRole('button', { name: 'Reset to default' }));
    await waitFor(() => expect(notifyError).toHaveBeenLastCalledWith('Could not save. Try again.'));
  });

  it('offers only "all areas" while the tool areas have not loaded', () => {
    answerQuery(ASK_DUNCIT_TOOL_CATEGORIES, {});
    answerQuery(ASK_DUNCIT_SETTINGS, { data: { askDuncitSettings: settings() } });
    renderWithProviders(<AskDuncitControlCenterPage />);
    const areas = within(screen.getByRole('group', { name: 'Tool areas' })).getAllByRole('button');
    expect(areas.map((chip) => chip.textContent)).toEqual(['All areas the person’s consoles allow']);
  });

  it('switches to another role and its own stop', async () => {
    answerQuery(ASK_DUNCIT_SETTINGS, { data: { askDuncitSettings: settings() } });
    renderWithProviders(<AskDuncitControlCenterPage />);
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Role' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Host' }));
    expect(await screen.findByText('Emergency stop — Host')).toBeInTheDocument();
    expect(screen.getByText('Stopped. Nobody in this scope can use Ask Duncit.')).toBeInTheDocument();
  });

  it('shows nothing to edit for a role the settings do not carry', () => {
    answerQuery(ASK_DUNCIT_SETTINGS, { data: { askDuncitSettings: settings({ roles: [] }) } });
    renderWithProviders(<AskDuncitControlCenterPage />);
    expect(screen.queryByTestId('ask-duncit-role-policy-form')).toBeNull();
    expect(screen.queryByText(/Emergency stop/)).toBeNull();
  });

  it('lets an AI manager look without any lever', () => {
    held.roles = ['AI_MANAGER'];
    answerQuery(ASK_DUNCIT_SETTINGS, { data: { askDuncitSettings: settings() } });
    renderWithProviders(<AskDuncitControlCenterPage />);
    expect(screen.getByText('Only a super admin can change these settings. You can view them.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop now' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });
});

describe('Feature flags', () => {
  it('turns the assistant and one feature on or off, then reads the settings again', async () => {
    const refetch = answerQuery(ASK_DUNCIT_SETTINGS, { data: { askDuncitSettings: settings() } });
    renderWithProviders(<AskDuncitFlagsPage />);
    fireEvent.click(screen.getByRole('switch', { name: 'Ask Duncit is on' }));
    await waitFor(() => expect(mutationOf(UPDATE_ASK_DUNCIT_CONTROL)).toHaveBeenCalledWith({ variables: { input: { enabled: false } } }));
    fireEvent.click(screen.getByRole('switch', { name: /Files and images/ }));
    await waitFor(() => expect(mutationOf(UPDATE_ASK_DUNCIT_CONTROL)).toHaveBeenLastCalledWith({ variables: { input: { features: { uploads: true } } } }));
    await waitFor(() => expect(refetch).toHaveBeenCalledTimes(2));
  });

  it('shows a spinner while the settings load', () => {
    answerQuery(ASK_DUNCIT_SETTINGS, { loading: true });
    renderWithProviders(<AskDuncitFlagsPage />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('says why a switch was refused', async () => {
    answerQuery(ASK_DUNCIT_SETTINGS, { data: { askDuncitSettings: settings() } });
    mutationOf(UPDATE_ASK_DUNCIT_CONTROL).mockRejectedValueOnce(wordless);
    renderWithProviders(<AskDuncitFlagsPage />);
    fireEvent.click(screen.getByRole('switch', { name: /Voice/ }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Could not save. Try again.'));
  });

  it('shows the switches read-only to an AI manager, and nothing when the settings are missing', () => {
    held.roles = ['AI_MANAGER'];
    answerQuery(ASK_DUNCIT_SETTINGS, { data: { askDuncitSettings: settings() } });
    const { unmount } = renderWithProviders(<AskDuncitFlagsPage />);
    expect(screen.getByText('Only a super admin can change these settings. You can view them.')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Ask Duncit is on' })).toBeDisabled();
    unmount();
    answerQuery(ASK_DUNCIT_SETTINGS, { data: { askDuncitSettings: null } });
    renderWithProviders(<AskDuncitFlagsPage />);
    expect(screen.queryByRole('switch')).toBeNull();
  });
});
