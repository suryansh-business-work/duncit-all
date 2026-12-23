import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WarmupMailboxRow } from '../../src/pages/email-warmup/queries';
import { renderWithProviders } from '../testkit';
import { columnValue } from '../mocks/table-stub';

const m = vi.hoisted(() => ({
  rows: [] as unknown[],
  fetches: 0,
  senders: [] as unknown[],
  connect: vi.fn(),
  setEnabled: vi.fn(),
  remove: vi.fn(),
  runNow: vi.fn(),
  add: vi.fn(),
  confirm: vi.fn(),
  notify: vi.fn(),
  assign: vi.fn(),
}));
const opName = (doc: { definitions: Array<{ name?: { value: string } }> }) => doc.definitions[0].name?.value ?? '';
vi.mock('@apollo/client/react', async (io) => {
  // One client for every render, as Apollo's provider gives, so the table's fetch stays stable.
  const client = {
    query: async () => {
      m.fetches += 1;
      return { data: { emailWarmupMailboxesTable: { rows: m.rows, total: m.rows.length } } };
    },
  };
  const mutations: Record<string, () => unknown> = {
    EmailWarmupConnectUrl: () => m.connect,
    EmailWarmupSetEnabled: () => m.setEnabled,
    EmailWarmupRemoveMailbox: () => m.remove,
    EmailWarmupRunNow: () => m.runNow,
    EmailWarmupAddSmtpSender: () => m.add,
  };
  return {
    ...(await io<typeof import('@apollo/client/react')>()),
    useApolloClient: () => client,
    useQuery: (_doc: unknown, opts?: { skip?: boolean }) =>
      opts?.skip ? { data: undefined, loading: false } : { data: { emailWarmupSmtpSenders: m.senders }, loading: false },
    useMutation: (doc: Parameters<typeof opName>[0]) => [mutations[opName(doc)](), { loading: false }],
  };
});
vi.mock('@duncit/dialogs', async (io) => ({
  ...(await io<typeof import('@duncit/dialogs')>()),
  notify: m.notify,
  useConfirm: () => m.confirm,
}));
vi.mock('@duncit/table', async (io) => ({
  ...(await io<typeof import('@duncit/table')>()),
  DuncitTable: (await import('../mocks/table-stub')).StubTable,
}));

import MailboxesTab from '../../src/pages/email-warmup/MailboxesTab';

const mailbox = (over: Partial<WarmupMailboxRow> = {}): WarmupMailboxRow => ({
  id: 'm1', email: 'asha@duncit.test', kind: 'GMAIL', enabled: false, status: 'WARMING', health: 95,
  started_at: '2026-12-01T00:00:00.000Z', day: 5, today_quota: 6, max_per_day: null, reply_rate: null, last_error: '',
  sent_7d: 20, inbox_7d: 19, spam_7d: 1, replies_7d: 6,
  ...over,
});

const mount = (url = '/emails/warm-up?selectedtab=mailboxes') => renderWithProviders(<MailboxesTab />, { initialEntries: [url] });

beforeEach(() => {
  m.rows = [mailbox()];
  m.fetches = 0;
  m.senders = [];
  m.connect.mockReset().mockResolvedValue({ data: { emailWarmupConnectUrl: 'https://accounts.example.test/o' } });
  m.setEnabled.mockReset().mockResolvedValue({});
  m.remove.mockReset().mockResolvedValue({});
  m.runNow.mockReset().mockResolvedValue({ data: { emailWarmupRunNow: 3 } });
  m.add.mockReset().mockResolvedValue({});
  m.confirm.mockReset();
  m.notify.mockReset();
  m.assign.mockReset();
  vi.stubGlobal('location', { ...globalThis.location, assign: m.assign });
});

describe('Warm-up mailboxes - table', () => {
  it('shows each mailbox with its type, status, health and last error', async () => {
    m.rows = [mailbox(), mailbox({ id: 'm2', email: 'ops@duncit.test', kind: 'SMTP', status: 'ERROR', health: null, last_error: 'Token revoked', enabled: true })];
    mount();
    const warm = await screen.findByTestId('row-m1');
    expect(within(warm).getByText('Gmail')).toBeInTheDocument();
    expect(within(warm).getByText('Warming')).toBeInTheDocument();
    expect(within(warm).getByText('95%')).toBeInTheDocument();
    expect(within(warm).queryByText('Token revoked')).not.toBeInTheDocument();
    const broken = screen.getByTestId('row-m2');
    expect(within(broken).getByText('SMTP')).toBeInTheDocument();
    expect(within(broken).getByText('Reconnect needed')).toBeInTheDocument();
    expect(within(broken).getByText('—')).toBeInTheDocument();
    expect(within(broken).getByText('Token revoked')).toBeInTheDocument();
    expect(within(broken).getByLabelText('Warm-up for ops@duncit.test')).toBeChecked();
  });

  it('sorts and filters by the words the table shows, not the raw codes', async () => {
    mount();
    await screen.findByTestId('row-m1');
    expect(columnValue('kind', mailbox({ kind: 'GMAIL' }))).toBe('Gmail');
    expect(columnValue('status', mailbox({ status: 'NEEDS_RECOVERY' }))).toBe('Needs recovery');
    expect(columnValue('health', mailbox({ health: 71 }))).toBe(71);
    expect(columnValue('enabled', mailbox({ enabled: true }))).toBe(true);
  });
});

describe('Warm-up mailboxes - switching and removing', () => {
  it('starts and pauses a mailbox, then refreshes the list', async () => {
    mount();
    const row = await screen.findByTestId('row-m1');
    // What the server holds once the switch is on: the refresh shows it.
    m.rows = [mailbox({ enabled: true })];
    fireEvent.click(within(row).getByLabelText('Warm-up for asha@duncit.test'));
    await waitFor(() => expect(m.setEnabled).toHaveBeenCalledWith({ variables: { id: 'm1', enabled: true } }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('Warm-up started for asha@duncit.test.', 'success'));
    await waitFor(() => expect(m.fetches).toBe(2));
    await waitFor(() => expect(screen.getByLabelText('Warm-up for asha@duncit.test')).toBeChecked());

    fireEvent.click(screen.getByLabelText('Warm-up for asha@duncit.test'));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('Warm-up paused for asha@duncit.test.', 'success'));
    expect(m.setEnabled).toHaveBeenLastCalledWith({ variables: { id: 'm1', enabled: false } });
  });

  it('reports a refused switch and frees the row again', async () => {
    m.setEnabled.mockRejectedValue(new Error('Connect it with Google again first.'));
    mount();
    const row = await screen.findByTestId('row-m1');
    fireEvent.click(within(row).getByLabelText('Warm-up for asha@duncit.test'));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('Connect it with Google again first.', 'error'));
    await waitFor(() => expect(within(row).getByLabelText('Warm-up for asha@duncit.test')).not.toBeDisabled());
    expect(m.fetches).toBe(1);
  });

  it('removes a mailbox only after the operator confirms', async () => {
    m.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    mount();
    const row = await screen.findByTestId('row-m1');
    fireEvent.click(within(row).getByRole('button', { name: 'Remove asha@duncit.test from warm-up' }));
    await waitFor(() => expect(m.confirm).toHaveBeenCalledTimes(1));
    expect(m.confirm.mock.calls[0][0]).toMatchObject({ title: 'Remove asha@duncit.test?', destructive: true });
    expect(m.remove).not.toHaveBeenCalled();

    fireEvent.click(within(row).getByRole('button', { name: 'Remove asha@duncit.test from warm-up' }));
    await waitFor(() => expect(m.remove).toHaveBeenCalledWith({ variables: { id: 'm1' } }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('asha@duncit.test was removed from warm-up.', 'success'));
  });
});

describe('Warm-up mailboxes - toolbar', () => {
  it('runs the warm-up now and says how many emails went out', async () => {
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Run now' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('Warm-up ran: 3 email(s) sent.', 'success'));
    await waitFor(() => expect(m.fetches).toBe(2));
  });

  it('counts zero when the run returns nothing, and reports a refused run', async () => {
    m.runNow.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('Not allowed'));
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Run now' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('Warm-up ran: 0 email(s) sent.', 'success'));
    fireEvent.click(screen.getByRole('button', { name: 'Run now' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('Not allowed', 'error'));
  });

  it('sends the browser to Google, stays put without a URL and reports a failure', async () => {
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Connect Gmail' }));
    await waitFor(() => expect(m.assign).toHaveBeenCalledWith('https://accounts.example.test/o'));

    m.assign.mockReset();
    m.connect.mockResolvedValueOnce({ data: { emailWarmupConnectUrl: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Connect Gmail' }));
    await waitFor(() => expect(m.connect).toHaveBeenCalledTimes(2));
    expect(m.assign).not.toHaveBeenCalled();

    m.connect.mockRejectedValueOnce(new Error('Google unreachable'));
    fireEvent.click(screen.getByRole('button', { name: 'Connect Gmail' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('Google unreachable', 'error'));
  });

  it('opens the SMTP sender dialog and closes it again', async () => {
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Add SMTP sender' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('There is no active email sender in Tech › Environment.')).toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
