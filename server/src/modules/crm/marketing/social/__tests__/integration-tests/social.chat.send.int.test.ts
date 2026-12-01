/**
 * A chat carrying more than words, against a real database: files, places and
 * tracked links sent into a conversation, X's chats (no window, deletes), what
 * each network can carry, who opened a link, and the contacts people write in
 * a chat. The networks are faked at their messaging providers.
 */
jest.mock('@modules/crm/marketing/social/social.credentials', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.credentials'),
  socialCredentials: jest.fn(),
}));
jest.mock('@modules/crm/marketing/social/providers/meta.messaging', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/providers/meta.messaging'),
  sendPageMessage: jest.fn(),
}));
jest.mock('@modules/crm/marketing/social/providers/x.messaging', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/providers/x.messaging'),
  sendXMessage: jest.fn(),
  deleteXMessage: jest.fn(),
  recentXConversations: jest.fn(),
}));
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));

import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { UserModel } from '@modules/access/user/user.model';
import { ShortLinkModel } from '../../../shortLink.model';
import { ShortLinkClickModel } from '../../../shortLinkClick.model';
import { shortLinkClickService } from '../../../shortLinkClick.service';
import { SocialApiError } from '../../providers/http';
import { sendPageMessage } from '../../providers/meta.messaging';
import { deleteXMessage, recentXConversations, sendXMessage } from '../../providers/x.messaging';
import { contactsIn, migrateChatContacts } from '../../social.chat.contacts';
import { chatChannels } from '../../social.chat.channels';
import { trackLinks } from '../../social.chat.links';
import { socialChatResolvers } from '../../social.chat.resolver';
import { SocialConversationModel, SocialMessageModel, type SocialConversationDoc } from '../../social.conversation.model';
import { conversationThread } from '../../social.conversations';
import { socialCredentials } from '../../social.credentials';
import { recordDm } from '../../social.dm.ingest';
import { deleteSentMessage, sendChatMessage } from '../../social.dm.send';
import { syncConversations } from '../../social.dm.sync';
import { SocialAccountModel } from '../../social.model';
import { SocialSettingsModel, loadSocialSettings, resetSocialSettingsCache, saveSocialSettings, SOCIAL_SETTINGS_DEFAULTS } from '../../social.settings';

// The first send loads the whole send path; on a busy runner that alone can pass the default five seconds.
jest.setTimeout(30_000);

const m = (fn: unknown) => fn as jest.Mock;
const CREDS = { clientId: 'app', clientSecret: 's', redirectUri: 'https://api/cb', version: 'v23.0', configId: '' };
const HOUR = 3_600_000;
const USER = { id: new Types.ObjectId().toHexString(), email: 'dee@duncit.com' };
const CDN = 'https://ik.imagekit.io/duncit/chats';
const editor = makeContext({ roles: ['MARKETING_EDITOR'] });
const manager = makeContext({ roles: ['MARKETING_MANAGER'] });
const refusal = (code: string) => expect.objectContaining({ extensions: expect.objectContaining({ code }) });

const account = (over: Record<string, unknown> = {}) =>
  SocialAccountModel.create({
    provider: 'INSTAGRAM',
    platform: 'INSTAGRAM',
    external_id: new Types.ObjectId().toHexString(),
    name: 'Duncit IG',
    access_token: 'tok',
    scopes: ['instagram_manage_messages'],
    meta: { login: 'FACEBOOK', page_id: 'page-1' },
    ...over,
  });
const xAccount = (over: Record<string, unknown> = {}) => account({ provider: 'X', platform: 'X', name: 'Duncit X', scopes: ['dm.read', 'dm.write'], meta: {}, ...over });

async function chat(accountId: unknown, over: Record<string, unknown> = {}): Promise<string> {
  const doc = await SocialConversationModel.create({
    account_id: String(accountId),
    platform: 'INSTAGRAM',
    participant: { external_id: 'person-1', username: 'asha.k' },
    last_inbound_at: new Date(Date.now() - HOUR),
    ...over,
  });
  return String(doc._id);
}

const stored = (id: string) => SocialMessageModel.find({ conversation_id: id }).sort({ _id: 1 }).lean();

beforeEach(() => {
  resetSocialSettingsCache();
  for (const fn of [sendPageMessage, sendXMessage, deleteXMessage, recentXConversations, socialCredentials]) m(fn).mockReset();
  m(socialCredentials).mockResolvedValue(CREDS);
  let sent = 0;
  for (const fn of [sendPageMessage, sendXMessage]) m(fn).mockImplementation(async () => ({ external_id: `out-${(sent += 1)}`, recipient_id: 'person-1' }));
});

describe('sendChatMessage', () => {
  it('sends the file, then the words with their link tracked, then the place, each its own message', async () => {
    const id = await chat((await account())._id);
    const thread = await socialChatResolvers.Mutation.sendSocialChatMessage(
      undefined,
      {
        input: {
          conversation_id: id,
          text: ' Book at https://duncit.com/pods. ',
          attachment: { kind: 'FILE', url: `${CDN}/menu.pdf`, name: ' menu.pdf ' },
          location: { latitude: 12.97, longitude: 77.59, label: ' Cubbon Park ' },
        },
      },
      editor
    );
    const [file, words, place] = m(sendPageMessage).mock.calls.map((call) => call[2]);
    expect(file).toEqual({ text: '', attachment: { type: 'file', url: `${CDN}/menu.pdf` }, messaging_type: 'RESPONSE', tag: '' });
    const links = await ShortLinkModel.find({}).sort({ _id: 1 }).lean();
    expect(links.map((link) => [link.source, link.medium, link.label, link.is_external])).toEqual([
      ['INSTAGRAM', 'MESSAGING', 'INSTAGRAM DM · asha.k', false],
      ['INSTAGRAM', 'MESSAGING', 'INSTAGRAM DM · asha.k', true],
    ]);
    expect(words).toEqual({ text: `Book at https://duncit.com/${links[0].code}.`, messaging_type: 'RESPONSE', tag: '' });
    expect(place.text).toBe(`Cubbon Park\nhttps://duncit.com/${links[1].code}`);
    expect(links[1].destination_url).toBe('https://www.google.com/maps/search/?api=1&query=12.97,77.59');

    expect(thread.messages.map((message) => [message.text, message.attachments, message.location, message.links.map((link) => [link.url, link.short_url, link.clicks])])).toEqual([
      ['', [{ type: 'file', url: `${CDN}/menu.pdf`, name: 'menu.pdf' }], null, []],
      [words.text, [], null, [['https://duncit.com/pods', `https://duncit.com/${links[0].code}`, 0]]],
      [place.text, [], { latitude: 12.97, longitude: 77.59, label: 'Cubbon Park' }, [[links[1].destination_url, `https://duncit.com/${links[1].code}`, 0]]],
    ]);
    expect(thread.conversation).toMatchObject({ status: 'REPLIED', last_message_text: expect.stringContaining('Cubbon Park') });
  });

  it('stops at the first part the network refuses, keeping it as failed', async () => {
    const id = await chat((await account())._id);
    m(sendPageMessage).mockRejectedValueOnce(new SocialApiError('Facebook', 400, 'too big', false, { code: 100 }));
    await expect(sendChatMessage(id, { text: 'Hi', attachment: { kind: 'IMAGE', url: `${CDN}/a.png` } }, { user: USER })).rejects.toEqual(refusal('SEND_FAILED'));
    expect(sendPageMessage).toHaveBeenCalledTimes(1);
    expect(await stored(id)).toEqual([expect.objectContaining({ status: 'FAILED', attachments: [{ type: 'image', url: `${CDN}/a.png`, name: '' }] })]);
    expect((await SocialConversationModel.findById(id).lean())?.reply_lock_at).toBeNull();
  });

  it('sends a place without a name, and refuses a file the network does not take before anything goes', async () => {
    const id = await chat((await account())._id);
    await sendChatMessage(id, { location: { latitude: 1, longitude: 2 } }, { user: USER });
    expect(m(sendPageMessage).mock.calls[0][2].text).toMatch(/^https:\/\/duncit\.com\/\w{8}$/);
    await expect(sendChatMessage(id, { attachment: { kind: 'FILE', url: `${CDN}/a.zip` } }, { user: USER })).rejects.toEqual(refusal('BAD_USER_INPUT'));
    expect(sendPageMessage).toHaveBeenCalledTimes(1);
  });

  it('keeps the words as typed when the short link would make them too long', async () => {
    const id = await chat((await account())._id);
    const text = `${'x'.repeat(985)} https://a.in`;
    await sendChatMessage(id, { text }, { user: USER });
    expect(m(sendPageMessage).mock.calls[0][2].text).toBe(text);
    expect((await stored(id))[0].links).toEqual([]);
  });

  it('is refused to anyone outside Marketing', async () => {
    const input = { conversation_id: await chat((await account())._id), text: 'Hi' };
    await expect(socialChatResolvers.Mutation.sendSocialChatMessage(undefined, { input }, makeContext({ roles: ['CRM_MANAGER'] }))).rejects.toEqual(refusal('FORBIDDEN'));
    expect(sendPageMessage).not.toHaveBeenCalled();
  });
});

describe('trackLinks', () => {
  const conversation = async (over: Record<string, unknown> = {}) => {
    const id = await chat((await account())._id, over);
    return (await SocialConversationModel.findById(id).lean<SocialConversationDoc>()) as SocialConversationDoc;
  };

  it('makes one link per address in a conversation, and never shortens a short link', async () => {
    const own = await conversation();
    const first = await trackLinks('https://duncit.com/a and https://duncit.com/a/b', own, null);
    expect(first.links.map((link) => link.url)).toEqual(['https://duncit.com/a/b', 'https://duncit.com/a']);
    expect(first.text).toBe(`${first.links[1].short_url} and ${first.links[0].short_url}`);
    await SocialMessageModel.create({ conversation_id: String(own._id), account_id: own.account_id, direction: 'OUT', text: first.text, links: first.links, sent_at: new Date(), status: 'SENT' });
    const again = await trackLinks(`https://duncit.com/a ${first.links[0].short_url}`, own, null);
    expect(again.links).toEqual([first.links[1]]);
    expect(again.text).toBe(`${first.links[1].short_url} ${first.links[0].short_url}`);
    expect(await ShortLinkModel.countDocuments()).toBe(2);
  });

  it('names the link by what is known of the person, and by a network without its own source', async () => {
    await trackLinks('https://duncit.com/x', await conversation({ platform: 'X', participant: { external_id: 'p-x', name: 'Ravi K' } }), null);
    await trackLinks('https://duncit.com/y', await conversation({ platform: 'THREADS', participant: { external_id: 'p-t' } }), null);
    const links = await ShortLinkModel.find({}).sort({ _id: 1 }).lean();
    expect(links.map((link) => [link.source, link.label])).toEqual([['X_TWITTER', 'X DM · Ravi K'], ['DIRECT_LINK_SHARE', 'THREADS DM · p-t']]);
  });

  it('sends an address Short Links refuses as it was typed', async () => {
    const text = 'http://plain.example/page and no more';
    await expect(trackLinks(text, await conversation(), null)).resolves.toEqual({ text, links: [] });
  });

  it('leaves words without a link alone', async () => {
    await expect(trackLinks('Hello', await conversation(), null)).resolves.toEqual({ text: 'Hello', links: [] });
  });
});

describe('link insights', () => {
  it('counts each link’s opens on the bubble, and says who opened it', async () => {
    const id = await chat((await account())._id);
    await sendChatMessage(id, { text: 'https://duncit.com/pods' }, { user: USER });
    const [message] = await stored(id);
    const { short_link_id: linkId } = message.links[0];
    const at = new Date('2026-11-29T10:00:00.000Z');
    await ShortLinkModel.updateOne({ _id: linkId }, { $set: { click_count: 2, last_clicked_at: at } });
    await ShortLinkClickModel.createIndexes();
    for (const clickId of ['c1', 'c2']) await shortLinkClickService.record({ clickId, code: 'abc', shortLinkId: linkId, at });

    expect((await conversationThread(id)).messages[0].links[0]).toMatchObject({ clicks: 2, last_clicked_at: at.toISOString() });
    const insights = await socialChatResolvers.Query.socialChatLinkInsights(undefined, { message_id: String(message._id) }, editor);
    expect(insights).toEqual([{ link: expect.objectContaining({ id: linkId, url: 'https://duncit.com/pods', clicks: 2, last_clicked_at: at.toISOString() }), stats: expect.objectContaining({ total_clicks: 2 }) }]);

    // A link deleted from Short Links keeps its place in the chat, with nothing to count.
    await ShortLinkModel.deleteOne({ _id: linkId });
    const gone = await socialChatResolvers.Query.socialChatLinkInsights(undefined, { message_id: String(message._id) }, editor);
    expect(gone[0].link).toMatchObject({ clicks: 0, last_clicked_at: null });
    expect((await conversationThread(id)).messages[0].links[0]).toMatchObject({ clicks: 0, last_clicked_at: null });
  });

  it('refuses an unknown message and a person outside Marketing', async () => {
    const ask = (id: string) => socialChatResolvers.Query.socialChatLinkInsights(undefined, { message_id: id }, editor);
    await expect(ask('nope')).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(ask(new Types.ObjectId().toHexString())).rejects.toEqual(refusal('NOT_FOUND'));
    expect(() => socialChatResolvers.Query.socialChatLinkInsights(undefined, { message_id: 'x' }, makeContext({ roles: ['USER'] }))).toThrow();
  });

  it('is empty for a message without links', async () => {
    const id = await chat((await account())._id);
    const inbound = await SocialMessageModel.create({ conversation_id: id, account_id: 'a', direction: 'IN', text: 'hi', sent_at: new Date(), status: 'RECEIVED' });
    await expect(socialChatResolvers.Query.socialChatLinkInsights(undefined, { message_id: String(inbound._id) }, manager)).resolves.toEqual([]);
  });
});

describe('link clicks', () => {
  async function sentLink() {
    const id = await chat((await account())._id);
    await sendChatMessage(id, { text: 'https://duncit.com/pods' }, { user: USER });
    const [message] = await stored(id);
    return { messageId: String(message._id), linkId: message.links[0].short_link_id };
  }
  const click = (linkId: string, clickId: string, minute: number, over: Record<string, unknown> = {}) =>
    ShortLinkClickModel.create({
      click_id: clickId,
      code: 'abc',
      short_link_id: linkId,
      clicked_at: new Date(Date.UTC(2026, 10, 29, 10, minute)),
      platform: 'Instagram',
      device_type: 'MOBILE',
      os: 'Android',
      browser: 'Chrome',
      ...over,
    });
  const ask = (messageId: string, linkId: string, query?: Record<string, unknown>, ctx = editor) =>
    socialChatResolvers.Query.socialChatLinkClicks(undefined, { message_id: messageId, link_id: linkId, query }, ctx);

  it('say who opened the link, when and how many times, newest first, and name nobody who did not allow it', async () => {
    const { messageId, linkId } = await sentLink();
    const asha = await UserModel.create({ auth: { email: 'asha.clicks@x.com' }, profile: { first_name: 'Asha', last_name: 'K' }, metadata: { status: 'ACTIVE', role_keys: ['USER'] } });
    const gone = new Types.ObjectId();
    await click(linkId, 'c1', 1, { ip_hash: 'h1' });
    await click(linkId, 'c2', 2, { ip_hash: 'h1', user_id: asha._id });
    await click(linkId, 'c3', 3, { ip_hash: 'h1' });
    await click(linkId, 'c4', 4, { consent_signal: 'NO_CONSENT' });
    await click(linkId, 'c5', 5, { user_id: gone });
    await click(new Types.ObjectId().toHexString(), 'other', 6, { ip_hash: 'h1' });

    const page = await ask(messageId, linkId);
    expect(page.total).toBe(5);
    expect(page.rows.map((row) => [row.click_id, row.visitor_name, row.visitor_no, row.visitor_clicks])).toEqual([
      ['c5', null, 3, 1],
      ['c4', null, null, null],
      ['c3', null, 1, 2],
      ['c2', 'Asha K', 2, 1],
      ['c1', null, 1, 2],
    ]);
    expect(page.rows[0]).toMatchObject({ clicked_at: '2026-11-29T10:05:00.000Z', platform: 'Instagram', device_type: 'MOBILE' });
    // A member's name is all that leaves: no email, no address hash.
    expect(JSON.stringify(page)).not.toMatch(/asha\.clicks|ip_hash|h1/);
  });

  it('count a visitor over every click, not only the page shown', async () => {
    const { messageId, linkId } = await sentLink();
    for (const [index, clickId] of ['c1', 'c2', 'c3'].entries()) await click(linkId, clickId, index, { ip_hash: 'h1' });
    const page = await ask(messageId, linkId, { page: 2, page_size: 1 });
    expect(page).toMatchObject({ total: 3, page: 2, page_size: 1, rows: [{ click_id: 'c2', visitor_no: 1, visitor_clicks: 3 }] });
  });

  it('are none for a link nobody opened', async () => {
    const { messageId, linkId } = await sentLink();
    await expect(ask(messageId, linkId)).resolves.toMatchObject({ rows: [], total: 0 });
  });

  it('are refused for a link the message does not carry, an unknown message, and a person outside Marketing', async () => {
    const { messageId, linkId } = await sentLink();
    await expect(ask(messageId, new Types.ObjectId().toHexString())).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(ask('nope', linkId)).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(ask(new Types.ObjectId().toHexString(), linkId)).rejects.toEqual(refusal('NOT_FOUND'));
    expect(() => ask(messageId, linkId, undefined, makeContext({ roles: ['USER'] }))).toThrow();
  });
});

describe('X chats', () => {
  it('have no window: a reply goes however long ago the person wrote', async () => {
    const id = await chat((await xAccount())._id, { platform: 'X', last_inbound_at: null });
    await sendChatMessage(id, { text: 'Hello' }, { user: USER });
    expect(m(sendXMessage).mock.calls[0].slice(1)).toEqual(['person-1', { text: 'Hello', messaging_type: 'RESPONSE', tag: '' }]);
    expect((await conversationThread(id)).conversation).toMatchObject({ window_state: 'OPEN', window_closes_at: null });
  });

  it('arrive with the sync, which is skipped without the permission', async () => {
    const a = await xAccount();
    m(recentXConversations).mockResolvedValue([
      { external_thread_id: '7-42', participant: { id: '7', username: 'ravi', name: 'Ravi' }, messages: [{ external_id: 'e1', from_id: '7', text: 'Hi', attachments: [], sent_at: new Date() }] },
    ]);
    const handle = { provider: 'X' as const, platform: 'X' as const, external_id: a.external_id, handle: 'duncit', access_token: 't', refresh_token: '', meta: {} };
    await expect(syncConversations({ _id: a._id, platform: 'X', scopes: ['dm.read', 'dm.write'] }, handle, CREDS)).resolves.toBe(1);
    await expect(syncConversations({ _id: a._id, platform: 'X', scopes: ['tweet.read'] }, handle, CREDS)).resolves.toBe(0);
    expect(await SocialConversationModel.findOne({ platform: 'X' }).lean()).toMatchObject({ participant: { external_id: '7', username: 'ravi' }, unread_count: 1 });
  });

  it('lose a deleted message’s words but not its row', async () => {
    const id = await chat((await xAccount())._id, { platform: 'X' });
    await sendChatMessage(id, { text: 'Oops https://duncit.com/a' }, { user: USER });
    const [message] = await stored(id);
    const thread = await socialChatResolvers.Mutation.deleteSocialMessage(undefined, { id: String(message._id) }, manager);
    expect(m(deleteXMessage).mock.calls[0][1]).toBe('out-1');
    expect(thread.messages[0]).toMatchObject({ text: '', links: [], attachments: [], location: null, can_delete: false, deleted_at: expect.any(String) });
    expect((await stored(id))[0]).toMatchObject({ text: expect.stringContaining('Oops'), deleted_by: manager.user?.id });
    // Gone once: it cannot be deleted again.
    await expect(deleteSentMessage(String(message._id), USER)).rejects.toEqual(refusal('NOT_SUPPORTED'));
  });

  it('keep a message X would not delete, saying why', async () => {
    const id = await chat((await xAccount())._id, { platform: 'X' });
    await sendChatMessage(id, { text: 'Stay' }, { user: USER });
    const [message] = await stored(id);
    m(deleteXMessage).mockRejectedValue(new SocialApiError('X', 403, 'not yours', false));
    await expect(deleteSentMessage(String(message._id), USER)).rejects.toEqual(refusal('DELETE_FAILED'));
    expect((await stored(id))[0].deleted_at).toBeNull();
  });

  it('refuse a delete of an unknown message, one whose chat is gone, one on another network, and by an editor', async () => {
    await expect(deleteSentMessage('nope', USER)).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(deleteSentMessage(new Types.ObjectId().toHexString(), USER)).rejects.toEqual(refusal('NOT_FOUND'));
    const orphan = await SocialMessageModel.create({ conversation_id: new Types.ObjectId().toHexString(), account_id: 'a', direction: 'OUT', text: 'x', sent_at: new Date(), status: 'SENT', external_id: 'o-1' });
    await expect(deleteSentMessage(String(orphan._id), USER)).rejects.toEqual(refusal('NOT_FOUND'));
    const id = await chat((await account())._id);
    await sendChatMessage(id, { text: 'Hi' }, { user: USER });
    const [message] = await stored(id);
    await expect(deleteSentMessage(String(message._id), USER)).rejects.toThrow('INSTAGRAM does not let this message be deleted');
    await expect(socialChatResolvers.Mutation.deleteSocialMessage(undefined, { id: String(message._id) }, editor)).rejects.toEqual(refusal('FORBIDDEN'));
    expect(deleteXMessage).not.toHaveBeenCalled();
  });
});

describe('chatChannels', () => {
  it('lists every network: supported or not, enabled only with an account that may message, and what its chat carries', async () => {
    const ig = await account({ name: '', handle: 'duncit' });
    await account({ name: 'Old IG', status: 'EXPIRED' });
    await account({ provider: 'FACEBOOK', platform: 'FACEBOOK', name: 'Page', scopes: [], meta: { login: 'FACEBOOK' } });
    await account({ provider: 'LINKEDIN', platform: 'LINKEDIN', name: 'Duncit LI', scopes: ['w_organization_social'] });
    await chat(ig._id, { unread_count: 2 });
    await chat(ig._id, { participant: { external_id: 'p2' }, status: 'DONE' });

    const channels = await socialChatResolvers.Query.socialChatChannels(undefined, undefined, editor);
    const of = (platform: string) => channels.find((channel) => channel.platform === platform);
    expect(channels.map((channel) => [channel.platform, channel.supported, channel.enabled])).toEqual([
      ['INSTAGRAM', true, true],
      ['FACEBOOK', true, false],
      ['THREADS', false, false],
      ['YOUTUBE', false, false],
      ['LINKEDIN', false, false],
      ['X', true, false],
    ]);
    expect(of('INSTAGRAM')).toMatchObject({ unread: 1, open: 1, max_length: 1000, windowed: true, can_delete: false, can_edit: false });
    expect(of('INSTAGRAM')?.accounts.map((one) => [one.name, one.ready, one.missing_permission])).toEqual([['duncit', true, null], ['Old IG', false, null]]);
    expect(of('FACEBOOK')?.accounts[0]).toMatchObject({ ready: false, missing_permission: 'pages_messaging' });
    expect(of('LINKEDIN')).toMatchObject({ accounts: [expect.objectContaining({ ready: false })], attachments: [], max_length: 0, windowed: false });
    expect(of('X')).toMatchObject({ windowed: false, can_delete: true, max_length: 10_000, unread: 0 });
    expect(of('X')?.attachments.map((rule) => rule.kind)).toEqual(['IMAGE', 'VIDEO']);
  });

  it('is refused to anyone outside Marketing', () => {
    expect(() => socialChatResolvers.Query.socialChatChannels(undefined, undefined, makeContext({ roles: ['CLUB_ADMIN'] }))).toThrow();
  });

  it('names an account with neither name nor handle as blank', async () => {
    await account({ name: '', handle: '' });
    expect((await chatChannels())[0].accounts[0].name).toBe('');
  });
});

describe('chats stored before these fields existed', () => {
  it('still open, with nothing in place of what they lack', async () => {
    const id = await chat((await account())._id);
    const old = await SocialMessageModel.create({ conversation_id: id, account_id: 'a', direction: 'IN', text: 'Hi', sent_at: new Date(), status: 'RECEIVED' });
    await SocialConversationModel.collection.updateOne({ _id: new Types.ObjectId(id) }, { $unset: { chat_score: 1, chat_label: 1, chat_score_reason: 1, chat_scored_at: 1 } });
    await SocialMessageModel.collection.updateOne({ _id: old._id }, { $set: { attachments: [{ type: 'image', url: 'https://cdn/a.png' }, {}] }, $unset: { text: 1, links: 1, location: 1, deleted_at: 1, error: 1, tag: 1, sent_by_name: 1 } });
    const bare = await SocialMessageModel.create({ conversation_id: id, account_id: 'a', direction: 'IN', text: 'Hi', sent_at: new Date(Date.now() + 1), status: 'RECEIVED' });
    await SocialMessageModel.collection.updateOne({ _id: bare._id }, { $set: { location: { latitude: 1, longitude: 2 } }, $unset: { attachments: 1 } });
    const thread = await conversationThread(id);
    expect(thread.conversation).toMatchObject({ chat_score: null, chat_label: null, chat_score_reason: '', chat_scored_at: null });
    expect(thread.messages[0]).toMatchObject({
      text: '',
      attachments: [{ type: 'image', url: 'https://cdn/a.png', name: '' }, { type: '', url: '', name: '' }],
      links: [],
      location: null,
      deleted_at: null,
      error: '',
      tag: '',
      sent_by_name: '',
    });
    expect(thread.messages[1]).toMatchObject({ attachments: [], location: { latitude: 1, longitude: 2, label: '' } });
    await expect(socialChatResolvers.Query.socialChatLinkInsights(undefined, { message_id: String(old._id) }, editor)).resolves.toEqual([]);
  });
});

describe('contacts in a chat', () => {
  const inbound = (accountId: string, text: string, mid: string) =>
    recordDm({ account_id: accountId, platform: 'INSTAGRAM', participant_id: 'p-9', direction: 'IN', external_id: mid, text, sent_at: new Date() });

  it('are kept on the conversation once each, from the person’s own messages only', async () => {
    const id = String((await account())._id);
    const { conversation_id: chatId } = await inbound(id, 'I am on 98765 43210', 'm1');
    await inbound(id, 'or asha@duncit.com, 9876543210', 'm2');
    await recordDm({ account_id: id, platform: 'INSTAGRAM', participant_id: 'p-9', direction: 'OUT', external_id: 'm3', text: 'Ours is 9111111111', sent_at: new Date() });
    expect(await SocialConversationModel.findById(chatId).lean()).toMatchObject({ contact_phones: ['9876543210'], contact_emails: ['asha@duncit.com'] });
  });

  it('are read out of older chats once', async () => {
    const id = await chat((await account())._id);
    const plain = await chat((await account())._id, { participant: { external_id: 'p-2' } });
    await SocialMessageModel.create({ conversation_id: id, account_id: 'a', direction: 'IN', text: 'mail ravi@duncit.com', sent_at: new Date(), status: 'RECEIVED' });
    await SocialConversationModel.collection.updateMany({}, { $unset: { contact_phones: 1, contact_emails: 1 } });
    await expect(migrateChatContacts()).resolves.toBe(2);
    expect(await SocialConversationModel.findById(id).lean()).toMatchObject({ contact_emails: ['ravi@duncit.com'], contact_phones: [] });
    expect(await SocialConversationModel.findById(plain).lean()).toMatchObject({ contact_emails: [], contact_phones: [] });
    await expect(migrateChatContacts()).resolves.toBe(0);
    expect(contactsIn('')).toEqual({ emails: [], phones: [] });
  });
});

describe('x_direct_messages', () => {
  it('is off until a manager turns it on, and an older client leaves it as saved', async () => {
    expect((await loadSocialSettings()).x_direct_messages).toBe(false);
    const { x_direct_messages: _off, ...older } = SOCIAL_SETTINGS_DEFAULTS;
    expect((await saveSocialSettings({ ...older, x_direct_messages: true }, 'u')).x_direct_messages).toBe(true);
    expect((await saveSocialSettings(older, 'u')).x_direct_messages).toBe(true);
    expect((await saveSocialSettings({ ...older, x_direct_messages: null }, 'u')).x_direct_messages).toBe(true);
    expect((await saveSocialSettings({ ...older, x_direct_messages: false }, 'u')).x_direct_messages).toBe(false);
    expect(await SocialSettingsModel.countDocuments()).toBe(1);
  });
});
