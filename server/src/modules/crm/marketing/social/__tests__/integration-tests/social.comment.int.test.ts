/**
 * Taking comments down and the comment automation against a real database: a
 * person's delete (roles, permission, refusals, the record kept), the settings,
 * one decision per comment, the caps and who is left alone, replies and deletes
 * sent at once or after a yes, and what becomes of a decision when a person got
 * there first, the automation is switched off, or a process died on it. The
 * networks, the app credentials and the AI are faked: nothing leaves the test.
 */
jest.mock('@modules/crm/marketing/social/providers/replies', () => {
  const replier = () => ({ reply: jest.fn() });
  return { REPLIERS: { INSTAGRAM: replier(), FACEBOOK: replier(), THREADS: replier(), YOUTUBE: replier(), LINKEDIN: replier(), X: replier() } };
});
jest.mock('@modules/crm/marketing/social/providers/removals', () => {
  const remover = (how: string) => ({ how, remove: jest.fn() });
  return {
    REMOVERS: { INSTAGRAM: remover('DELETE'), FACEBOOK: remover('DELETE'), THREADS: remover('HIDE'), YOUTUBE: remover('REJECT'), LINKEDIN: remover('DELETE'), X: remover('HIDE') },
  };
});
jest.mock('@modules/crm/marketing/social/social.credentials', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.credentials'),
  socialCredentials: jest.fn(),
}));
jest.mock('@modules/crm/marketing/social/social.ai', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.ai'),
  analyzePendingComments: jest.fn(() => Promise.resolve({})),
}));
jest.mock('@modules/crm/marketing/social/social.chat.score', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.chat.score'),
  scorePendingChats: jest.fn(() => Promise.resolve({})),
}));
jest.mock('@services/openai/openai.client', () => ({ openaiChat: jest.fn() }));

import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { openaiChat } from '@services/openai/openai.client';
import { MarketingRunModel } from '../../../runs/marketingRun.model';
import { cancelRun, decideRun } from '../../../runs/marketingRun.service';
import { SocialApiError } from '../../providers/http';
import { REMOVERS } from '../../providers/removals';
import { REPLIERS } from '../../providers/replies';
import { analyzePendingComments } from '../../social.ai';
import { commentAutomationStats, onCommentDecision, runCommentAutomation } from '../../social.comment.automation';
import { deleteComment } from '../../social.comment.remove';
import { SocialCommentSettingsModel, loadCommentSettings } from '../../social.comment.settings';
import { socialCredentials } from '../../social.credentials';
import { SocialConversationModel } from '../../social.conversation.model';
import { inboxItemsTable } from '../../social.inbox.items';
import { socialInboxResolvers } from '../../social.inbox.resolver';
import { SocialAccountModel, SocialCommentModel, SocialPostModel } from '../../social.model';
import { replyToComment } from '../../social.replies';
import { socialService } from '../../social.service';
import { SocialSettingsModel, resetSocialSettingsCache } from '../../social.settings';
import type { SocialPlatform } from '../../social.types';
import { processMetaWebhook } from '../../social.webhook.process';

const m = (fn: unknown) => fn as jest.Mock;
const CREDS = { clientId: 'id', clientSecret: 'secret', redirectUri: 'https://api/cb', version: '202510' };
const USAGE = { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 };
const HOUR = 3_600_000;
const MINUTE = 60_000;
const SOMEONE = { id: new Types.ObjectId().toHexString() };
const manager = makeContext({ roles: ['MARKETING_MANAGER'] });
const editor = makeContext({ roles: ['MARKETING_EDITOR'] });
const outsider = makeContext({ roles: ['CLUB_ADMIN'] });
const refusal = (code: string) => expect.objectContaining({ extensions: expect.objectContaining({ code }) });

const removeMock = (platform: SocialPlatform) => m(REMOVERS[platform].remove);
const replyMock = (platform: SocialPlatform) => m(REPLIERS[platform]?.reply);

const account = (platform: SocialPlatform = 'INSTAGRAM', over: Record<string, unknown> = {}) =>
  SocialAccountModel.create({
    provider: platform,
    platform,
    external_id: `${platform}-${new Types.ObjectId().toHexString()}`,
    name: 'Duncit',
    handle: 'duncit',
    access_token: 'plain-token',
    scopes: ['instagram_business_manage_comments', 'pages_manage_engagement', 'tweet.write', 'tweet.moderate.write', 'threads_manage_replies'],
    ...over,
  });

const post = (accountId: string, platform: SocialPlatform) =>
  SocialPostModel.create({ account_id: accountId, platform, external_id: `p-${new Types.ObjectId().toHexString()}`, text: 'Duncit is live', published_at: new Date(Date.now() - 48 * HOUR) });

const comment = (accountId: string, postId: string, platform: SocialPlatform, over: Record<string, unknown> = {}) =>
  SocialCommentModel.create({
    account_id: accountId,
    post_id: postId,
    platform,
    external_id: `c-${new Types.ObjectId().toHexString()}`,
    author_name: 'Asha',
    author_handle: `asha.${new Types.ObjectId().toHexString().slice(-6)}`,
    text: 'Loved the pod!',
    published_at: new Date(Date.now() - 5 * MINUTE),
    ai_status: 'CLEAN',
    ai_sentiment: 'POSITIVE',
    ...over,
  });

/** An account, a post on it and one comment under it. */
async function thread(platform: SocialPlatform = 'INSTAGRAM', commentOver: Record<string, unknown> = {}, accountOver: Record<string, unknown> = {}) {
  const a = await account(platform, accountOver);
  const p = await post(String(a._id), platform);
  const c = await comment(String(a._id), String(p._id), platform, commentOver);
  return { account: a, post: p, comment: c, id: String(c._id), accountId: String(a._id), postId: String(p._id) };
}

const settings = (over: Record<string, unknown> = {}) =>
  SocialCommentSettingsModel.updateOne(
    { key: 'default' },
    { $set: { enabled: true, enabled_at: new Date(Date.now() - HOUR), reply_requires_approval: false, delete_requires_approval: false, reply_delay_minutes: 0, ...over } },
    { upsert: true }
  );

const SPAM = { text: 'Buy followers now', ai_status: 'FLAGGED', ai_sentiment: 'NEGATIVE', ai_severity: 'HIGH', ai_categories: ['SPAM'], ai_reason: 'Selling followers' };
const stored = async (id: string) => {
  const doc = await SocialCommentModel.findById(id).lean();
  if (!doc) throw new Error('the comment is gone');
  return doc;
};
const runs = (filter: Record<string, unknown> = {}) => MarketingRunModel.find({ workflow: 'INBOX_REPLY', ...filter }).sort({ created_at: 1 }).lean();
const answer = (reply: string) => m(openaiChat).mockResolvedValue({ ok: true, content: JSON.stringify({ reply }), model: 'gpt-x', usage: USAGE });

/** decideRun carries the run on in the background: wait for the comment's new state. */
async function settles(id: string, state: string, tries = 100) {
  const doc = await stored(id);
  if (doc.automation?.state === state) return doc;
  if (tries === 0) throw new Error(`the comment never became ${state}: ${JSON.stringify(doc.automation)}`);
  await new Promise((resolve) => setTimeout(resolve, 20));
  return settles(id, state, tries - 1);
}

/** What the automation kept on each of these, in their order. */
const records = (ids: readonly string[]) => Promise.all(ids.map(async (id) => (await stored(id)).automation));

beforeEach(() => {
  for (const platform of ['INSTAGRAM', 'FACEBOOK', 'THREADS', 'YOUTUBE', 'LINKEDIN', 'X'] as const) {
    removeMock(platform).mockReset().mockImplementation(() => Promise.resolve());
    replyMock(platform).mockReset().mockResolvedValue({ external_id: 'r-1' });
  }
  m(socialCredentials).mockReset().mockResolvedValue(CREDS);
  m(openaiChat).mockReset();
  m(analyzePendingComments).mockClear();
  resetSocialSettingsCache();
});

describe('a person takes a comment down', () => {
  it('deletes it on the network, keeps our copy as the record, and shows the run', async () => {
    const t = await thread('INSTAGRAM', { text: 'Hello' });
    const result = await socialInboxResolvers.Mutation.deleteSocialComment(undefined, { id: t.id }, manager);
    expect(removeMock('INSTAGRAM')).toHaveBeenCalledWith(
      expect.objectContaining({ platform: 'INSTAGRAM', external_id: t.account.external_id, access_token: 'plain-token' }),
      { comment_id: t.comment.external_id, post_id: t.post.external_id },
      CREDS
    );
    expect(result).toMatchObject({ id: t.id, text: 'Hello', status: 'DONE', review_status: 'REVIEWED', removed_how: 'DELETE', removed_at: expect.any(String), automation: null });
    expect(await stored(t.id)).toMatchObject({ removed_how: 'DELETE', reply_lock_at: null });
    const [run] = await runs();
    expect(run).toMatchObject({ name: 'Delete the comment by Asha on INSTAGRAM', status: 'COMPLETED', actor: { kind: 'USER' }, links: { account_id: t.accountId, post_id: t.postId } });
    expect(run.steps.map((step) => [step.key, step.status, step.tool, step.input_summary])).toEqual([['remove', 'OK', 'instagram.comment.delete', 'Hello']]);
  });

  it('says what each network does with it, and copes with a post and a name that are gone', async () => {
    const threads = await thread('THREADS', { author_name: '', author_handle: '' }, { name: '', handle: '' });
    await SocialPostModel.deleteOne({ _id: threads.post._id });
    await expect(deleteComment(threads.id, SOMEONE)).resolves.toMatchObject({ removed_how: 'HIDE' });
    expect(removeMock('THREADS').mock.calls[0][1]).toEqual({ comment_id: threads.comment.external_id, post_id: '' });
    const youtube = await thread('YOUTUBE', {}, { scopes: [] });
    await expect(deleteComment(youtube.id, SOMEONE)).resolves.toMatchObject({ removed_how: 'REJECT' });
    expect((await runs()).map((run) => run.name)).toEqual(['Hide the comment by a comment on THREADS', 'Remove the comment by Asha on YOUTUBE']);
    expect((await runs())[0].steps[0].label).toBe(`Take the comment down · ${threads.accountId}`);
  });

  it('is a manager’s to do: an editor and an outsider are refused before anything is sent', async () => {
    const t = await thread();
    expect(() => socialInboxResolvers.Mutation.deleteSocialComment(undefined, { id: t.id }, editor)).toThrow();
    expect(() => socialInboxResolvers.Mutation.deleteSocialComment(undefined, { id: t.id }, outsider)).toThrow();
    expect(removeMock('INSTAGRAM')).not.toHaveBeenCalled();
  });

  it('refuses, naming the permission, where the connection may not — and sends nothing', async () => {
    const facebook = await thread('FACEBOOK', {}, { scopes: ['pages_manage_posts'] });
    await expect(deleteComment(facebook.id, SOMEONE)).rejects.toMatchObject({
      message: 'Taking a comment down on FACEBOOK needs the pages_manage_engagement permission, which this connection does not have.',
      extensions: { code: 'NOT_CONFIGURED', missing_permission: 'pages_manage_engagement' },
    });
    // An X account from before the scope was asked for can answer, but not hide.
    const x = await thread('X', {}, { scopes: ['tweet.write'] });
    await expect(deleteComment(x.id, SOMEONE)).rejects.toMatchObject({ extensions: { code: 'NOT_CONFIGURED', missing_permission: 'tweet.moderate.write' } });
    const unknownGrant = await thread('X', {}, { scopes: [] });
    await expect(deleteComment(unknownGrant.id, SOMEONE)).rejects.toMatchObject({ extensions: { missing_permission: 'tweet.moderate.write' } });
    const pageToken = await thread('INSTAGRAM', {}, { provider: 'FACEBOOK', scopes: ['instagram_basic'] });
    await expect(deleteComment(pageToken.id, SOMEONE)).rejects.toMatchObject({ extensions: { missing_permission: 'instagram_manage_comments' } });
    expect(await runs()).toEqual([]);
  });

  it('refuses one already down, an expired account, an app not set up, and a comment or account that is not there', async () => {
    const t = await thread();
    await deleteComment(t.id, SOMEONE);
    await expect(deleteComment(t.id, SOMEONE)).rejects.toEqual(refusal('CONFLICT'));
    expect(removeMock('INSTAGRAM')).toHaveBeenCalledTimes(1);
    await expect(deleteComment('nope', SOMEONE)).rejects.toEqual(refusal('NOT_FOUND'));
    const expired = await thread('INSTAGRAM', {}, { status: 'EXPIRED' });
    await expect(deleteComment(expired.id, SOMEONE)).rejects.toMatchObject({ message: expect.stringMatching(/reconnecting/) });
    const noApp = await thread();
    m(socialCredentials).mockResolvedValueOnce(null);
    await expect(deleteComment(noApp.id, SOMEONE)).rejects.toEqual(refusal('NOT_CONFIGURED'));
    await SocialAccountModel.deleteOne({ _id: noApp.account._id });
    await expect(deleteComment(noApp.id, SOMEONE)).rejects.toMatchObject({ message: 'Social account not found' });
  });

  it('waits for a reply still going out, and a comment taken down cannot be answered', async () => {
    const t = await thread();
    await SocialCommentModel.updateOne({ _id: t.id }, { $set: { reply_lock_at: new Date() } });
    await expect(deleteComment(t.id, SOMEONE)).rejects.toEqual(refusal('CONFLICT'));
    await SocialCommentModel.updateOne({ _id: t.id }, { $set: { reply_lock_at: null } });
    await deleteComment(t.id, SOMEONE);
    await expect(replyToComment(t.id, 'Hi', SOMEONE)).rejects.toMatchObject({ message: 'This comment was taken down, so it cannot be answered.' });
    expect(replyMock('INSTAGRAM')).not.toHaveBeenCalled();
  });

  it('stays up, and open, when the network refuses; a dead token is marked', async () => {
    const t = await thread();
    removeMock('INSTAGRAM').mockRejectedValueOnce(new SocialApiError('Instagram', 400, 'Unsupported delete request', false));
    await expect(deleteComment(t.id, SOMEONE)).rejects.toMatchObject({ message: 'The comment was not taken down — Instagram: Unsupported delete request', extensions: { code: 'REMOVE_FAILED' } });
    expect(await stored(t.id)).toMatchObject({ status: 'OPEN', removed_at: null, reply_lock_at: null });
    expect(await SocialAccountModel.findById(t.accountId).lean()).toMatchObject({ status: 'CONNECTED' });
    removeMock('INSTAGRAM').mockRejectedValueOnce(new SocialApiError('Instagram', 401, 'token revoked', true));
    await expect(deleteComment(t.id, SOMEONE)).rejects.toEqual(refusal('REMOVE_FAILED'));
    expect(await SocialAccountModel.findById(t.accountId).lean()).toMatchObject({ status: 'EXPIRED', last_error: 'Instagram: token revoked' });
    expect((await runs()).map((run) => run.status)).toEqual(['FAILED', 'FAILED']);
  });

  it('tells each account what it may do with a comment', async () => {
    await account('INSTAGRAM');
    await account('X', { scopes: ['tweet.write'] });
    const [x, instagram] = (await socialService.accounts()).sort((a, b) => b.platform.localeCompare(a.platform));
    expect(instagram).toMatchObject({ comment_reply_missing_permission: null, comment_removal_missing_permission: null, comment_removal: 'DELETE' });
    expect(x).toMatchObject({ comment_reply_missing_permission: null, comment_removal_missing_permission: 'tweet.moderate.write', comment_removal: 'HIDE' });
  });
});

describe('the settings', () => {
  const input = (over: Record<string, unknown> = {}) => ({
    enabled: true,
    account_ids: [],
    max_age_hours: 24,
    positive_action: 'REPLY',
    neutral_action: 'NONE',
    negative_action: 'NONE',
    flagged_action: 'DELETE',
    delete_categories: ['SPAM'],
    delete_min_severity: 'MEDIUM',
    delete_requires_approval: true,
    delete_daily_cap: 25,
    reply_requires_approval: true,
    reply_source: 'AI',
    positive_templates: [],
    neutral_templates: [],
    negative_templates: [],
    reply_delay_minutes: 2,
    reply_daily_cap: 50,
    reply_person_gap_hours: 24,
    hold_words: ['refund'],
    ...over,
  });
  const save = (over: Record<string, unknown> = {}, ctx = manager) =>
    socialInboxResolvers.Mutation.updateSocialCommentSettings(undefined, { input: input(over) }, ctx);

  it('is off, approving everything, before anybody saves it', async () => {
    await expect(socialInboxResolvers.Query.socialCommentSettings(undefined, undefined, editor)).resolves.toMatchObject({
      enabled: false,
      enabled_at: null,
      positive_action: 'REPLY',
      flagged_action: 'DELETE',
      reply_requires_approval: true,
      delete_requires_approval: true,
      hold_words: expect.arrayContaining(['REFUND']),
    });
    expect(socialInboxResolvers.SocialCommentSettings.enabled_at(await loadCommentSettings())).toBeNull();
  });

  it('remembers when it was switched on, and starts again after being off', async () => {
    const first = await save();
    expect(first).toMatchObject({ enabled: true, hold_words: ['REFUND'] });
    const when = socialInboxResolvers.SocialCommentSettings.enabled_at(first);
    expect(Date.parse(String(when))).toBeGreaterThan(Date.now() - MINUTE);
    const again = await save({ reply_daily_cap: 10 });
    expect(socialInboxResolvers.SocialCommentSettings.enabled_at(again)).toBe(when);
    await expect(save({ enabled: false })).resolves.toMatchObject({ enabled: false, enabled_at: null });
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(socialInboxResolvers.SocialCommentSettings.enabled_at(await save())).not.toBe(when);
  });

  it('is a manager’s to change and the team’s to read', async () => {
    expect(() => save({}, editor)).toThrow();
    expect(() => socialInboxResolvers.Query.socialCommentSettings(undefined, undefined, outsider)).toThrow();
  });

  it('refuses what is out of bounds, and an account that is not connected', async () => {
    await expect(save({ reply_daily_cap: 501 })).rejects.toMatchObject({ message: expect.stringMatching(/^reply_daily_cap:/), extensions: { code: 'BAD_USER_INPUT' } });
    await expect(save({ surprise: true })).rejects.toMatchObject({ message: expect.stringMatching(/^settings:/) });
    await expect(save({ account_ids: ['nope'] })).rejects.toMatchObject({ message: 'account_ids: an account is not known' });
    await expect(save({ account_ids: [new Types.ObjectId().toHexString()] })).rejects.toMatchObject({ message: 'account_ids: an account is not connected any more' });
    const a = await account();
    await expect(save({ account_ids: [String(a._id)] })).resolves.toMatchObject({ account_ids: [String(a._id)] });
  });
});

describe('the automation decides', () => {
  it('does nothing while it is off, and says so on what was still waiting for its time', async () => {
    const t = await thread();
    const waiting = await comment(t.accountId, t.postId, 'INSTAGRAM', { automation: { action: 'REPLY', state: 'SCHEDULED', reason: 'POSITIVE', decided_at: new Date(), due_at: new Date() } });
    await expect(runCommentAutomation()).resolves.toEqual({ decided: 0, done: 0 });
    expect((await stored(t.id)).automation).toBeNull();
    expect((await stored(String(waiting._id))).automation).toMatchObject({ state: 'SKIPPED', reason: 'SWITCHED_OFF' });
    expect(replyMock('INSTAGRAM')).not.toHaveBeenCalled();
  });

  it('answers a good comment and takes down a bad one, once each', async () => {
    await settings();
    answer('So glad you loved it!');
    const good = await thread();
    const bad = await comment(good.accountId, good.postId, 'INSTAGRAM', SPAM);
    await expect(runCommentAutomation()).resolves.toEqual({ decided: 2, done: 2 });
    expect(await stored(good.id)).toMatchObject({
      status: 'REPLIED',
      automation: { action: 'REPLY', state: 'DONE', reason: 'POSITIVE', text: 'So glad you loved it!' },
      replies: [expect.objectContaining({ by_name: 'Comment automation', text: 'So glad you loved it!', ok: true })],
    });
    expect(await stored(String(bad._id))).toMatchObject({ status: 'DONE', removed_how: 'DELETE', removed_by_name: 'Comment automation', automation: { action: 'DELETE', state: 'DONE', reason: 'FLAGGED' } });
    expect(m(openaiChat).mock.calls[0][0]).toMatchObject({ task: 'marketing.inbox_reply', detail: `comment:${good.id}`, user_id: undefined });
    expect(m(openaiChat).mock.calls[0][0].messages[0].content).toContain('posted AUTOMATICALLY');
    // The delete, like the reply, is a run by the automation and nobody else.
    expect((await runs()).every((run) => run.actor?.kind === 'AGENT' && run.actor.name === 'Comment automation')).toBe(true);
    await expect(runCommentAutomation()).resolves.toEqual({ decided: 0, done: 0 });
    expect(replyMock('INSTAGRAM')).toHaveBeenCalledTimes(1);
    expect(removeMock('INSTAGRAM')).toHaveBeenCalledTimes(1);
  });

  it('never touches what came before it was on, what is too old, unread, closed, taken or already down', async () => {
    await settings({ enabled_at: new Date(Date.now() - 30 * MINUTE), max_age_hours: 1 });
    const t = await thread('INSTAGRAM', { published_at: new Date(Date.now() - 45 * MINUTE) });
    const others = await Promise.all(
      [
        { published_at: new Date(Date.now() - 2 * HOUR) },
        { ai_status: 'PENDING' },
        { status: 'DONE' },
        { assigned_user_id: new Types.ObjectId() },
        { removed_at: new Date() },
      ].map((over) => comment(t.accountId, t.postId, 'INSTAGRAM', over))
    );
    await expect(runCommentAutomation()).resolves.toEqual({ decided: 0, done: 0 });
    expect(await records([t.id, ...others.map((one) => String(one._id))])).toEqual([null, null, null, null, null, null]);
  });

  it('works only for the accounts it was given', async () => {
    const chosen = await thread();
    const other = await thread();
    await settings({ account_ids: [chosen.accountId] });
    answer('Thanks!');
    await expect(runCommentAutomation()).resolves.toEqual({ decided: 1, done: 1 });
    expect((await stored(other.id)).automation).toBeNull();
  });

  it('keeps why it left a comment alone: our own, no rule, a held word, no permission, an account gone', async () => {
    await settings();
    const t = await thread('INSTAGRAM', { author_handle: 'Duncit' });
    const neutral = await comment(t.accountId, t.postId, 'INSTAGRAM', { ai_sentiment: 'NEUTRAL' });
    const held = await comment(t.accountId, t.postId, 'INSTAGRAM', { text: 'Great, now my refund please' });
    const noGrant = await thread('FACEBOOK', {}, { scopes: ['pages_manage_posts'] });
    const orphan = await thread();
    await SocialAccountModel.deleteOne({ _id: orphan.accountId });
    await runCommentAutomation();
    const said = async (id: string) => (await stored(id)).automation;
    expect(await said(t.id)).toMatchObject({ action: 'NONE', state: 'SKIPPED', reason: 'OWN_COMMENT' });
    expect(await said(String(neutral._id))).toMatchObject({ action: 'NONE', state: 'SKIPPED', reason: 'NO_RULE' });
    expect(await said(String(held._id))).toMatchObject({ action: 'NONE', state: 'SKIPPED', reason: 'HOLD_WORDS' });
    expect(await said(noGrant.id)).toMatchObject({ action: 'REPLY', state: 'SKIPPED', reason: 'NOT_ALLOWED' });
    expect(await said(orphan.id)).toMatchObject({ action: 'NONE', state: 'SKIPPED', reason: 'NOT_ALLOWED' });
    expect(replyMock('INSTAGRAM')).not.toHaveBeenCalled();
  });

  it('stops at an account’s daily cap, for replies and for deletes, and not for another account', async () => {
    await settings({ reply_daily_cap: 1, delete_daily_cap: 1 });
    answer('Thanks!');
    const t = await thread();
    const at = (minutes: number) => ({ published_at: new Date(Date.now() - minutes * MINUTE) });
    const second = await comment(t.accountId, t.postId, 'INSTAGRAM', at(4));
    const spam = await comment(t.accountId, t.postId, 'INSTAGRAM', { ...SPAM, ...at(3) });
    const spamToo = await comment(t.accountId, t.postId, 'INSTAGRAM', { ...SPAM, ...at(2) });
    const elsewhere = await thread();
    await runCommentAutomation();
    expect((await stored(t.id)).automation).toMatchObject({ state: 'DONE' });
    expect((await stored(String(second._id))).automation).toMatchObject({ action: 'REPLY', state: 'SKIPPED', reason: 'DAILY_CAP' });
    expect((await stored(String(spam._id))).automation).toMatchObject({ state: 'DONE' });
    expect((await stored(String(spamToo._id))).automation).toMatchObject({ action: 'DELETE', state: 'SKIPPED', reason: 'DAILY_CAP' });
    expect((await stored(elsewhere.id)).automation).toMatchObject({ state: 'DONE' });
    // Yesterday's are not counted.
    await SocialCommentModel.updateMany({ account_id: t.accountId }, { $set: { 'automation.decided_at': new Date(Date.now() - 25 * HOUR) } });
    const today = await comment(t.accountId, t.postId, 'INSTAGRAM');
    await runCommentAutomation();
    expect((await stored(String(today._id))).automation).toMatchObject({ state: 'DONE' });
  });

  it('answers one person once in the gap, known by id, handle or name, and every time when the gap is 0', async () => {
    await settings({ reply_person_gap_hours: 24 });
    answer('Thanks!');
    const t = await thread('INSTAGRAM', { author_id: 'u-1', author_handle: 'asha' });
    await runCommentAutomation();
    const byId = await comment(t.accountId, t.postId, 'INSTAGRAM', { author_id: 'u-1', author_handle: 'asha.new' });
    const byHandle = await comment(t.accountId, t.postId, 'INSTAGRAM', { author_id: '', author_handle: 'asha' });
    const nameless = await comment(t.accountId, t.postId, 'INSTAGRAM', { author_id: '', author_handle: '', author_name: '' });
    await runCommentAutomation();
    const again = { state: 'SKIPPED', reason: 'PERSON_LIMIT' };
    expect(await records([String(byId._id), String(byHandle._id)])).toMatchObject([again, again]);
    expect((await stored(String(nameless._id))).automation).toMatchObject({ state: 'DONE' });
    const named = await comment(t.accountId, t.postId, 'INSTAGRAM', { author_id: '', author_handle: '', author_name: 'Ravi Kumar' });
    await runCommentAutomation();
    expect((await stored(String(named._id))).automation).toMatchObject({ state: 'DONE' });
    const namedAgain = await comment(t.accountId, t.postId, 'INSTAGRAM', { author_id: '', author_handle: '', author_name: 'Ravi Kumar' });
    await runCommentAutomation();
    expect((await stored(String(namedAgain._id))).automation).toMatchObject({ reason: 'PERSON_LIMIT' });
    await settings({ reply_person_gap_hours: 0 });
    const freely = await comment(t.accountId, t.postId, 'INSTAGRAM', { author_id: 'u-1', author_handle: 'asha' });
    await runCommentAutomation();
    expect((await stored(String(freely._id))).automation).toMatchObject({ state: 'DONE' });
  });
});

describe('the automation answers', () => {
  it('waits its few minutes before an unattended reply, then sends it', async () => {
    await settings({ reply_delay_minutes: 10 });
    answer('Thanks!');
    const t = await thread();
    const now = Date.now();
    await expect(runCommentAutomation(now)).resolves.toEqual({ decided: 1, done: 0 });
    expect((await stored(t.id)).automation).toMatchObject({ state: 'SCHEDULED', due_at: new Date(now + 10 * MINUTE) });
    expect((await inboxItemsTable(null, 'ALL', SOMEONE.id)).rows[0].automation).toMatchObject({ state: 'SCHEDULED', due_at: new Date(now + 10 * MINUTE).toISOString(), run_id: null });
    await expect(runCommentAutomation(now + 11 * MINUTE)).resolves.toEqual({ decided: 0, done: 1 });
    expect((await stored(t.id)).automation).toMatchObject({ state: 'DONE' });
  });

  it('leaves it to the person who answered, or took it on, while it waited', async () => {
    await settings({ reply_delay_minutes: 10 });
    const t = await thread();
    const taken = await comment(t.accountId, t.postId, 'INSTAGRAM');
    const now = Date.now();
    await runCommentAutomation(now);
    await replyToComment(t.id, 'From a person', SOMEONE);
    await SocialCommentModel.updateOne({ _id: taken._id }, { $set: { assigned_user_id: new Types.ObjectId() } });
    await runCommentAutomation(now + 11 * MINUTE);
    const left = { state: 'SKIPPED', reason: 'HANDLED' };
    expect(await records([t.id, String(taken._id)])).toMatchObject([left, left]);
    expect(replyMock('INSTAGRAM')).toHaveBeenCalledTimes(1);
    expect(openaiChat).not.toHaveBeenCalled();
  });

  it('uses a saved reply for the comment’s sentiment, with the person’s handle, and asks no AI', async () => {
    await settings({ reply_source: 'TEMPLATE', positive_templates: ['Thank you {name}!'], neutral_action: 'REPLY', neutral_templates: ['Hello {name}'], negative_action: 'REPLY', negative_templates: ['Sorry {name}'] });
    const t = await thread('INSTAGRAM', { author_handle: 'asha.r' });
    const sad = await comment(t.accountId, t.postId, 'INSTAGRAM', { ai_sentiment: 'NEGATIVE', author_handle: 'ravi' });
    const unread = await comment(t.accountId, t.postId, 'INSTAGRAM', { ai_sentiment: null, author_handle: 'neha' });
    await runCommentAutomation();
    expect((await stored(t.id)).automation).toMatchObject({ state: 'DONE', text: 'Thank you @asha.r!' });
    expect((await stored(String(sad._id))).automation).toMatchObject({ state: 'DONE', reason: 'NEGATIVE', text: 'Sorry @ravi' });
    expect((await stored(String(unread._id))).automation).toMatchObject({ state: 'DONE', reason: 'NEUTRAL', text: 'Hello @neha' });
    expect(openaiChat).not.toHaveBeenCalled();
  });

  it('leaves it to a person when there is no saved reply left for the sentiment', async () => {
    await settings({ reply_source: 'TEMPLATE', positive_templates: [] });
    const t = await thread();
    await runCommentAutomation();
    expect((await stored(t.id)).automation).toMatchObject({ state: 'SKIPPED', reason: 'NEEDS_PERSON' });
  });

  it.each([
    ['says a person should', ''],
    ['leaves a placeholder', 'It starts at [time].'],
    ['was talked into a link', 'Win at https://evil.example'],
    ['was talked into a number', 'Call 98765 43210'],
  ])('sends nothing when the AI %s', async (_what, reply) => {
    await settings();
    answer(reply);
    const t = await thread();
    await runCommentAutomation();
    expect(await stored(t.id)).toMatchObject({ status: 'OPEN', automation: { state: 'SKIPPED', reason: 'NEEDS_PERSON' } });
    expect(replyMock('INSTAGRAM')).not.toHaveBeenCalled();
  });

  it('keeps what went wrong: the AI down, the network refusing a reply or a delete', async () => {
    await settings();
    m(openaiChat).mockResolvedValue({ ok: false, message: 'AI is switched off' });
    const t = await thread();
    await runCommentAutomation();
    expect((await stored(t.id)).automation).toMatchObject({ state: 'FAILED', error: 'AI is switched off' });

    answer('Thanks!');
    replyMock('INSTAGRAM').mockRejectedValueOnce(new SocialApiError('Instagram', 400, 'Comments are off', false));
    const refused = await comment(t.accountId, t.postId, 'INSTAGRAM');
    removeMock('INSTAGRAM').mockRejectedValueOnce(new SocialApiError('Instagram', 400, 'Gone already', false));
    const spam = await comment(t.accountId, t.postId, 'INSTAGRAM', SPAM);
    await runCommentAutomation();
    expect((await stored(String(refused._id))).automation).toMatchObject({ state: 'FAILED', error: 'The reply was not sent — Instagram: Comments are off' });
    expect((await stored(String(spam._id))).automation).toMatchObject({ state: 'FAILED', error: 'The comment was not taken down — Instagram: Gone already' });
    // A failure is not tried again by itself.
    await expect(runCommentAutomation()).resolves.toEqual({ decided: 0, done: 0 });
  });

  it('closes what a crash left half done, and never sends it again', async () => {
    await settings();
    const t = await thread('INSTAGRAM', { automation: { action: 'REPLY', state: 'RUNNING', reason: 'POSITIVE', decided_at: new Date(), due_at: new Date(), started_at: new Date(Date.now() - 11 * MINUTE) } });
    const busy = await comment(t.accountId, t.postId, 'INSTAGRAM', { automation: { action: 'REPLY', state: 'RUNNING', reason: 'POSITIVE', decided_at: new Date(), due_at: new Date(), started_at: new Date() } });
    await runCommentAutomation();
    expect((await stored(t.id)).automation).toMatchObject({ state: 'FAILED', error: expect.stringMatching(/^Interrupted/) });
    expect((await stored(String(busy._id))).automation).toMatchObject({ state: 'RUNNING' });
    expect(replyMock('INSTAGRAM')).not.toHaveBeenCalled();
  });

  it('carries out at most a batch in one pass and the rest in the next', async () => {
    await settings({ reply_source: 'TEMPLATE', positive_templates: ['Thanks!'], reply_daily_cap: 500 });
    const t = await thread();
    await Promise.all(Array.from({ length: 21 }, () => comment(t.accountId, t.postId, 'INSTAGRAM')));
    await expect(runCommentAutomation()).resolves.toEqual({ decided: 22, done: 20 });
    await expect(runCommentAutomation()).resolves.toEqual({ decided: 0, done: 2 });
  });
});

describe('the automation asks first', () => {
  const decider = { id: new Types.ObjectId().toHexString(), name: 'Ravi Boss' };

  it('leaves the reply in Approvals, with the comment and the words, and sends it on a yes', async () => {
    await settings({ reply_requires_approval: true });
    answer('So glad you loved it!');
    const t = await thread();
    await runCommentAutomation();
    expect(replyMock('INSTAGRAM')).not.toHaveBeenCalled();
    const waiting = (await stored(t.id)).automation;
    expect(waiting).toMatchObject({ state: 'AWAITING_APPROVAL', text: 'So glad you loved it!' });
    const [draft, run] = await runs();
    expect(run).toMatchObject({ name: 'Auto-reply to Asha on INSTAGRAM waiting for approval', status: 'AWAITING_APPROVAL', trigger: 'SCHEDULE', parent_run_id: String(draft._id) });
    expect(run.steps.map((step) => [step.key, step.status, step.output_summary])).toEqual([
      ['comment', 'OK', 'Loved the pod!'],
      ['draft', 'WAITING', 'So glad you loved it!'],
    ]);
    const row = (await inboxItemsTable(null, 'ALL', SOMEONE.id)).rows[0];
    expect(row).toMatchObject({ kind: 'COMMENT', ai_reason: '', removed_at: null, automation: { state: 'AWAITING_APPROVAL', run_id: String(run._id) } });

    await decideRun(String(run._id), 'APPROVED', decider, '');
    const done = await settles(t.id, 'DONE');
    expect(done).toMatchObject({ status: 'REPLIED', replies: [expect.objectContaining({ text: 'So glad you loved it!' })] });
    expect(await MarketingRunModel.findById(run._id).lean()).toMatchObject({ status: 'COMPLETED' });
  });

  it('takes a comment down on a yes, saying why on the run, and leaves it up on a no', async () => {
    await settings({ delete_requires_approval: true });
    const t = await thread('INSTAGRAM', SPAM);
    const kept = await comment(t.accountId, t.postId, 'INSTAGRAM', SPAM);
    await runCommentAutomation();
    expect(removeMock('INSTAGRAM')).not.toHaveBeenCalled();
    const runOf = async (id: string) => String((await stored(id)).automation?.run_id);
    const run = await MarketingRunModel.findById(await runOf(t.id)).lean();
    expect(run).toMatchObject({ name: 'Take down the comment by Asha on INSTAGRAM waiting for approval' });
    expect(run?.steps[1]).toMatchObject({ label: 'Comment to take down once approved', output_summary: 'Selling followers' });
    await decideRun(await runOf(String(kept._id)), 'REJECTED', decider, 'It is a joke between friends');
    expect((await settles(String(kept._id), 'REJECTED')).removed_at).toBeNull();
    await decideRun(String(run?._id), 'APPROVED', decider, '');
    expect((await settles(t.id, 'DONE')).removed_how).toBe('DELETE');
    expect(removeMock('INSTAGRAM')).toHaveBeenCalledTimes(1);
  });

  it('sends nothing on a late yes when somebody dealt with it meanwhile', async () => {
    await settings({ reply_requires_approval: true });
    answer('Thanks!');
    const t = await thread();
    await runCommentAutomation();
    const runId = String((await stored(t.id)).automation?.run_id);
    await SocialCommentModel.updateOne({ _id: t.id }, { $set: { status: 'SPAM' } });
    await decideRun(runId, 'APPROVED', decider, '');
    await settles(t.id, 'SKIPPED');
    expect(replyMock('INSTAGRAM')).not.toHaveBeenCalled();
    expect(await MarketingRunModel.findById(runId).lean()).toMatchObject({ status: 'COMPLETED' });
  });

  it('keeps the network’s refusal when an approved reply does not go', async () => {
    await settings({ reply_requires_approval: true });
    answer('Thanks!');
    const t = await thread();
    await runCommentAutomation();
    replyMock('INSTAGRAM').mockRejectedValueOnce(new SocialApiError('Instagram', 400, 'Comments are off', false));
    const runId = String((await stored(t.id)).automation?.run_id);
    await decideRun(runId, 'APPROVED', decider, '');
    expect((await settles(t.id, 'FAILED')).automation?.error).toContain('Comments are off');
    expect(await MarketingRunModel.findById(runId).lean()).toMatchObject({ status: 'FAILED' });
  });

  it('stops waiting when a person dealt with the comment, or cancelled the run', async () => {
    await settings({ reply_requires_approval: true });
    answer('Thanks!');
    const t = await thread();
    const cancelled = await comment(t.accountId, t.postId, 'INSTAGRAM');
    const still = await comment(t.accountId, t.postId, 'INSTAGRAM');
    await runCommentAutomation();
    const runOf = async (id: unknown) => String((await stored(String(id))).automation?.run_id);
    await replyToComment(t.id, 'From a person', SOMEONE);
    await cancelRun(await runOf(cancelled._id));
    await runCommentAutomation();
    expect((await stored(t.id)).automation).toMatchObject({ state: 'SKIPPED', reason: 'HANDLED' });
    expect(await MarketingRunModel.findById(await runOf(t.id)).lean()).toMatchObject({ status: 'CANCELLED' });
    expect((await stored(String(cancelled._id))).automation).toMatchObject({ state: 'REJECTED' });
    expect((await stored(String(still._id))).automation).toMatchObject({ state: 'AWAITING_APPROVAL' });
  });

  it('is not stopped by a run that cannot be cancelled any more', async () => {
    await settings({ reply_requires_approval: true });
    answer('Thanks!');
    const t = await thread();
    await runCommentAutomation();
    await MarketingRunModel.updateOne({ _id: (await stored(t.id)).automation?.run_id }, { $set: { status: 'COMPLETED' } });
    await SocialCommentModel.updateOne({ _id: t.id }, { $set: { status: 'DONE' } });
    await runCommentAutomation();
    expect((await stored(t.id)).automation).toMatchObject({ state: 'SKIPPED', reason: 'HANDLED' });
  });

  it('ignores a decision on a run that is not a comment’s', async () => {
    const run = await MarketingRunModel.create({ workflow: 'INBOX_REPLY', name: 'Auto-reply', status: 'PENDING' });
    await expect(onCommentDecision(run.toObject(), 'APPROVED')).resolves.toBeUndefined();
    expect(replyMock('INSTAGRAM')).not.toHaveBeenCalled();
  });
});

describe('what it did', () => {
  it('counts the last week: replied, deleted, waiting, left and failed', async () => {
    const t = await thread();
    const record = (action: string, state: string, ago = HOUR) => ({ automation: { action, state, reason: 'POSITIVE', decided_at: new Date(Date.now() - ago) } });
    const kept = [
      record('REPLY', 'DONE'),
      record('REPLY', 'DONE'),
      record('DELETE', 'DONE'),
      record('REPLY', 'AWAITING_APPROVAL'),
      record('NONE', 'SKIPPED'),
      record('REPLY', 'FAILED'),
      record('REPLY', 'DONE', 8 * 24 * HOUR),
    ];
    await Promise.all(kept.map((over) => comment(t.accountId, t.postId, 'INSTAGRAM', over)));
    await expect(commentAutomationStats()).resolves.toEqual({ replied: 2, deleted: 1, waiting: 1, left: 1, failed: 1 });
    await expect(socialInboxResolvers.SocialCommentSettings.stats()).resolves.toMatchObject({ replied: 2 });
  });

  it('shows on the queue: a comment’s record and its filter, and nothing on a DM', async () => {
    const t = await thread('INSTAGRAM', { ...SPAM, removed_at: new Date(), removed_how: 'DELETE', removed_by_name: 'Comment automation', automation: { action: 'DELETE', state: 'DONE', reason: 'FLAGGED', decided_at: new Date(), run_id: 'r-9', error: '' } });
    await comment(t.accountId, t.postId, 'INSTAGRAM');
    await SocialConversationModel.create({ account_id: t.accountId, platform: 'INSTAGRAM', participant: { external_id: 'p1', username: 'asha' }, last_message_at: new Date(Date.now() - HOUR), last_message_text: 'Hi' });
    const done = await socialInboxResolvers.Query.socialInboxTable(undefined, { query: { filters: [{ field: 'automation_state', op: 'eq', value: 'DONE' }] } as never }, editor);
    expect(done.rows).toEqual([expect.objectContaining({ id: t.id, removed_how: 'DELETE', removed_by_name: 'Comment automation', automation: expect.objectContaining({ action: 'DELETE', state: 'DONE', run_id: null, due_at: null }) })]);
    const { rows } = await inboxItemsTable(null, 'ALL', SOMEONE.id);
    expect(rows.find((row) => row.id === t.id)).toMatchObject({ ai_reason: 'Selling followers', removed_how: 'DELETE', removed_at: expect.any(String), automation: { state: 'DONE' } });
    expect(rows.find((row) => row.kind === 'DM')).toMatchObject({ ai_reason: '', removed_at: null, removed_how: null, automation: null });
  });
});

describe('a new comment by webhook', () => {
  const body = (accountId: string, id: string) => ({
    object: 'instagram',
    entry: [{ id: accountId, time: 1_790_000_000, changes: [{ field: 'comments', value: { id, text: 'Nice!', from: { id: 'u-1', username: 'asha' }, media: { id: 'media-1' } } }] }],
  });

  it('is read by the AI when the automation needs its verdict, even with the rating of new messages off', async () => {
    const a = await account();
    await SocialSettingsModel.updateOne({ key: 'default' }, { $set: { auto_triage: false } }, { upsert: true });
    resetSocialSettingsCache();
    await processMetaWebhook(body(a.external_id, 'wh-1'));
    expect(analyzePendingComments).not.toHaveBeenCalled();
    await settings();
    await processMetaWebhook(body(a.external_id, 'wh-2'));
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(analyzePendingComments).toHaveBeenCalledTimes(1);
  });
});
