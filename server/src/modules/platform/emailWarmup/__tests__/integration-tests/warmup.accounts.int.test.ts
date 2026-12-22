/**
 * The warm-up pool's mailboxes against a real database: connecting a Google
 * Workspace mailbox, adding a Tech portal SMTP sender, switching warm-up on and
 * off, per-mailbox caps and removal. Google (OAuth, revoke), the Tech portal's
 * sender list, token sealing and the URL config are mocked; every mailbox and
 * message document and every rule is real.
 */
jest.mock('@modules/platform/mailAutomation/gmail.oauth', () => ({
  ...jest.requireActual('@modules/platform/mailAutomation/gmail.oauth'),
  buildConsentUrl: jest.fn(),
  exchangeCode: jest.fn(),
  googleOAuthCredentials: jest.fn(),
  readIdToken: jest.fn(),
  revokeGoogleToken: jest.fn(),
  verifyOAuthState: jest.fn(),
}));
jest.mock('@modules/crm/marketing/social/social.tokens', () => ({
  sealToken: jest.fn((token: string) => `sealed:${token}`),
  openToken: jest.fn((token: string) => token.replace(/^sealed:/, '')),
}));
jest.mock('@modules/platform/envEntry/envEntry.service', () => ({ envEntryService: { list: jest.fn() } }));
jest.mock('@config/url-configs', () => ({ getUrlConfigs: jest.fn(async () => ({ communicationsUrl: 'https://comms.test/' })) }));
jest.mock('../../warmup.tokens', () => ({ forgetAccessToken: jest.fn() }));

import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import * as oauth from '@modules/platform/mailAutomation/gmail.oauth';
import { envEntryService } from '@modules/platform/envEntry/envEntry.service';
import { warmupAccounts } from '../../warmup.accounts';
import { EMAIL_WARMUP_PURPOSE, WARMUP_SCOPES } from '../../warmup.constants';
import { WarmupMailboxModel, WarmupMessageModel } from '../../warmup.model';
import { forgetAccessToken } from '../../warmup.tokens';

const m = (fn: unknown) => fn as jest.Mock;
const USER = new Types.ObjectId().toHexString();
const ACTOR = new Types.ObjectId().toHexString();
const MODIFY = 'https://www.googleapis.com/auth/gmail.modify';
const SEND = 'https://www.googleapis.com/auth/gmail.send';

const grant = (over: Record<string, unknown> = {}) => ({ scope: `openid ${MODIFY} ${SEND}`, refresh_token: 'rt-1', id_token: 'id-token', ...over });

const codeOf = (error: unknown) => (error as GraphQLError).extensions?.code;
const fieldOf = (error: unknown) => (error as GraphQLError).extensions?.field;

async function caught(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('expected the call to fail');
}

const withToken = (email: string) => WarmupMailboxModel.findOne({ email }).select('+refresh_token').lean();

const SENDERS = [
  { id: 'p1', name: 'Primary', config: [{ key: 'host', value: 'smtp.duncit.com' }, { key: 'from_address', value: ' Hello@Duncit.com ' }] },
  { id: 'p2', name: 'No config' },
  { id: 'p3', name: 'No from address', config: [{ key: 'host', value: 'smtp.other.com' }] },
  { id: 'p4', name: 'Not an address', config: [{ key: 'from_address', value: 'noreply' }] },
];

beforeEach(() => {
  m(oauth.verifyOAuthState).mockReturnValue(USER);
  m(oauth.exchangeCode).mockResolvedValue(grant());
  m(oauth.readIdToken).mockReturnValue({ email: 'ravi@duncit.com', sub: 'sub-1' });
  m(oauth.revokeGoogleToken).mockResolvedValue(null);
  m(envEntryService.list).mockResolvedValue(SENDERS);
});

describe('connectUrl', () => {
  it('refuses while no Google OAuth client is set up', async () => {
    m(oauth.googleOAuthCredentials).mockResolvedValue(null);
    const error = await caught(warmupAccounts.connectUrl(USER, 'ravi@duncit.com'));
    expect(codeOf(error)).toBe('FAILED_PRECONDITION');
    expect(oauth.buildConsentUrl).not.toHaveBeenCalled();
  });

  it('asks Google for the warm-up scopes under the warm-up purpose, with a trimmed login hint or none', async () => {
    m(oauth.googleOAuthCredentials).mockResolvedValue({ clientId: 'c', clientSecret: 's' });
    m(oauth.buildConsentUrl).mockResolvedValue('https://accounts.google.com/consent');
    expect(await warmupAccounts.connectUrl(USER, '  ravi@duncit.com ')).toBe('https://accounts.google.com/consent');
    expect(oauth.buildConsentUrl).toHaveBeenLastCalledWith(USER, 'ravi@duncit.com', { scopes: WARMUP_SCOPES, purpose: EMAIL_WARMUP_PURPOSE });
    await warmupAccounts.connectUrl(USER, '   ');
    expect(oauth.buildConsentUrl).toHaveBeenLastCalledWith(USER, undefined, { scopes: WARMUP_SCOPES, purpose: EMAIL_WARMUP_PURPOSE });
    await warmupAccounts.connectUrl(USER, null);
    expect(oauth.buildConsentUrl).toHaveBeenLastCalledWith(USER, undefined, { scopes: WARMUP_SCOPES, purpose: EMAIL_WARMUP_PURPOSE });
  });
});

describe('completeConnect', () => {
  it('adds a new Gmail mailbox, paused, with its refresh token sealed and the granted scopes', async () => {
    expect(await warmupAccounts.completeConnect('code-1', 'state-1')).toBe('ravi@duncit.com');
    expect(oauth.verifyOAuthState).toHaveBeenCalledWith('state-1', EMAIL_WARMUP_PURPOSE);
    expect(oauth.exchangeCode).toHaveBeenCalledWith('code-1');
    const doc = await withToken('ravi@duncit.com');
    expect(doc).toMatchObject({ kind: 'GMAIL', google_sub: 'sub-1', refresh_token: 'sealed:rt-1', status: 'PAUSED', enabled: false, last_error: '' });
    expect(doc?.scopes).toEqual(['openid', MODIFY, SEND]);
    expect(String(doc?.connected_by)).toBe(USER);
    expect(forgetAccessToken).toHaveBeenCalled();
  });

  it('keeps a warming mailbox warming on reconnect, and turns an ERROR into PAUSED with the error cleared', async () => {
    await WarmupMailboxModel.create({ email: 'ravi@duncit.com', kind: 'GMAIL', status: 'WARMING', enabled: true });
    await warmupAccounts.completeConnect('code', 'state');
    expect(await WarmupMailboxModel.findOne({ email: 'ravi@duncit.com' }).lean()).toMatchObject({ status: 'WARMING', enabled: true });

    await WarmupMailboxModel.updateOne({ email: 'ravi@duncit.com' }, { $set: { status: 'ERROR', last_error: 'token revoked', last_error_at: new Date() } });
    m(oauth.exchangeCode).mockResolvedValue(grant({ refresh_token: 'rt-2' }));
    await warmupAccounts.completeConnect('code', 'state');
    const doc = await withToken('ravi@duncit.com');
    expect(doc).toMatchObject({ status: 'PAUSED', last_error: '', last_error_at: null, refresh_token: 'sealed:rt-2' });
    expect(await WarmupMailboxModel.countDocuments()).toBe(1);
  });

  it('refuses a state that is expired or from another flow', async () => {
    m(oauth.verifyOAuthState).mockReturnValue(null);
    await expect(warmupAccounts.completeConnect('code', 'bad')).rejects.toThrow('This Google sign-in expired');
    expect(oauth.exchangeCode).not.toHaveBeenCalled();
  });

  it('refuses a grant without Gmail modify access or without a refresh token', async () => {
    m(oauth.exchangeCode).mockResolvedValue(grant({ scope: `openid ${SEND}` }));
    await expect(warmupAccounts.completeConnect('code', 'state')).rejects.toThrow('Gmail access was not granted');
    m(oauth.exchangeCode).mockResolvedValue(grant({ refresh_token: undefined }));
    await expect(warmupAccounts.completeConnect('code', 'state')).rejects.toThrow('Google did not return a refresh token');
    expect(await WarmupMailboxModel.countDocuments()).toBe(0);
  });

  it('refuses when Google does not say which account it is', async () => {
    m(oauth.readIdToken).mockReturnValue({ email: '', sub: '' });
    await expect(warmupAccounts.completeConnect('code', 'state')).rejects.toThrow('Google did not say which account this is');
  });

  it('refuses a new mailbox once the pool holds 100, but still reconnects one already in it', async () => {
    await WarmupMailboxModel.insertMany(Array.from({ length: 100 }, (_, i) => ({ email: `m${i}@duncit.com`, kind: 'GMAIL' })));
    const error = await caught(warmupAccounts.completeConnect('code', 'state'));
    expect(codeOf(error)).toBe('FAILED_PRECONDITION');
    expect((error as Error).message).toContain('at most 100 mailboxes');

    m(oauth.readIdToken).mockReturnValue({ email: 'm7@duncit.com', sub: 'sub-7' });
    expect(await warmupAccounts.completeConnect('code', 'state')).toBe('m7@duncit.com');
    expect(await WarmupMailboxModel.countDocuments()).toBe(100);
  });
});

describe('callbackRedirect', () => {
  const read = (url: string) => new URL(url);

  it('sends a refused consent back to the Mailboxes tab with the reason', async () => {
    const url = read(await warmupAccounts.callbackRedirect({ code: '', state: 's', denied: 'access_denied' }));
    expect(`${url.origin}${url.pathname}`).toBe('https://comms.test/emails/warm-up');
    expect(url.searchParams.get('selectedtab')).toBe('mailboxes');
    expect(url.searchParams.get('error')).toBe('access_denied');
    expect(oauth.exchangeCode).not.toHaveBeenCalled();
  });

  it('reports a missing code', async () => {
    const url = read(await warmupAccounts.callbackRedirect({ code: '', state: 's', denied: '' }));
    expect(url.searchParams.get('error')).toBe('missing_code');
  });

  it('names the connected address on success', async () => {
    const url = read(await warmupAccounts.callbackRedirect({ code: 'c', state: 's', denied: '' }));
    expect(url.searchParams.get('connected')).toBe('ravi@duncit.com');
    expect(url.searchParams.get('error')).toBeNull();
  });

  it('carries a failure message back, whether it was an Error or not', async () => {
    m(oauth.verifyOAuthState).mockReturnValue(null);
    let url = read(await warmupAccounts.callbackRedirect({ code: 'c', state: 's', denied: '' }));
    expect(url.searchParams.get('error')).toContain('This Google sign-in expired');
    expect(url.searchParams.get('connected')).toBeNull();

    m(oauth.verifyOAuthState).mockReturnValue(USER);
    m(oauth.exchangeCode).mockRejectedValue('google is down');
    url = read(await warmupAccounts.callbackRedirect({ code: 'c', state: 's', denied: '' }));
    expect(url.searchParams.get('error')).toBe('google is down');
  });
});

describe('smtpSenders', () => {
  it('lists the active Tech portal email senders that have a from address, lower-cased', async () => {
    expect(await warmupAccounts.smtpSenders()).toEqual([{ id: 'p1', name: 'Primary', from_address: 'hello@duncit.com' }]);
    expect(envEntryService.list).toHaveBeenCalledWith({ category: 'EMAIL', is_active: true });
  });
});

describe('addSmtpSender', () => {
  it('adds the sender as an SMTP mailbox, paused, and adding it again keeps one', async () => {
    const doc = await warmupAccounts.addSmtpSender('p1', ACTOR);
    expect(doc).toMatchObject({ email: 'hello@duncit.com', kind: 'SMTP', provider_id: 'p1', status: 'PAUSED', enabled: false });
    expect(String(doc.connected_by)).toBe(ACTOR);
    await warmupAccounts.addSmtpSender('p1', ACTOR);
    expect(await WarmupMailboxModel.countDocuments()).toBe(1);
  });

  it('refuses a sender that is not an active Tech portal sender', async () => {
    const error = await caught(warmupAccounts.addSmtpSender('p3', ACTOR));
    expect(codeOf(error)).toBe('BAD_USER_INPUT');
    expect(fieldOf(error)).toBe('provider_id');
  });

  it('refuses an address already in the pool as a Gmail mailbox', async () => {
    await WarmupMailboxModel.create({ email: 'hello@duncit.com', kind: 'GMAIL' });
    const error = await caught(warmupAccounts.addSmtpSender('p1', ACTOR));
    expect((error as Error).message).toBe('This address is already in the pool as a Gmail mailbox.');
    expect(fieldOf(error)).toBe('provider_id');
    expect(await WarmupMailboxModel.findOne({ email: 'hello@duncit.com' }).lean()).toMatchObject({ kind: 'GMAIL' });
  });
});

describe('setEnabled', () => {
  it('refuses an id that is not one, and one that does not exist', async () => {
    expect(codeOf(await caught(warmupAccounts.setEnabled('nope', true, ACTOR)))).toBe('NOT_FOUND');
    expect(codeOf(await caught(warmupAccounts.setEnabled(new Types.ObjectId().toHexString(), true, ACTOR)))).toBe('NOT_FOUND');
  });

  it('starts the ramp only the first time warm-up is switched on', async () => {
    const box = await WarmupMailboxModel.create({ email: 'a@duncit.com', kind: 'GMAIL' });
    const id = String(box._id);
    const on = await warmupAccounts.setEnabled(id, true, ACTOR);
    expect(on).toMatchObject({ enabled: true, status: 'WARMING' });
    expect(on.started_at).toBeInstanceOf(Date);
    const started = on.started_at?.getTime();

    const off = await warmupAccounts.setEnabled(id, false, ACTOR);
    expect(off).toMatchObject({ enabled: false, status: 'PAUSED' });
    expect(off.started_at?.getTime()).toBe(started);

    const again = await warmupAccounts.setEnabled(id, true, ACTOR);
    expect(again.started_at?.getTime()).toBe(started);
  });

  it('refuses to switch on a mailbox in ERROR, but lets it be switched off', async () => {
    const box = await WarmupMailboxModel.create({ email: 'b@duncit.com', kind: 'GMAIL', status: 'ERROR', enabled: true, last_error: 'revoked' });
    const error = await caught(warmupAccounts.setEnabled(String(box._id), true, ACTOR));
    expect(fieldOf(error)).toBe('enabled');
    expect((error as Error).message).toBe('Reconnect this mailbox before switching warm-up on.');
    const off = await warmupAccounts.setEnabled(String(box._id), false, ACTOR);
    expect(off).toMatchObject({ enabled: false, status: 'PAUSED', last_error: '' });
  });
});

describe('updateCaps', () => {
  it('saves whole-number caps and puts null back to the settings', async () => {
    const box = await WarmupMailboxModel.create({ email: 'c@duncit.com', kind: 'GMAIL' });
    const id = String(box._id);
    expect(await warmupAccounts.updateCaps(id, { max_per_day: 25, reply_rate: 0 })).toMatchObject({ max_per_day: 25, reply_rate: 0 });
    expect(await warmupAccounts.updateCaps(id, { max_per_day: null })).toMatchObject({ max_per_day: null, reply_rate: null });
  });

  it('refuses a cap that is not whole, negative or above the limit, naming the field', async () => {
    const box = await WarmupMailboxModel.create({ email: 'd@duncit.com', kind: 'GMAIL', max_per_day: 10 });
    const id = String(box._id);
    expect(fieldOf(await caught(warmupAccounts.updateCaps(id, { max_per_day: 101 })))).toBe('max_per_day');
    expect(fieldOf(await caught(warmupAccounts.updateCaps(id, { max_per_day: -1 })))).toBe('max_per_day');
    expect(fieldOf(await caught(warmupAccounts.updateCaps(id, { reply_rate: 1.5 })))).toBe('reply_rate');
    expect((await WarmupMailboxModel.findById(id).lean())?.max_per_day).toBe(10);
  });
});

describe('remove', () => {
  const message = (from: Types.ObjectId, to: Types.ObjectId) => ({
    kind: 'SEND',
    from_mailbox: from,
    from_email: 'x@duncit.com',
    to_mailbox: to,
    to_email: 'y@duncit.com',
    status: 'SENT',
    sent_at: new Date(),
  });

  it('refuses an id that is not one, and one that does not exist', async () => {
    expect(codeOf(await caught(warmupAccounts.remove('nope', ACTOR)))).toBe('NOT_FOUND');
    expect(codeOf(await caught(warmupAccounts.remove(new Types.ObjectId().toHexString(), ACTOR)))).toBe('NOT_FOUND');
  });

  it('deletes a Gmail mailbox and every mail it sent or received, and withdraws its Google grant', async () => {
    const gone = await WarmupMailboxModel.create({ email: 'e@duncit.com', kind: 'GMAIL', refresh_token: 'sealed:rt-9' });
    const a = await WarmupMailboxModel.create({ email: 'f@duncit.com', kind: 'GMAIL' });
    const b = await WarmupMailboxModel.create({ email: 'g@duncit.com', kind: 'GMAIL' });
    await WarmupMessageModel.insertMany([message(gone._id, a._id), message(b._id, gone._id), message(a._id, b._id)]);

    expect(await warmupAccounts.remove(String(gone._id), ACTOR)).toBe(true);
    expect(await WarmupMailboxModel.exists({ _id: gone._id })).toBeNull();
    const left = await WarmupMessageModel.find().lean();
    expect(left).toHaveLength(1);
    expect(String(left[0].from_mailbox)).toBe(String(a._id));
    expect(oauth.revokeGoogleToken).toHaveBeenCalledWith('rt-9');
    expect(forgetAccessToken).toHaveBeenCalledWith(String(gone._id));
  });

  it('still removes the mailbox when Google refuses the revoke', async () => {
    m(oauth.revokeGoogleToken).mockResolvedValue('invalid_token');
    const box = await WarmupMailboxModel.create({ email: 'h@duncit.com', kind: 'GMAIL', refresh_token: 'sealed:rt-h' });
    expect(await warmupAccounts.remove(String(box._id), ACTOR)).toBe(true);
    expect(await WarmupMailboxModel.countDocuments()).toBe(0);
  });

  it('removes an SMTP sender without calling Google', async () => {
    const box = await WarmupMailboxModel.create({ email: 'i@duncit.com', kind: 'SMTP', provider_id: 'p1' });
    expect(await warmupAccounts.remove(String(box._id), ACTOR)).toBe(true);
    expect(oauth.revokeGoogleToken).not.toHaveBeenCalled();
  });
});
