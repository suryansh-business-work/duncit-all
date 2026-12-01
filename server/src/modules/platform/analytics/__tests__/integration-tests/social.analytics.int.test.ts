/**
 * Analytics > Social Media against a real database: connected accounts and
 * their audience as a level, what went out and how it did, how people who wrote
 * were answered, and what each chart leaves out.
 */
import { Types } from 'mongoose';
import {
  SocialAccountModel,
  SocialAccountSnapshotModel,
  SocialCommentModel,
  SocialPostModel,
} from '@modules/crm/marketing/social/social.model';
import { SocialScheduledPostModel } from '@modules/crm/marketing/social/social.publish.model';
import { SocialConversationModel, SocialMessageModel } from '@modules/crm/marketing/social/social.conversation.model';
import { SocialAutoReplyModel } from '@modules/crm/marketing/social/social.autoReply.model';
import { SocialPostQualityModel } from '@modules/crm/marketing/social/social.quality.model';
import { MarketingSocialCampaignModel } from '@modules/crm/marketing/campaigns/social/socialCampaign.model';
import { SocialPostInsightModel } from '@modules/crm/marketing/campaigns/social/socialPostInsight.model';
import { socialAnalytics } from '../../entity/social.analytics';
import { dayKeyIn, resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - HOUR);
const window = resolveWindow(30, NOW);
const dayAgo = (days: number) => dayKeyIn(ago(days), window.zone);

const insta = new Types.ObjectId();
const page = new Types.ObjectId();
const channel = new Types.ObjectId();
/** An account disconnected since: whatever is left of it counts nowhere. */
const gone = new Types.ObjectId().toHexString();
const [INSTA, PAGE] = [insta.toHexString(), page.toHexString()];

type Over = Record<string, unknown>;

const accounts = () =>
  SocialAccountModel.create([
    { _id: insta, provider: 'INSTAGRAM', platform: 'INSTAGRAM', external_id: 'i1', name: 'Duncit', followers: 1200, health_ok: true },
    { _id: page, provider: 'FACEBOOK', platform: 'FACEBOOK', external_id: 'f1', name: '', handle: 'duncit.page', followers: 300, health_ok: false },
    { _id: channel, provider: 'YOUTUBE', platform: 'YOUTUBE', external_id: 'y1', name: 'Duncit TV', followers: 50, status: 'EXPIRED' },
  ]);

const snapshot = (account_id: string, days: number, followers: number) =>
  SocialAccountSnapshotModel.create({ account_id, day: dayAgo(days), followers });
const synced = (account_id: string, external_id: string, at: Date, over: Over = {}) =>
  SocialPostModel.create({ account_id, platform: 'INSTAGRAM', external_id, published_at: at, ...over });
const planned = (status: string, over: Over = {}) => SocialScheduledPostModel.create({ text: 'Hi', status, ...over });
const message = (conversation_id: string, direction: 'IN' | 'OUT', at: Date, over: Over = {}) =>
  SocialMessageModel.create({ conversation_id, account_id: INSTA, direction, sent_at: at, status: direction === 'IN' ? 'RECEIVED' : 'SENT', ...over });
/** Mongoose writes `created_at` itself, so rows older than today are dated on the collection. */
const stored = (at: Date) => SocialMessageModel.collection.updateMany({ sent_at: at }, { $set: { created_at: at } });
const comment = (external_id: string, at: Date, over: Over = {}) =>
  SocialCommentModel.create({ account_id: INSTA, post_id: 'p', platform: 'INSTAGRAM', external_id, published_at: at, ...over });
const automation = (action: string, state: string, at: Date) => ({ action, state, reason: 'POSITIVE', decided_at: at });
const insight = (external_id: string, days: number, figures: Over, account_id = INSTA) =>
  SocialPostInsightModel.create({ account_id, platform: 'INSTAGRAM', external_id, day: dayAgo(days), figures, read_at: ago(days) });

const kpi = (body: EntityAnalyticsSections, key: string) => body.kpis.find((one) => one.key === key);
const slices = (body: EntityAnalyticsSections, key: string) =>
  Object.fromEntries((body.breakdowns.find((one) => one.key === key)?.slices ?? []).map((one) => [one.key, one.value]));
const series = (body: EntityAnalyticsSections, trendKey: string, key: string) =>
  body.trends.find((one) => one.key === trendKey)?.series.find((one) => one.key === key)?.values ?? [];
const sum = (values: readonly number[]) => values.reduce((all, value) => all + value, 0);

describe('socialAnalytics: accounts and their audience', () => {
  beforeEach(accounts);

  it('counts the accounts connected now, the ones that need somebody, and who follows them', async () => {
    const body = await socialAnalytics(window);
    expect(kpi(body, 'soc_connected')).toMatchObject({ value: 2, previous: null });
    // One has expired, and one is connected but failed its daily check.
    expect(kpi(body, 'soc_attention')).toMatchObject({ value: 2, previous: null, higher_is_better: false });
    expect(kpi(body, 'soc_followers')).toMatchObject({ value: 1550, previous: null });
    expect(body.breakdowns.find((one) => one.key === 'soc_accounts_by_network')?.scope).toBe('ALL_TIME');
    expect(slices(body, 'soc_accounts_by_network')).toEqual({ INSTAGRAM: 1, FACEBOOK: 1, THREADS: 0, YOUTUBE: 1, LINKEDIN: 0, X: 0 });
  });

  it('measures growth from one reading to another, never by adding days up', async () => {
    // Read before both periods, in the one before, and in this one.
    await snapshot(INSTA, 65, 900);
    await snapshot(INSTA, 45, 950);
    await snapshot(INSTA, 31, 1000);
    await snapshot(INSTA, 10, 1150);
    await snapshot(INSTA, 1, 1200);
    // Connected inside this period: it grew from its first reading.
    await snapshot(PAGE, 5, 280);
    await snapshot(PAGE, 2, 300);
    await snapshot(gone, 2, 9999);
    const body = await socialAnalytics(window);
    expect(kpi(body, 'soc_follower_growth')).toMatchObject({ value: 220, previous: 100 });
    const levels = series(body, 'soc_audience', 'soc_followers');
    // Carried on from the last reading, on days without one too.
    expect(levels[0]).toBe(1000);
    expect(levels.at(-1)).toBe(1500);
    expect(Math.max(...levels)).toBe(1500);
  });

  it('counts growth in the earlier period from its own first reading, when there was none before it', async () => {
    await snapshot(INSTA, 50, 100);
    await snapshot(INSTA, 35, 130);
    const body = await socialAnalytics(window);
    expect(kpi(body, 'soc_follower_growth')).toMatchObject({ value: 0, previous: 30 });
  });

  it('is a level at the end of each week when a longer period is drawn by the week', async () => {
    await snapshot(INSTA, 80, 100);
    await snapshot(INSTA, 1, 160);
    const body = await socialAnalytics(resolveWindow(90, NOW));
    const levels = series(body, 'soc_audience', 'soc_followers');
    // Nothing was known of the account in the first week.
    expect(levels[0]).toBe(0);
    expect(levels.at(-1)).toBe(160);
    // A week is never the sum of its days.
    expect(new Set(levels)).toEqual(new Set([0, 100, 160]));
  });

  it('ranks accounts by what their posts earned, and leaves views empty where the network reports none', async () => {
    await synced(INSTA, '1', ago(3), { engagement: 40, views: 500 });
    await synced(INSTA, '2', ago(2), { engagement: 10, views: null });
    await synced(PAGE, '3', ago(2), { engagement: 5 });
    await synced(PAGE, 'old', ago(40), { engagement: 999, views: 999 });
    await snapshot(INSTA, 31, 1000);
    await snapshot(INSTA, 1, 1200);
    const { leaderboard } = await socialAnalytics(window);
    expect(leaderboard).toMatchObject({ key: 'soc_top_accounts', link: { surface: 'marketing', path: '/settings/social-accounts' } });
    expect(leaderboard?.rows.map((row) => [row.name, row.caption, row.values])).toEqual([
      ['Duncit', 'Instagram', [50, 2, 500, 1200, 200]],
      ['duncit.page', 'Facebook', [5, 1, null, 300, 0]],
      ['Duncit TV', 'YouTube', [0, 0, null, 50, 0]],
    ]);
  });
});

describe('socialAnalytics: posts', () => {
  beforeEach(accounts);

  it('counts what went out from Duncit, even to some networks only, and where every post stands', async () => {
    await planned('PUBLISHED', { published_at: ago(1) });
    await planned('PARTIAL', { published_at: ago(2) });
    await planned('PUBLISHED', { published_at: ago(40) });
    await planned('FAILED', { scheduled_at: ago(1) });
    await planned('SCHEDULED', { scheduled_at: ago(-3), published_at: ago(1) });
    await planned('DRAFT');
    const body = await socialAnalytics(window);
    expect(kpi(body, 'soc_published')).toMatchObject({ value: 2, previous: 1 });
    expect(slices(body, 'soc_posts_by_status')).toEqual({ DRAFT: 1, PENDING_APPROVAL: 0, SCHEDULED: 1, PUBLISHING: 0, PUBLISHED: 2, PARTIAL: 1, FAILED: 1 });
  });

  it('adds up reactions on the day each post went out, for connected accounts only', async () => {
    await synced(INSTA, '1', ago(3), { engagement: 40, views: 500 });
    await synced(INSTA, '2', ago(40), { engagement: 7, views: 70 });
    await synced(gone, '3', ago(3), { engagement: 999, views: 999 });
    const body = await socialAnalytics(window);
    expect(kpi(body, 'soc_engagement')).toMatchObject({ value: 40, previous: 7 });
    expect(sum(series(body, 'soc_reactions', 'soc_engagement'))).toBe(40);
    expect(sum(series(body, 'soc_reactions', 'soc_views'))).toBe(500);
  });

  it('counts campaign posts noticed to be gone, each once, on the day it was noticed', async () => {
    const out = (post_id: string, gone_at: Date | null) => ({ post_id, account_id: INSTA, published_at: ago(70), gone_at });
    await MarketingSocialCampaignModel.create({
      campaign_id: 'c1',
      channel: 'INSTAGRAM',
      name: 'Diwali',
      published: [out('a', ago(2)), out('b', ago(1)), out('c', ago(40)), out('d', null), out('e', ago(90))],
    });
    await MarketingSocialCampaignModel.create({ campaign_id: 'c2', channel: 'X', name: 'Quiet', published: [out('f', null)] });
    const body = await socialAnalytics(window);
    expect(kpi(body, 'soc_deleted_posts')).toMatchObject({ value: 2, previous: 1, higher_is_better: false });
  });

  it('reads each post’s insights once, at its latest reading of the period', async () => {
    await insight('1', 5, { reach: 100, likes: 5, avg_watch_s: 12 });
    await insight('1', 1, { reach: 180, likes: 9, avg_watch_s: 14 });
    await insight('2', 2, { reach: 20, saves: 3 });
    // Nothing the network gave, the account's own day, before the period, and an account gone since.
    await insight('3', 1, {});
    await insight('', 1, { reach: 5000 });
    await insight('4', 40, { reach: 5000 });
    await insight('5', 1, { reach: 5000 }, gone);
    const body = await socialAnalytics(window);
    expect(body.breakdowns.find((one) => one.key === 'soc_post_insights')?.slices.map((one) => [one.key, one.value])).toEqual([
      ['reach', 200],
      ['likes', 9],
      ['saves', 3],
    ]);
  });

  it('bands the posts whose quality was checked in the period', async () => {
    const check = (post_id: string, score: number, at: Date) =>
      SocialPostQualityModel.create({ kind: 'PLANNED', post_id, score, judged_hash: 'x', checked_at: at });
    await check('a', 0, ago(1));
    await check('b', 40, ago(1));
    await check('c', 79, ago(1));
    await check('d', 80, ago(1));
    await check('e', 100, ago(1));
    await check('f', 100, ago(31));
    const body = await socialAnalytics(window);
    expect(slices(body, 'soc_post_quality')).toEqual({ quality_0: 1, quality_40: 1, quality_60: 1, quality_80: 2 });
  });
});

describe('socialAnalytics: people who wrote', () => {
  beforeEach(accounts);

  it('counts messages both ways, and how long people waited for an answer', async () => {
    const at = (days: number, hours: number) => new Date(ago(days).getTime() + hours * HOUR);
    // Two messages and one answer: the wait is from the second.
    await message('chat1', 'IN', at(5, 0));
    await message('chat1', 'IN', at(5, 1));
    await message('chat1', 'OUT', at(5, 3));
    // Another two answers: only the first of them follows the person.
    await message('chat2', 'IN', at(4, 0));
    await message('chat2', 'OUT', at(4, 4));
    await message('chat2', 'OUT', at(4, 5));
    // Not answered yet, never sent, taken back, and a chat we began.
    await message('chat3', 'IN', at(2, 0));
    await message('chat3', 'OUT', at(2, 1), { status: 'FAILED' });
    await message('chat3', 'OUT', at(2, 2), { deleted_at: NOW });
    await message('chat4', 'OUT', at(1, 0));
    // The period before: one answer, an hour later. And a message from before both.
    await message('chat5', 'IN', at(40, 0));
    await message('chat5', 'OUT', at(40, 1));
    await message('chat6', 'IN', at(90, 0));
    await Promise.all([5, 4, 2, 1, 40, 90].flatMap((days) => [0, 1, 2, 3, 4, 5].map((hours) => stored(at(days, hours)))));
    const body = await socialAnalytics(window);

    expect(kpi(body, 'soc_messages')).toMatchObject({ value: 4, previous: 1 });
    expect(sum(series(body, 'soc_inbox', 'soc_messages'))).toBe(4);
    expect(sum(series(body, 'soc_inbox', 'soc_replies'))).toBe(4);
    expect(kpi(body, 'soc_reply_time')).toMatchObject({ value: 3 * HOUR, previous: HOUR, format: 'DURATION', higher_is_better: false });
  });

  it('never measures a wait across the two periods', async () => {
    await message('chat', 'IN', ago(31));
    await stored(ago(31));
    await message('chat', 'OUT', ago(29));
    const body = await socialAnalytics(window);
    expect(kpi(body, 'soc_reply_time')).toMatchObject({ value: 0, previous: 0 });
  });

  it('counts the chats nobody has read, however many messages are in them', async () => {
    const chat = (external_id: string, unread_count: number) =>
      SocialConversationModel.create({ account_id: INSTA, platform: 'INSTAGRAM', participant: { external_id }, unread_count });
    await chat('a', 3);
    await chat('b', 1);
    await chat('c', 0);
    const body = await socialAnalytics(window);
    expect(kpi(body, 'soc_unread_chats')).toMatchObject({ value: 2, previous: null, higher_is_better: false });
  });

  it('counts comments by where they stand and how they read, one the AI has not read among them', async () => {
    await comment('1', ago(1), { status: 'OPEN', ai_sentiment: 'POSITIVE' });
    await comment('2', ago(2), { status: 'REPLIED', ai_sentiment: 'POSITIVE' });
    await comment('3', ago(2), { status: 'DONE', ai_sentiment: 'NEGATIVE' });
    await comment('4', ago(3), { status: 'SPAM' });
    await comment('5', ago(40));
    await comment('6', ago(1), { account_id: gone });
    const body = await socialAnalytics(window);
    expect(kpi(body, 'soc_comments')).toMatchObject({ value: 4, previous: 1 });
    expect(sum(series(body, 'soc_inbox', 'soc_comments'))).toBe(4);
    expect(slices(body, 'soc_comment_status')).toEqual({ OPEN: 1, REPLIED: 1, DONE: 1, SPAM: 1 });
    expect(slices(body, 'soc_comment_feeling')).toEqual({ POSITIVE: 2, NEUTRAL: 0, NEGATIVE: 1, none: 1 });
  });

  it('counts replies that went out by themselves, in chats and on comments', async () => {
    const reply = async (trigger_key: string, status: string, at: Date, over: Over = {}) => {
      const doc = await SocialAutoReplyModel.create({ trigger_key, rule_id: 'r', kind: 'KEYWORD', account_id: INSTA, text: 'Hi', status, ...over });
      await SocialAutoReplyModel.collection.updateOne({ _id: doc._id }, { $set: { created_at: at } });
    };
    await reply('a', 'SENT', ago(1));
    await reply('b', 'SENT', ago(2), { kind: 'AI_CHAT' });
    await reply('c', 'SENT', ago(40));
    await reply('d', 'FAILED', ago(1));
    await reply('e', 'AWAITING_APPROVAL', ago(1));
    await reply('f', 'SENT', ago(1), { account_id: gone });
    await comment('1', ago(3), { automation: automation('REPLY', 'DONE', ago(1)) });
    await comment('2', ago(3), { automation: automation('REPLY', 'SKIPPED', ago(1)) });
    await comment('3', ago(3), { automation: automation('DELETE', 'DONE', ago(1)) });
    await comment('4', ago(45), { automation: automation('REPLY', 'DONE', ago(44)) });
    const body = await socialAnalytics(window);
    expect(kpi(body, 'soc_auto_replies')).toMatchObject({ value: 3, previous: 2 });
  });
});

describe('socialAnalytics: the page', () => {
  it('links every widget to the Marketing console', async () => {
    const body = await socialAnalytics(window);
    expect(body.link).toEqual({ surface: 'marketing', path: '/analytics/social' });
    expect([...body.kpis, ...body.trends, ...body.breakdowns].every((one) => one.link)).toBe(true);
    expect(kpi(body, 'soc_unread_chats')?.link).toEqual({ surface: 'marketing', path: '/dms' });
    expect(kpi(body, 'soc_comments')?.link).toEqual({ surface: 'marketing', path: '/dms/comments' });
  });

  it('is all zeroes, not an error, with nothing connected', async () => {
    const body = await socialAnalytics(window);
    expect(body.kpis.every((one) => one.value === 0 && !one.previous)).toBe(true);
    expect(body.trends.flatMap((one) => one.series.flatMap((line) => line.values)).every((value) => value === 0)).toBe(true);
    expect(body.breakdowns.flatMap((one) => one.slices).every((one) => one.value === 0)).toBe(true);
    expect(body.leaderboard?.rows).toEqual([]);
  });
});
