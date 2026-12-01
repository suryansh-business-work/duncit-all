/**
 * The Marketing portal's bell against a real database: each kind of event read
 * from where it is kept, who is told of which, what is new to each person, and
 * their own sound and choice of kinds.
 */
import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { logs } from '@observability/log';
import { AdRequestModel } from '@modules/ads/ads.model';
import { MarketingSocialCampaignModel } from '../../../campaigns/social/socialCampaign.model';
import { MarketingRunModel } from '../../../runs/marketingRun.model';
import { SocialConversationModel, SocialMessageModel } from '../../../social/social.conversation.model';
import { SocialAccountModel, SocialCommentModel } from '../../../social/social.model';
import { SocialScheduledPostModel } from '../../../social/social.publish.model';
import { MarketingAlertPrefsModel, alertPrefs, markSeen, saveAlertPrefs } from '../../alert.prefs';
import { marketingAlertResolvers } from '../../alert.resolver';
import * as sources from '../../alert.sources';
import { alertsFor, resetAlertCache } from '../../alert.service';
import type { AlertKind } from '../../alert.types';

// The first read builds every index it needs; on a busy runner that alone can pass the default five seconds.
jest.setTimeout(30_000);

const HOUR = 3_600_000;
const NOW = new Date('2026-12-01T12:00:00Z');
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * HOUR);
const manager = { id: new Types.ObjectId().toHexString(), manager: true };
const editor = { id: new Types.ObjectId().toHexString(), manager: false };

/** Written with the time it reached us, which mongoose would otherwise set itself. */
const insert = async (model: { collection: { insertOne: (doc: never) => Promise<{ insertedId: unknown }> } }, doc: Record<string, unknown>) =>
  String((await model.collection.insertOne(doc as never)).insertedId);

const account = (over: Record<string, unknown> = {}) =>
  insert(SocialAccountModel, { provider: 'INSTAGRAM', platform: 'INSTAGRAM', external_id: 'ig-1', name: 'Duncit IG', handle: 'duncit._', ...over });
const conversation = (accountId: string, over: Record<string, unknown> = {}) =>
  insert(SocialConversationModel, { account_id: accountId, platform: 'INSTAGRAM', participant: { external_id: 'p1', username: 'asha.r', name: 'Asha' }, ...over });
const message = (conversationId: string, accountId: string, over: Record<string, unknown> = {}) =>
  insert(SocialMessageModel, { conversation_id: conversationId, account_id: accountId, direction: 'IN', text: 'Is Sunday open?', sent_at: hoursAgo(1), created_at: hoursAgo(1), status: 'RECEIVED', ...over });
const comment = (accountId: string, over: Record<string, unknown> = {}) =>
  insert(SocialCommentModel, { account_id: accountId, post_id: 'p', platform: 'INSTAGRAM', external_id: new Types.ObjectId().toHexString(), author_id: 'u9', author_name: '', author_handle: 'ravi', text: 'Love it', published_at: hoursAgo(2), created_at: hoursAgo(2), ...over });

const read = async (user = manager, limit?: number) => {
  resetAlertCache();
  return alertsFor(user, limit, NOW);
};
const kinds = async (user = manager) => (await read(user)).items.map(({ kind }) => kind);
const only = async (kind: AlertKind) => (await read()).items.filter((item) => item.kind === kind);

beforeEach(resetAlertCache);
afterEach(() => jest.restoreAllMocks());

describe('a message', () => {
  it('names the person, the account and the chat, newest first', async () => {
    const acc = await account();
    const chat = await conversation(acc);
    const first = await message(chat, acc, { text: 'x'.repeat(300), created_at: hoursAgo(3), sent_at: hoursAgo(3) });
    const second = await message(chat, acc);
    const found = await only('DM');
    expect(found.map(({ id }) => id)).toEqual([`DM:${second}`, `DM:${first}`]);
    expect(found[0]).toMatchObject({ ref_id: chat, platform: 'INSTAGRAM', account_name: 'Duncit IG', who: 'Asha', text: 'Is Sunday open?', at: hoursAgo(1).toISOString(), unread: true });
    expect(found[1].text).toHaveLength(200);
  });

  it('is news only when the person wrote it, lately, and it was not read back from an account’s history', async () => {
    const acc = await account();
    const chat = await conversation(acc, { participant: { external_id: 'p1', username: 'asha.r' } });
    await message(chat, acc, { direction: 'OUT' });
    await message(chat, acc, { sent_at: hoursAgo(30), created_at: hoursAgo(1) });
    await message(chat, acc, { sent_at: hoursAgo(8 * 24), created_at: hoursAgo(8 * 24) });
    expect(await only('DM')).toEqual([]);
    await message(chat, acc, { text: '' });
    expect((await only('DM'))[0]).toMatchObject({ who: 'asha.r', text: '' });
  });

  it('is still told of when its chat and account are gone', async () => {
    await message(new Types.ObjectId().toHexString(), new Types.ObjectId().toHexString());
    expect((await only('DM'))[0]).toMatchObject({ who: '', account_name: '', platform: null });
  });
});

describe('a comment', () => {
  it('is news from anyone but the account itself', async () => {
    const acc = await account();
    const theirs = await comment(acc);
    await comment(acc, { author_id: 'ig-1' });
    await comment(acc, { author_id: '', author_handle: 'Duncit._' });
    await comment(acc, { published_at: hoursAgo(72) });
    expect(await only('COMMENT')).toEqual([expect.objectContaining({ ref_id: theirs, who: 'ravi', text: 'Love it', account_name: 'Duncit IG' })]);
  });

  it('with no name and no account we know is told of without them', async () => {
    await comment(new Types.ObjectId().toHexString(), { author_id: '', author_handle: '' });
    expect(await only('COMMENT')).toEqual([expect.objectContaining({ who: '', account_name: '' })]);
  });
});

describe('the rest of what happens', () => {
  it('tells when the AI stopped answering a chat, and why', async () => {
    const acc = await account();
    const chat = await conversation(acc, { ai_reply: { paused_at: hoursAgo(1), pause_reason: 'HUMAN_ASKED' } });
    await conversation(new Types.ObjectId().toHexString(), { ai_reply: { paused_at: hoursAgo(2), pause_reason: null } });
    const found = await only('AI_HANDOVER');
    expect(found[0]).toMatchObject({ ref_id: chat, text: 'HUMAN_ASKED', who: 'Asha', account_name: 'Duncit IG' });
    expect(found[1]).toMatchObject({ text: '', account_name: '' });
  });

  it('tells managers, and nobody else, what waits for their yes', async () => {
    const run = await insert(MarketingRunModel, { name: 'Publish: Diwali', status: 'AWAITING_APPROVAL', created_at: hoursAgo(1) });
    const ad = await insert(AdRequestModel, { trace_id: 'ad1', status: 'PENDING', brand_name: 'Acme', ad_title: 'Sale', created_at: hoursAgo(2) });
    await insert(AdRequestModel, { trace_id: 'ad2', status: 'PENDING', brand_name: null, ad_title: 'Slot', created_at: hoursAgo(3) });
    await insert(AdRequestModel, { trace_id: 'ad3', status: 'APPROVED', ad_title: 'Done', created_at: hoursAgo(1) });
    await insert(MarketingRunModel, { name: 'Done', status: 'COMPLETED', created_at: hoursAgo(1) });
    expect(await only('APPROVAL')).toEqual([expect.objectContaining({ ref_id: run, text: 'Publish: Diwali' })]);
    expect(await only('AD_REQUEST')).toEqual([expect.objectContaining({ ref_id: ad, who: 'Acme', text: 'Sale' }), expect.objectContaining({ who: '', text: 'Slot' })]);
    expect(await kinds(editor)).toEqual([]);
  });

  it('tells of posts that failed, went out or were deleted on their network', async () => {
    const failed = await insert(SocialScheduledPostModel, { text: 'Failed one', status: 'PARTIAL', targets: [{ platform: 'X' }], updated_at: hoursAgo(1) });
    const out = await insert(SocialScheduledPostModel, { text: 'Out', status: 'PUBLISHED', targets: [], published_at: hoursAgo(2), updated_at: hoursAgo(1) });
    await insert(SocialScheduledPostModel, { text: 'Later', status: 'SCHEDULED', targets: [], updated_at: hoursAgo(1) });
    await insert(MarketingSocialCampaignModel, { campaign_id: 'camp1', channel: 'INSTAGRAM', name: 'Sunday', published: [{ post_id: 'a', gone_at: hoursAgo(3) }, { post_id: 'b', gone_at: null }] });
    expect(await only('POST_FAILED')).toEqual([expect.objectContaining({ ref_id: failed, platform: 'X', text: 'Failed one' })]);
    expect(await only('POST_PUBLISHED')).toEqual([expect.objectContaining({ ref_id: out, platform: null, at: hoursAgo(2).toISOString() })]);
    expect(await only('POST_DELETED')).toEqual([expect.objectContaining({ ref_id: 'camp1', platform: 'INSTAGRAM', text: 'Sunday', at: hoursAgo(3).toISOString() })]);
  });

  it('tells of an account its last check found broken', async () => {
    const broken = await account({ health_ok: false, health_checked_at: hoursAgo(4), health_message: 'Reconnect it', name: '' });
    await account({ external_id: 'ig-2', health_ok: true, health_checked_at: hoursAgo(4) });
    await account({ external_id: 'ig-3', health_ok: null, health_checked_at: null });
    await account({ external_id: 'ig-4', health_ok: false, health_checked_at: hoursAgo(24 * 9) });
    expect(await only('ACCOUNT_TROUBLE')).toEqual([expect.objectContaining({ ref_id: broken, who: 'duncit._', text: 'Reconnect it' })]);
  });

  it('goes on telling the rest when one kind cannot be read', async () => {
    const acc = await account();
    await message(await conversation(acc), acc);
    const error = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    jest.spyOn(SocialCommentModel, 'find').mockImplementation(() => {
      throw new Error('down');
    });
    expect(await kinds()).toEqual(['DM']);
    expect(error).toHaveBeenCalledWith('marketing-alerts', 'read', expect.objectContaining({ kind: 'COMMENT' }));
  });
});

describe('what is new to somebody', () => {
  const twoMessages = async () => {
    const acc = await account();
    const chat = await conversation(acc);
    await message(chat, acc, { created_at: hoursAgo(1), sent_at: hoursAgo(1) });
    await message(chat, acc, { created_at: hoursAgo(5), sent_at: hoursAgo(5) });
    await message(chat, acc, { created_at: hoursAgo(50), sent_at: hoursAgo(50) });
  };

  it('is the last day until they first look, then what came since', async () => {
    await twoMessages();
    expect((await read()).unread).toBe(2);
    await markSeen(manager.id, hoursAgo(5).toISOString(), NOW);
    const feed = await read();
    expect(feed.unread).toBe(1);
    expect(feed.items.map(({ unread }) => unread)).toEqual([true, false, false]);
    // Reading further back than that is not un-reading, and never past now.
    await markSeen(manager.id, hoursAgo(30).toISOString(), NOW);
    expect((await read()).unread).toBe(1);
    await markSeen(manager.id, new Date(NOW.getTime() + HOUR).toISOString(), NOW);
    expect((await alertPrefs(manager.id, NOW)).seen_at).toEqual(NOW);
    expect((await read(editor)).unread).toBe(2);
  });

  it('is counted beyond what is listed', async () => {
    await twoMessages();
    const feed = await read(manager, 1);
    expect(feed.items).toHaveLength(1);
    expect(feed.unread).toBe(2);
    expect((await read(manager, 0)).items).toHaveLength(1);
    expect((await read(manager, 1_000)).items).toHaveLength(3);
  });

  it('refuses a moment that is not one', async () => {
    await expect(markSeen(manager.id, 'yesterday', NOW)).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    expect(await MarketingAlertPrefsModel.countDocuments()).toBe(0);
  });
});

describe('a person’s own bell', () => {
  it('is muted for a while, for good, and back', async () => {
    expect(await saveAlertPrefs(manager.id, { mute: 'HOUR' }, NOW)).toMatchObject({ muted: true, muted_until: new Date(NOW.getTime() + HOUR) });
    expect(await alertPrefs(manager.id, new Date(NOW.getTime() + HOUR))).toMatchObject({ muted: false, muted_until: null });
    expect(await saveAlertPrefs(manager.id, { mute: 'EIGHT_HOURS' }, NOW)).toMatchObject({ muted_until: new Date(NOW.getTime() + 8 * HOUR) });
    expect(await saveAlertPrefs(manager.id, { mute: 'ALWAYS' }, NOW)).toMatchObject({ muted: true, muted_until: null });
    expect(await saveAlertPrefs(manager.id, { mute: 'OFF' }, NOW)).toMatchObject({ muted: false, muted_until: null });
    expect(await alertPrefs(editor.id, NOW)).toMatchObject({ muted: false });
  });

  it('tells only of the kinds it is asked to, without touching the sound', async () => {
    const acc = await account();
    await message(await conversation(acc), acc);
    await comment(acc);
    await saveAlertPrefs(manager.id, { mute: 'ALWAYS' }, NOW);
    expect(await saveAlertPrefs(manager.id, { off_kinds: ['DM', 'DM'] }, NOW)).toMatchObject({ off_kinds: ['DM'], muted: true });
    expect(await kinds()).toEqual(['COMMENT']);
    expect((await read()).unread).toBe(1);
    expect(await kinds(editor)).toEqual(['DM', 'COMMENT']);
  });

  it.each([[{ mute: 'FOREVER' }], [{ off_kinds: ['LIKE'] }], [{ user_id: 'someone-else' }], ['mute']])('refuses %j', async (input) => {
    await expect(saveAlertPrefs(manager.id, input, NOW)).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  });
});

describe('reading it often', () => {
  it('reads the events once for everyone for a few seconds', async () => {
    const accounts = jest.spyOn(sources, 'connectedAccounts');
    await Promise.all([alertsFor(manager, null, NOW), alertsFor(editor, null, NOW)]);
    await alertsFor(manager, null, new Date(NOW.getTime() + 4_000));
    expect(accounts).toHaveBeenCalledTimes(1);
    await alertsFor(manager, null, new Date(NOW.getTime() + 6_000));
    expect(accounts).toHaveBeenCalledTimes(2);
  });

  it('does not hand a failed reading to the next person', async () => {
    const accounts = jest.spyOn(sources, 'connectedAccounts').mockRejectedValueOnce(new Error('down'));
    await expect(alertsFor(manager, null, NOW)).rejects.toThrow('down');
    await expect(alertsFor(manager, null, NOW)).resolves.toMatchObject({ items: [] });
    expect(accounts).toHaveBeenCalledTimes(2);
  });
});

describe('the API', () => {
  const ctx = (role: string) => makeContext({ roles: [role] });
  const { Query, Mutation, MarketingAlertPrefs } = marketingAlertResolvers;

  it('is for whoever works the Marketing console, each with their own bell', async () => {
    expect(() => Query.marketingAlerts({}, {}, ctx('CLUB_ADMIN'))).toThrow(/access denied/i);
    await expect(Mutation.markMarketingAlertsSeen({}, {}, ctx('CRM_MANAGER'))).rejects.toThrow(/access denied/i);
    await expect(Mutation.saveMarketingAlertPrefs({}, { input: { mute: 'ALWAYS' } }, makeContext({ roles: [] }))).rejects.toThrow();
    await expect(Query.marketingAlerts({}, { limit: 5 }, ctx('MARKETING_EDITOR'))).resolves.toMatchObject({ items: [], unread: 0 });
  });

  it('hands back the feed as it is after each change', async () => {
    const acc = await account();
    const chat = await conversation(acc);
    const now = new Date();
    await message(chat, acc, { sent_at: now, created_at: now });
    const me = ctx('MARKETING_MANAGER');
    expect((await Query.marketingAlerts({}, {}, me)).unread).toBe(1);
    expect((await Mutation.markMarketingAlertsSeen({}, {}, me)).unread).toBe(0);
    const feed = await Mutation.saveMarketingAlertPrefs({}, { input: { mute: 'HOUR' } }, me);
    expect(MarketingAlertPrefs.muted_until(feed.prefs)).toEqual(expect.stringMatching(/^\d{4}-/));
    expect(MarketingAlertPrefs.muted_until({ ...feed.prefs, muted_until: null })).toBeNull();
  });
});
