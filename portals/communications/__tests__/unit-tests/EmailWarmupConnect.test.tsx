import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WarmupMailboxRow } from '../../src/pages/email-warmup/queries';
import { renderWithProviders } from '../testkit';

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

describe('Warm-up mailboxes - Google round trip', () => {
  it('toasts a new connection once and refreshes the list', async () => {
    mount('/emails/warm-up?selectedtab=mailboxes&connected=asha@duncit.test');
    await waitFor(() =>
      expect(m.notify).toHaveBeenCalledWith('asha@duncit.test is connected. Switch its warm-up on when you are ready.', 'success')
    );
    await waitFor(() => expect(m.fetches).toBe(2));
    expect(m.notify).toHaveBeenCalledTimes(1);
  });

  it('says a cancelled consent was cancelled', async () => {
    mount('/emails/warm-up?selectedtab=mailboxes&error=access_denied');
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('Google sign-in was cancelled.', 'info'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('holds any other failure on the page until it is dismissed', async () => {
    mount('/emails/warm-up?selectedtab=mailboxes&error=invalid_scope');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The Gmail mailbox could not be connected: invalid_scope');
    expect(m.notify).not.toHaveBeenCalled();
    fireEvent.click(within(alert).getByRole('button'));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });
});
