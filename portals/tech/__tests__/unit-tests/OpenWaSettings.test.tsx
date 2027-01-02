/**
 * Tech › OpenWA › Settings. What has to hold: only a Super Admin can change who may use the gateway (and
 * only a Super Admin's save carries the role lists), the shared rules refuse bad values before anything is
 * sent, a missing webhook address is said in words, and Discard puts the stored values back.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { settings } from '../mocks/openwa.mock';

const h = vi.hoisted(() => ({ roles: [] as string[] | undefined, signedIn: true }));
vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io as never));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io as never));
vi.mock('@duncit/user-context', async (io) => ({
  ...(await io<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: h.signedIn ? { roles: h.roles } : null }),
}));

import SettingsPage from '../../src/pages/openwa/settings';
import { OPENWA_SETTINGS } from '../../src/pages/openwa/queries';

const save = () => mutation('UpdateOpenWaSettings');
const box = (name: RegExp | string) => screen.getByRole(typeof name === 'string' ? 'textbox' : 'spinbutton', { name });
const saveButton = () => screen.getByRole('button', { name: 'Save settings' });
const savedInput = () => save().mock.calls[0][0].variables.input;

const PACE = {
  disabled_capabilities: ['SessionController_forceKill'],
  blocked_accounts: [],
  blocked_chats: [],
  group_writes_need_allowlist: false,
  allowed_write_chats: [],
  writes_per_minute: 10,
  writes_per_hour: 120,
  sends_per_day_per_account: 200,
  event_retention_days: 30,
  audit_retention_days: 365,
  events_enabled: true,
};

beforeEach(() => {
  resetOps();
  vi.clearAllMocks();
  h.roles = ['TECH_MANAGER'];
  h.signedIn = true;
  ops.q.OpenWaSettings = { data: { openwaSettings: settings() } };
});

describe('loading', () => {
  it('waits, then says why the settings could not load', () => {
    ops.q.OpenWaSettings = { loading: true };
    const { unmount } = renderWithProviders(<SettingsPage />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    unmount();
    ops.q.OpenWaSettings = { error: new Error('Only Tech can manage the WhatsApp gateway.') };
    renderWithProviders(<SettingsPage />);
    expect(screen.getByText(/Only Tech can manage the WhatsApp gateway/)).toBeInTheDocument();
  });

  it('says the webhook address is set, and who changed the settings last', () => {
    renderWithProviders(<SettingsPage />);
    expect(screen.getByText('The webhook address is set on this server.')).toBeInTheDocument();
    expect(screen.getByText(/^Last changed by admin@duncit\.com at /)).toBeInTheDocument();
    expect(box(/^Writes a minute, per person/)).toHaveValue(10);
    expect(box(/^Writes a minute, per person/)).toHaveAccessibleDescription('The most changes one person may make through the gateway in a minute');
    expect(box(/^Writes an hour, per person/)).toHaveAccessibleDescription('The most changes one person may make through the gateway in an hour');
    expect(box(/^Sends a day, per account/)).toHaveAccessibleDescription('The most messages one WhatsApp account may send through the gateway in any 24 hours');
    expect(box(/^Keep events \(days\)/)).toHaveAccessibleDescription('Stored gateway events older than this are deleted');
    expect(box(/^Keep the audit log \(days\)/)).toHaveAccessibleDescription('Audit log entries older than this are deleted');
    expect(box('Switched-off capabilities')).toHaveValue('SessionController_forceKill');
    expect(saveButton()).toBeDisabled();
  });

  it('warns that events cannot arrive without a webhook address, and never names a changer it does not know', () => {
    ops.q.OpenWaSettings = { data: { openwaSettings: settings({ webhook_url_set: false, updated_by: null }) } };
    const { unmount } = renderWithProviders(<SettingsPage />);
    expect(screen.getByText(/No webhook address is set on this server/)).toBeInTheDocument();
    expect(screen.getByText(/^Last changed by Unknown at /)).toBeInTheDocument();
    unmount();
    ops.q.OpenWaSettings = { data: { openwaSettings: settings({ updated_at: null }) } };
    renderWithProviders(<SettingsPage />);
    expect(screen.queryByText(/^Last changed by/)).not.toBeInTheDocument();
  });
});

describe('who may use it', () => {
  it('is locked for anyone but a Super Admin, and their save leaves the role lists out', async () => {
    mutation('UpdateOpenWaSettings').mockResolvedValue({ data: { updateOpenwaSettings: settings() } });
    renderWithProviders(<SettingsPage />);
    expect(screen.getByText('Only a Super Admin can change who may use the gateway.')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Read' })).toHaveAttribute('aria-disabled', 'true');
    fireEvent.change(box(/^Writes a minute, per person/), { target: { value: '12' } });
    fireEvent.click(saveButton());
    await waitFor(() => expect(save()).toHaveBeenCalledTimes(1));
    expect(save().mock.calls[0][0]).toEqual({ variables: { input: { ...PACE, writes_per_minute: 12 } }, refetchQueries: [{ query: OPENWA_SETTINGS }], awaitRefetchQueries: true });
    expect(ops.notifySuccess).toHaveBeenCalledWith('The settings are saved');
  });

  it('is locked when nobody is signed in or the session has no roles', () => {
    h.signedIn = false;
    const { unmount } = renderWithProviders(<SettingsPage />);
    expect(screen.getByText('Only a Super Admin can change who may use the gateway.')).toBeInTheDocument();
    unmount();
    h.signedIn = true;
    h.roles = undefined;
    renderWithProviders(<SettingsPage />);
    expect(screen.getByText('Only a Super Admin can change who may use the gateway.')).toBeInTheDocument();
  });

  it('lets a Super Admin pick seats by name, an unknown seat as it is, and saves the lists', async () => {
    h.roles = ['SUPER_ADMIN'];
    renderWithProviders(<SettingsPage />);
    expect(screen.getByText(/^Super Admin can always do everything/)).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Write' }));
    const listbox = await screen.findByRole('listbox');
    expect(within(listbox).getAllByRole('option').map((option) => option.textContent)).toEqual(['Tech Manager', 'CRM Manager', 'Communications Manager', 'NEW_SEAT']);
    fireEvent.click(within(listbox).getByRole('option', { name: 'CRM Manager' }));
    fireEvent.keyDown(listbox, { key: 'Escape' });
    fireEvent.click(saveButton());
    await waitFor(() => expect(save()).toHaveBeenCalledTimes(1));
    expect(savedInput()).toEqual({ read_roles: ['TECH_MANAGER'], write_roles: ['TECH_MANAGER', 'CRM_MANAGER'], destructive_roles: ['TECH_MANAGER'], ...PACE });
  });
});

describe('the rules', () => {
  it('turns each list into one entry a line and saves the switches', async () => {
    renderWithProviders(<SettingsPage />);
    fireEvent.change(box('Blocked chats'), { target: { value: '919811111111\n\n 120363@g.us ' } });
    fireEvent.change(box('Groups that may be written to'), { target: { value: '120999@g.us' } });
    fireEvent.change(box('Blocked accounts'), { target: { value: 'acc-9' } });
    fireEvent.click(screen.getByRole('switch', { name: 'Write to a group only when it is listed' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Keep the gateway’s events' }));
    fireEvent.click(saveButton());
    await waitFor(() => expect(save()).toHaveBeenCalledTimes(1));
    expect(savedInput()).toEqual({
      ...PACE,
      blocked_chats: ['919811111111', '120363@g.us'],
      allowed_write_chats: ['120999@g.us'],
      blocked_accounts: ['acc-9'],
      group_writes_need_allowlist: true,
      events_enabled: false,
    });
  });

  it('refuses a chat that is not a chat id, a pace out of range, and more a minute than an hour', async () => {
    renderWithProviders(<SettingsPage />);
    fireEvent.change(box('Blocked chats'), { target: { value: 'not a chat' } });
    fireEvent.change(box(/^Sends a day, per account/), { target: { value: '0' } });
    fireEvent.change(box(/^Writes a minute, per person/), { target: { value: '50' } });
    fireEvent.change(box(/^Writes an hour, per person/), { target: { value: '20' } });
    fireEvent.click(saveButton());
    expect(await screen.findByText('not a chat is not a WhatsApp chat id')).toBeInTheDocument();
    expect(screen.getByText('Enter a whole number from 1 to 1000')).toBeInTheDocument();
    expect(screen.getByText('Writes a minute cannot be more than writes an hour')).toBeInTheDocument();
    expect(save()).not.toHaveBeenCalled();
  });

  it('shows the server’s refusal and keeps the change on screen', async () => {
    mutation('UpdateOpenWaSettings').mockRejectedValue(new Error('Only a Super Admin can change who may use the WhatsApp gateway.'));
    renderWithProviders(<SettingsPage />);
    fireEvent.change(box(/^Keep events \(days\)/), { target: { value: '60' } });
    fireEvent.click(saveButton());
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Only a Super Admin can change who may use the WhatsApp gateway.'));
    expect(box(/^Keep events \(days\)/)).toHaveValue(60);
    expect(ops.notifySuccess).not.toHaveBeenCalled();
  });

  it('puts the stored values back on Discard', async () => {
    renderWithProviders(<SettingsPage />);
    const discard = screen.getByRole('button', { name: 'Discard changes' });
    expect(discard).toBeDisabled();
    fireEvent.change(box(/^Keep the audit log \(days\)/), { target: { value: '400' } });
    await waitFor(() => expect(discard).toBeEnabled());
    fireEvent.click(discard);
    await waitFor(() => expect(box(/^Keep the audit log \(days\)/)).toHaveValue(365));
    expect(saveButton()).toBeDisabled();
  });
});
