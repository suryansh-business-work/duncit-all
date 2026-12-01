/**
 * "New message" from the Inbox, against a real database: the person is found
 * by their ID or @username in a conversation the account already has, or
 * read from Meta on the spot (by username on Instagram alone) and stored the
 * way the sync stores it, and the
 * message goes through sendDirectMessage — so Meta's window, the permission,
 * the Page link and the run log all still apply. Nobody who never wrote can be
 * messaged. Meta itself is faked at the messaging provider.
 */
jest.mock('@modules/crm/marketing/social/social.credentials', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.credentials'),
  socialCredentials: jest.fn(),
}));
jest.mock('@modules/crm/marketing/social/providers/meta.messaging', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/providers/meta.messaging'),
  sendPageMessage: jest.fn(),
  conversationWith: jest.fn(),
  conversationNamed: jest.fn(),
}));
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));

import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { MarketingRunModel } from '../../../runs/marketingRun.model';
import { SocialApiError } from '../../providers/http';
import { conversationNamed, conversationWith, sendPageMessage } from '../../providers/meta.messaging';
import { SocialConversationModel, SocialMessageModel } from '../../social.conversation.model';
import { socialCredentials } from '../../social.credentials';
import { recipientOf, startDirectMessage } from '../../social.dm.start';
import { socialInboxResolvers } from '../../social.inbox.resolver';
import { SocialAccountModel } from '../../social.model';
import { resetSocialSettingsCache } from '../../social.settings';

const m = (fn: unknown) => fn as jest.Mock;
const CREDS = { clientId: 'app-1', clientSecret: 'app-secret', redirectUri: 'https://api/cb', version: 'v23.0', configId: '' };
const HOUR = 3_600_000;
const USER = { id: new Types.ObjectId().toHexString(), email: 'dee@duncit.com' };
const SENDER = { user: USER };

const account = (over: Record<string, unknown> = {}) =>
  SocialAccountModel.create({
    provider: 'INSTAGRAM',
    platform: 'INSTAGRAM',
    external_id: `ig-${new Types.ObjectId().toHexString()}`,
    name: 'Duncit IG',
    access_token: 'plain-token',
    scopes: ['instagram_basic', 'instagram_manage_messages'],
    meta: { login: 'FACEBOOK', page_id: 'page-1' },
    ...over,
  });

/** A conversation whose person last wrote `ago` ms back (null: never wrote). */
async function conversationOn(accountId: string, ago: number | null, over: Record<string, unknown> = {}) {
  const doc = await SocialConversationModel.create({
    account_id: accountId,
    platform: 'INSTAGRAM',
    participant: { external_id: 'igsid-1', username: 'Asha.K' },
    last_inbound_at: ago === null ? null : new Date(Date.now() - ago),
    ...over,
  });
  return String(doc._id);
}

/** What Meta's conversation lookup hands back for a person who wrote `ago` ms back. */
const fetched = (id: string, ago: number, from = id) => ({
  external_thread_id: 't-new',
  participant: { id, username: 'meera', name: 'Meera' },
  messages: [{ external_id: `mid.${id}`, from_id: from, text: 'Hi, is Sunday open?', attachments: [], sent_at: new Date(Date.now() - ago) }],
});

const refusal = (code: string) => expect.objectContaining({ extensions: expect.objectContaining({ code }) });

/** Everything a refused send says beside its words; null when it went. */
const refusedWith = (accountId: unknown, recipient: string): Promise<Record<string, unknown> | null> =>
  startDirectMessage({ account_id: String(accountId), recipient, text: 'Hi' }, SENDER).then(
    () => null,
    (error: { extensions: Record<string, unknown> }) => error.extensions
  );

beforeEach(() => {
  resetSocialSettingsCache();
  for (const fn of [sendPageMessage, conversationWith, conversationNamed, socialCredentials, getRuntimeEnvValue]) m(fn).mockReset();
  m(socialCredentials).mockResolvedValue(CREDS);
  m(conversationWith).mockResolvedValue(null);
  m(conversationNamed).mockResolvedValue(null);
  m(getRuntimeEnvValue).mockResolvedValue('');
  m(sendPageMessage).mockResolvedValue({ external_id: 'mid.out', recipient_id: 'igsid-1' });
});

describe('recipientOf', () => {
  it('reads digits as the person’s scoped ID and anything else (or @anything) as a username', () => {
    expect(recipientOf(' 17841400000000001 ')).toEqual({ id: '17841400000000001' });
    expect(recipientOf('@asha.k')).toEqual({ username: 'asha.k' });
    expect(recipientOf('asha_k')).toEqual({ username: 'asha_k' });
    expect(recipientOf('@12345')).toEqual({ username: '12345' });
  });

  it('refuses what is neither: blank, a bare @, spaces, a pasted link', () => {
    for (const value of ['', '   ', '@', 'asha k', 'https://instagram.com/asha']) {
      expect(() => recipientOf(value)).toThrow(expect.objectContaining({ extensions: { code: 'BAD_USER_INPUT' } }));
    }
  });
});

describe('startDirectMessage', () => {
  it('finds a stored conversation by the person’s ID and sends through the usual checks, without asking Meta', async () => {
    const a = await account();
    const id = await conversationOn(String(a._id), HOUR, { participant: { external_id: '1784140001', username: 'asha.k' } });

    await expect(startDirectMessage({ account_id: String(a._id), recipient: '1784140001', text: '  See you Sunday!  ' }, SENDER)).resolves.toBe(id);
    expect(conversationWith).not.toHaveBeenCalled();
    expect(m(sendPageMessage).mock.calls[0][1]).toEqual({ id: '1784140001' });
    expect(m(sendPageMessage).mock.calls[0][2]).toEqual({ text: 'See you Sunday!', messaging_type: 'RESPONSE', tag: '' });
    expect(await SocialMessageModel.findOne({ conversation_id: id }).lean()).toMatchObject({ direction: 'OUT', status: 'SENT', sent_by_user_id: USER.id });
    expect(await SocialConversationModel.findById(id).lean()).toMatchObject({ status: 'REPLIED', reply_lock_at: null });
    expect(await MarketingRunModel.countDocuments({ workflow: 'INBOX_REPLY' })).toBe(1);
  });

  it('finds a stored conversation by @username whatever its case, and messages that person’s ID', async () => {
    const a = await account();
    const id = await conversationOn(String(a._id), HOUR);
    await expect(startDirectMessage({ account_id: String(a._id), recipient: '@asha.K', text: 'Hello' }, SENDER)).resolves.toBe(id);
    expect(m(sendPageMessage).mock.calls[0][1]).toEqual({ id: 'igsid-1' });
    expect(conversationWith).not.toHaveBeenCalled();
    expect(conversationNamed).not.toHaveBeenCalled();
  });

  it('reads an Instagram conversation only Meta knows yet by @username, stores it, then sends to that person’s ID', async () => {
    const a = await account();
    m(conversationNamed).mockResolvedValue(fetched('1784148888', HOUR));

    const id = await startDirectMessage({ account_id: String(a._id), recipient: '@Meera', text: 'Yes, two spots left' }, SENDER);

    const [handle, asked] = m(conversationNamed).mock.calls[0];
    expect(handle).toMatchObject({ access_token: 'plain-token', meta: { page_id: 'page-1' } });
    expect(asked).toBe('Meera');
    expect(conversationWith).not.toHaveBeenCalled();
    expect(await SocialConversationModel.findById(id).lean()).toMatchObject({ account_id: String(a._id), participant: { external_id: '1784148888', username: 'meera' } });
    expect(m(sendPageMessage).mock.calls[0][1]).toEqual({ id: '1784148888' });
  });

  it('finds a person stored under an older username by what Meta calls them now, without a second conversation', async () => {
    const a = await account();
    const id = await conversationOn(String(a._id), HOUR, { participant: { external_id: '1784148888', username: 'meera_old' } });
    m(conversationNamed).mockResolvedValue(fetched('1784148888', HOUR));
    await expect(startDirectMessage({ account_id: String(a._id), recipient: '@meera', text: 'Hello' }, SENDER)).resolves.toBe(id);
    expect(await SocialConversationModel.countDocuments()).toBe(1);
  });

  it('asks no network by username where that cannot be done: a Facebook Page looks in the Inbox only', async () => {
    const page = await account({ provider: 'FACEBOOK', platform: 'FACEBOOK', name: 'Duncit FB', scopes: ['pages_messaging'], meta: { login: 'FACEBOOK' } });
    await expect(startDirectMessage({ account_id: String(page._id), recipient: '@meera', text: 'Hi' }, SENDER)).rejects.toMatchObject({
      message:
        'Duncit FB can message only people who have written to it first. That is Facebook’s rule, and a public account is no exception. No conversation with this person was found in the Inbox.',
    });
    // Facebook has no page to open from a username.
    expect(await refusedWith(page._id, '@meera')).toEqual({ code: 'NO_CONVERSATION' });
    expect(conversationNamed).not.toHaveBeenCalled();
    expect(conversationWith).not.toHaveBeenCalled();
  });

  it('treats the dot in a username literally, not as “any character”', async () => {
    const a = await account();
    await conversationOn(String(a._id), HOUR, { participant: { external_id: 'igsid-2', username: 'ashaxk' } });
    await expect(startDirectMessage({ account_id: String(a._id), recipient: '@asha.k', text: 'Hello' }, SENDER)).rejects.toEqual(refusal('NO_CONVERSATION'));
    expect(sendPageMessage).not.toHaveBeenCalled();
  });

  it('reads a conversation only Meta knows yet, stores it like the sync does, then sends into it', async () => {
    const a = await account();
    m(conversationWith).mockResolvedValue(fetched('1784149999', HOUR));

    const id = await startDirectMessage({ account_id: String(a._id), recipient: '1784149999', text: 'Yes, two spots left' }, SENDER);

    const [handle, asked] = m(conversationWith).mock.calls[0];
    expect(handle).toMatchObject({ access_token: 'plain-token', meta: { page_id: 'page-1' } });
    expect(asked).toBe('1784149999');
    const stored = await SocialConversationModel.findById(id).lean();
    expect(stored).toMatchObject({ account_id: String(a._id), external_thread_id: 't-new', participant: { external_id: '1784149999', username: 'meera', name: 'Meera' } });
    const messages = await SocialMessageModel.find({ conversation_id: id }).sort({ sent_at: 1 }).lean();
    expect(messages.map((msg) => [msg.direction, msg.text])).toEqual([
      ['IN', 'Hi, is Sunday open?'],
      ['OUT', 'Yes, two spots left'],
    ]);
    expect(m(sendPageMessage).mock.calls[0][1]).toEqual({ id: '1784149999' });
  });

  it('refuses someone who never wrote — no stored conversation and none at Meta — saying whose rule it is and where it looked', async () => {
    const a = await account();
    const rule = 'Duncit IG can message only people who have written to it first. That is Instagram’s rule, and a public account is no exception.';
    await expect(startDirectMessage({ account_id: String(a._id), recipient: '1784140002', text: 'Hi' }, SENDER)).rejects.toMatchObject({
      extensions: { code: 'NO_CONVERSATION' },
      message: `${rule} No conversation with this person was found in the Inbox or on Instagram.`,
    });
    await expect(startDirectMessage({ account_id: String(a._id), recipient: '@nobody.here', text: 'Hi' }, SENDER)).rejects.toMatchObject({
      extensions: { code: 'NO_CONVERSATION' },
      message: `${rule} No conversation with this person was found in the Inbox or in its latest Instagram chats.`,
    });
    expect(conversationWith).toHaveBeenCalledTimes(1);
    expect(conversationNamed).toHaveBeenCalledTimes(1);
    expect(sendPageMessage).not.toHaveBeenCalled();
    expect(await SocialConversationModel.countDocuments()).toBe(0);
  });

  it('names the stranger’s own page to write to by hand when they were named by username, and none for a bare ID', async () => {
    const a = await account();
    expect(await refusedWith(a._id, '@nobody.here')).toEqual({ code: 'NO_CONVERSATION', profile_url: 'https://www.instagram.com/nobody.here/' });
    expect(await refusedWith(a._id, '1784140002')).toEqual({ code: 'NO_CONVERSATION' });
  });

  it('claims no such rule on X, which has none, and never looks there by username', async () => {
    const x = await account({ provider: 'X', platform: 'X', name: 'Duncit X', scopes: ['dm.read', 'dm.write'], meta: {} });
    await expect(startDirectMessage({ account_id: String(x._id), recipient: '@asha', text: 'Hi' }, SENDER)).rejects.toMatchObject({
      message: 'Duncit X can message only people who have written to it first. No conversation with this person was found in the Inbox.',
      extensions: { code: 'NO_CONVERSATION', profile_url: 'https://x.com/asha' },
    });
    expect(conversationNamed).not.toHaveBeenCalled();
  });

  it('uses only this account’s conversations: the same person on another account is not a way in', async () => {
    const a = await account();
    const other = await account({ name: '', handle: 'duncit_other' });
    await conversationOn(String(other._id), HOUR);
    m(conversationWith).mockResolvedValue(null);
    await expect(startDirectMessage({ account_id: String(a._id), recipient: '@asha.k', text: 'Hi' }, SENDER)).rejects.toEqual(refusal('NO_CONVERSATION'));
    await expect(startDirectMessage({ account_id: String(other._id), recipient: '@nobody', text: 'Hi' }, SENDER)).rejects.toThrow('duncit_other can message only people');
    const nameless = await account({ name: '', handle: '' });
    await expect(startDirectMessage({ account_id: String(nameless._id), recipient: '@nobody', text: 'Hi' }, SENDER)).rejects.toThrow('This account can message only people');
    expect(sendPageMessage).not.toHaveBeenCalled();
  });

  it('lets the window refusal through when the person last wrote too long ago, or only the account ever wrote', async () => {
    const a = await account();
    await conversationOn(String(a._id), 3 * 24 * HOUR);
    await expect(startDirectMessage({ account_id: String(a._id), recipient: '@asha.k', text: 'Sorry for the wait' }, SENDER)).rejects.toMatchObject({
      extensions: { code: 'WINDOW_CLOSED' },
      message: expect.stringContaining('within 24 hours'),
    });
    m(conversationWith).mockResolvedValue(fetched('1784140003', HOUR, String(a.external_id)));
    await expect(startDirectMessage({ account_id: String(a._id), recipient: '1784140003', text: 'Hi' }, SENDER)).rejects.toEqual(refusal('WINDOW_CLOSED'));
    expect(sendPageMessage).not.toHaveBeenCalled();
  });

  it('refuses a bad recipient or message before reading anything at Meta', async () => {
    const a = await account();
    const accountId = String(a._id);
    await expect(startDirectMessage({ account_id: accountId, recipient: 'not a handle', text: 'Hi' }, SENDER)).rejects.toEqual(refusal('BAD_USER_INPUT'));
    await expect(startDirectMessage({ account_id: accountId, recipient: '1784140004', text: '   ' }, SENDER)).rejects.toThrow('Write the message first.');
    await expect(startDirectMessage({ account_id: accountId, recipient: '1784140004', text: 'x'.repeat(1001) }, SENDER)).rejects.toThrow('at most 1000 characters');
    expect(conversationWith).not.toHaveBeenCalled();
    expect(sendPageMessage).not.toHaveBeenCalled();
  });

  it('refuses an account that cannot message: unknown, needing reconnecting, without the permission, without a Page, on another network', async () => {
    const send = (accountId: string) => startDirectMessage({ account_id: accountId, recipient: '1784140005', text: 'Hi' }, SENDER);
    await expect(send('nope')).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(send(new Types.ObjectId().toHexString())).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(send(String((await account({ status: 'EXPIRED' }))._id))).rejects.toThrow('needs reconnecting');
    await expect(send(String((await account({ scopes: ['instagram_basic'] }))._id))).rejects.toThrow('instagram_manage_messages');
    await expect(send(String((await account({ meta: { login: 'FACEBOOK', page_id: '' } }))._id))).rejects.toThrow('linked to a Facebook Page');
    await expect(send(String((await account({ provider: 'X', platform: 'X', meta: {} }))._id))).rejects.toEqual(refusal('NOT_CONFIGURED'));
    expect(conversationWith).not.toHaveBeenCalled();
    expect(sendPageMessage).not.toHaveBeenCalled();
  });

  it('says in plain words when Meta cannot be asked, and marks the account on a dead token', async () => {
    const a = await account();
    m(conversationWith).mockRejectedValue(new SocialApiError('Facebook', 400, 'Error validating access token', true, { code: 190 }));
    await expect(startDirectMessage({ account_id: String(a._id), recipient: '1784140006', text: 'Hi' }, SENDER)).rejects.toMatchObject({
      extensions: { code: 'LOOKUP_FAILED' },
      message: expect.stringContaining('Reconnect it in Social Accounts'),
    });
    expect((await SocialAccountModel.findById(a._id).lean())?.status).toBe('EXPIRED');
    expect(sendPageMessage).not.toHaveBeenCalled();
  });

  it('says so too when the list cannot be read by username, rather than that the person never wrote', async () => {
    const a = await account();
    m(conversationNamed).mockRejectedValue(new SocialApiError('Facebook', 500, 'Please retry later', false));
    await expect(startDirectMessage({ account_id: String(a._id), recipient: '@meera', text: 'Hi' }, SENDER)).rejects.toMatchObject({
      extensions: { code: 'LOOKUP_FAILED' },
      message: expect.stringContaining('Meta could not be asked for this conversation'),
    });
    expect(await SocialConversationModel.countDocuments()).toBe(0);
    expect(sendPageMessage).not.toHaveBeenCalled();
  });
});

describe('sendNewSocialMessage', () => {
  it('hands back the thread it went into, naming the person’s ID, and is refused to anyone outside the DM roles', async () => {
    const a = await account();
    await conversationOn(String(a._id), HOUR);
    const input = { account_id: String(a._id), recipient: '@asha.k', text: 'Hello' };

    const thread = await socialInboxResolvers.Mutation.sendNewSocialMessage(undefined, { input }, makeContext({ roles: ['MARKETING_EDITOR'] }));

    expect(thread.conversation.participant.external_id).toBe('igsid-1');
    expect(thread.messages.map((msg) => msg.text)).toEqual(['Hello']);
    await expect(socialInboxResolvers.Mutation.sendNewSocialMessage(undefined, { input }, makeContext({ roles: ['CLUB_ADMIN'] }))).rejects.toBeDefined();
    expect(sendPageMessage).toHaveBeenCalledTimes(1);
  });
});
