/**
 * The warm-up resolvers: every field is kept to Communications managers and
 * super admins, the dashboard's chart length is clamped, and the DNS check
 * only looks up a domain the pool sends from. The services behind them are
 * mocked; their own suites test what they do.
 */
jest.mock('../../warmup.accounts', () => ({
  warmupAccounts: {
    connectUrl: jest.fn(),
    smtpSenders: jest.fn(),
    addSmtpSender: jest.fn(),
    setEnabled: jest.fn(),
    updateCaps: jest.fn(),
    remove: jest.fn(),
  },
}));
jest.mock('../../warmup.dashboard', () => ({ warmupDashboard: jest.fn() }));
jest.mock('../../warmup.dns', () => ({ checkDomain: jest.fn() }));
jest.mock('../../warmup.engine', () => ({ runWarmupTick: jest.fn() }));
jest.mock('../../warmup.model', () => ({ WarmupMailboxModel: { find: jest.fn() } }));
jest.mock('../../warmup.settings', () => ({ getSettings: jest.fn(), regenerateTag: jest.fn(), updateSettings: jest.fn() }));
jest.mock('../../warmup.service', () => ({
  mailboxRow: jest.fn(),
  pubSettings: jest.fn(),
  warmupTables: { mailboxes: jest.fn(), messages: jest.fn() },
}));
jest.mock('@modules/platform/mailAutomation/gmail.oauth', () => ({ googleOAuthCredentials: jest.fn(), gmailRedirectUri: jest.fn() }));

import { GraphQLError } from 'graphql';
import { makeContext } from '@test/harness';
import { googleOAuthCredentials, gmailRedirectUri } from '@modules/platform/mailAutomation/gmail.oauth';
import { warmupAccounts } from '../../warmup.accounts';
import { warmupDashboard } from '../../warmup.dashboard';
import { checkDomain } from '../../warmup.dns';
import { runWarmupTick } from '../../warmup.engine';
import { WarmupMailboxModel } from '../../warmup.model';
import { emailWarmupResolvers } from '../../warmup.resolver';
import { mailboxRow, pubSettings, warmupTables } from '../../warmup.service';
import { getSettings, regenerateTag, updateSettings } from '../../warmup.settings';

const m = (fn: unknown) => fn as jest.Mock;
const accounts = warmupAccounts as unknown as Record<string, jest.Mock>;
const Q = emailWarmupResolvers.Query as Record<string, (...a: any[]) => any>;
const M = emailWarmupResolvers.Mutation as Record<string, (...a: any[]) => any>;

const comms = makeContext({ id: 'c', roles: ['COMMUNICATIONS_MANAGER'] });
const root = makeContext({ id: 'r', roles: ['SUPER_ADMIN'] });
const support = makeContext({ id: 's', roles: ['SUPPORT_MANAGER'] });
const member = makeContext({ id: 'u', roles: ['USER'] });
const anonymous = makeContext(null);

/** Runs a resolver and resolves to what it threw (sync or async), or fails the test when it did not throw. */
async function refusal(run: () => unknown): Promise<GraphQLError> {
  try {
    await run();
  } catch (error) {
    return error as GraphQLError;
  }
  throw new Error('expected the resolver to refuse');
}

const pool = (emails: string[]) =>
  m(WarmupMailboxModel.find).mockReturnValue({ select: () => ({ lean: async () => emails.map((email) => ({ email })) }) });

describe('access', () => {
  const ARGS = { days: 7, query: null, id: 'mb1', enabled: true, input: {}, provider_id: 'p1', domain: 'duncit.com', login_hint: null };

  it('refuses every query and mutation to anyone who is not a Communications manager or super admin', async () => {
    const fields = [...Object.entries(Q), ...Object.entries(M)];
    expect(fields).toHaveLength(15);
    for (const ctx of [support, member]) {
      for (const [name, resolve] of fields) {
        const error = await refusal(() => resolve({}, ARGS, ctx));
        expect([name, error.extensions?.code]).toEqual([name, 'FORBIDDEN']);
      }
    }
    for (const [, resolve] of fields) {
      const error = await refusal(() => resolve({}, ARGS, anonymous));
      expect(error).toBeInstanceOf(GraphQLError);
      expect(error.extensions?.code).toBe('UNAUTHENTICATED');
    }
    for (const service of [...Object.values(accounts), warmupDashboard, checkDomain, runWarmupTick, getSettings, updateSettings, regenerateTag]) {
      expect(service).not.toHaveBeenCalled();
    }
    expect(warmupTables.mailboxes).not.toHaveBeenCalled();
    expect(WarmupMailboxModel.find).not.toHaveBeenCalled();
  });
});

describe('queries', () => {
  it('clamps the dashboard chart to 1..90 whole days, 14 when not given', async () => {
    m(warmupDashboard).mockResolvedValue({ mailboxes: 0 });
    expect(await Q.emailWarmupDashboard({}, {}, comms)).toEqual({ mailboxes: 0 });
    const cases: Array<[number | null | undefined, number]> = [
      [undefined, 14],
      [null, 14],
      [30, 30],
      [7.9, 7],
      [0, 1],
      [-5, 1],
      [500, 90],
    ];
    for (const [days, expected] of cases) {
      await Q.emailWarmupDashboard({}, { days }, root);
      expect(warmupDashboard).toHaveBeenLastCalledWith(expected);
    }
  });

  it('pages the Mailboxes and Logs tables with the client’s query', async () => {
    m(warmupTables.mailboxes).mockResolvedValue({ rows: [], total: 0 });
    m(warmupTables.messages).mockResolvedValue({ rows: [{ id: 'x' }], total: 1 });
    const query = { page: 2, search: 'asha' };
    expect(await Q.emailWarmupMailboxesTable({}, { query }, comms)).toEqual({ rows: [], total: 0 });
    expect(warmupTables.mailboxes).toHaveBeenCalledWith(query);
    expect(await Q.emailWarmupMessagesTable({}, { query }, comms)).toEqual({ rows: [{ id: 'x' }], total: 1 });
    expect(warmupTables.messages).toHaveBeenCalledWith(query);
  });

  it('shows the settings and the SMTP senders that can join', async () => {
    m(getSettings).mockResolvedValue({ tag: 'ABC234' });
    m(pubSettings).mockReturnValue({ tag: 'ABC234', start_per_day: 2 });
    expect(await Q.emailWarmupSettings({}, {}, comms)).toEqual({ tag: 'ABC234', start_per_day: 2 });
    expect(pubSettings).toHaveBeenCalledWith({ tag: 'ABC234' });

    accounts.smtpSenders.mockResolvedValue([{ id: 'p1', name: 'Primary', from_address: 'hello@duncit.com' }]);
    expect(await Q.emailWarmupSmtpSenders({}, {}, root)).toEqual([{ id: 'p1', name: 'Primary', from_address: 'hello@duncit.com' }]);
  });

  it('says whether Google OAuth is set up and which redirect URI to register', async () => {
    m(gmailRedirectUri).mockResolvedValue('https://api.test/gmail/oauth/callback');
    m(googleOAuthCredentials).mockResolvedValue(null);
    expect(await Q.emailWarmupOAuthSetup({}, {}, comms)).toEqual({ configured: false, redirect_uri: 'https://api.test/gmail/oauth/callback' });
    m(googleOAuthCredentials).mockResolvedValue({ clientId: 'id', clientSecret: 'secret' });
    expect(await Q.emailWarmupOAuthSetup({}, {}, comms)).toEqual({ configured: true, redirect_uri: 'https://api.test/gmail/oauth/callback' });
  });
});

describe('mailbox mutations', () => {
  it('starts a Google connection as the caller, with the login hint', async () => {
    accounts.connectUrl.mockResolvedValue('https://accounts.google.com/consent');
    expect(await M.emailWarmupConnectUrl({}, { login_hint: 'asha@duncit.com' }, comms)).toBe('https://accounts.google.com/consent');
    expect(accounts.connectUrl).toHaveBeenCalledWith('c', 'asha@duncit.com');
  });

  it('returns the changed mailbox as the table shows it', async () => {
    m(mailboxRow).mockImplementation(async (doc: { email: string }) => ({ email: doc.email, row: true }));

    accounts.addSmtpSender.mockResolvedValue({ email: 'hello@duncit.com' });
    expect(await M.emailWarmupAddSmtpSender({}, { provider_id: 'p1' }, comms)).toEqual({ email: 'hello@duncit.com', row: true });
    expect(accounts.addSmtpSender).toHaveBeenCalledWith('p1', 'c');

    accounts.setEnabled.mockResolvedValue({ email: 'asha@duncit.com' });
    expect(await M.emailWarmupSetEnabled({}, { id: 'mb1', enabled: false }, root)).toEqual({ email: 'asha@duncit.com', row: true });
    expect(accounts.setEnabled).toHaveBeenCalledWith('mb1', false, 'r');

    accounts.updateCaps.mockResolvedValue({ email: 'ravi@duncit.com' });
    const input = { max_per_day: 12, reply_rate: null };
    expect(await M.emailWarmupUpdateCaps({}, { id: 'mb2', input }, comms)).toEqual({ email: 'ravi@duncit.com', row: true });
    expect(accounts.updateCaps).toHaveBeenCalledWith('mb2', input);
  });

  it('removes a mailbox as the caller', async () => {
    accounts.remove.mockResolvedValue(true);
    expect(await M.emailWarmupRemoveMailbox({}, { id: 'mb1' }, comms)).toBe(true);
    expect(accounts.remove).toHaveBeenCalledWith('mb1', 'c');
  });
});

describe('settings mutations', () => {
  it('saves the settings and regenerates the tag as the caller, answering with the public settings', async () => {
    m(pubSettings).mockImplementation((doc: { tag: string }) => ({ tag: doc.tag, shown: true }));
    m(updateSettings).mockResolvedValue({ tag: 'OLD234' });
    const input = { start_per_day: 2 };
    expect(await M.emailWarmupUpdateSettings({}, { input }, comms)).toEqual({ tag: 'OLD234', shown: true });
    expect(updateSettings).toHaveBeenCalledWith(input, 'c');

    m(regenerateTag).mockResolvedValue({ tag: 'NEW567' });
    expect(await M.emailWarmupRegenerateTag({}, {}, root)).toEqual({ tag: 'NEW567', shown: true });
    expect(regenerateTag).toHaveBeenCalledWith('r');
  });

  it('runs one warm-up pass now and answers with how many mails it sent', async () => {
    m(runWarmupTick).mockResolvedValue({ sent: 3 });
    expect(await M.emailWarmupRunNow({}, {}, comms)).toBe(3);
  });
});

describe('emailWarmupCheckDomain', () => {
  const CHECK = { domain: 'duncit.com', score: 90, checked_at: new Date('2026-12-20T06:30:00.000Z') };

  it('checks a domain the pool sends from, trimmed and lower-cased, with the time as ISO', async () => {
    pool(['asha@duncit.com', 'hello@mail.duncit.in']);
    m(checkDomain).mockResolvedValue(CHECK);
    expect(await M.emailWarmupCheckDomain({}, { domain: '  Duncit.COM ' }, comms)).toEqual({ ...CHECK, checked_at: '2026-12-20T06:30:00.000Z' });
    expect(checkDomain).toHaveBeenLastCalledWith('duncit.com');
    await M.emailWarmupCheckDomain({}, { domain: 'mail.duncit.in' }, comms);
    expect(checkDomain).toHaveBeenLastCalledWith('mail.duncit.in');
  });

  it('refuses a domain no pool mailbox sends from, a parent of one, and a blank one', async () => {
    pool(['asha@duncit.com', 'hello@mail.duncit.in']);
    for (const domain of ['gmail.com', 'duncit.in', 'uncit.com', '   ']) {
      const error = await refusal(() => M.emailWarmupCheckDomain({}, { domain }, comms));
      expect(error.extensions).toMatchObject({ code: 'BAD_USER_INPUT', field: 'domain' });
    }
    expect(checkDomain).not.toHaveBeenCalled();
  });
});
