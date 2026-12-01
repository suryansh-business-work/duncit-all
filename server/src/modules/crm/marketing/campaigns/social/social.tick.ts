import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { SocialScheduledPostModel } from '../../social/social.publish.model';
import { campaignSettings } from '../campaignSettings.service';
import { DAY_MS, MINUTE_MS, type SocialChannel } from '../campaign.types';
import { checkPosts } from './social.presence';
import { lastDays, readAccount, readFigures } from './social.reader';
import { clicksKeptSince, followPosts, readLinks } from './social.refresh';
import { socialCampaignById } from './social.service';
import { MarketingSocialCampaignModel, type SocialCampaignDoc, type SocialCampaignStatus } from './socialCampaign.model';
import { SocialPostInsightModel } from './socialPostInsight.model';

/**
 * Keeping campaigns of posts up to date: where their posts are, what their links
 * brought, and what the networks say. Each run does a little of each, so no
 * network is asked about many things at once, and one that fails never stops
 * another.
 */

const HOUR_MS = 60 * MINUTE_MS;
export const SOCIAL_TICK_MS = MINUTE_MS;

const ON_THEIR_WAY: readonly SocialCampaignStatus[] = ['SCHEDULED', 'SENDING'];
/** Long enough that no change falls between two runs. */
const CHANGED_MS = 5 * MINUTE_MS;
const LINKS_EVERY_MS = 15 * MINUTE_MS;
/** How much one run reads; whatever is left is read by the next. */
const MAX_LINKS = 50;
const MAX_CAMPAIGNS = 5;
const MAX_ACCOUNTS = 10;

async function eachOf<T>(what: string, items: readonly T[], idOf: (item: T) => string, work: (item: T) => Promise<unknown>): Promise<void> {
  await inSequence(items, async (item) => {
    try {
      await work(item);
    } catch (error) {
      logs.server.error('campaigns', what, { error, id: idOf(item) });
    }
  });
}

const idOf = (doc: SocialCampaignDoc): string => doc.campaign_id;

/** Campaigns on their way, and any whose posts somebody or the publisher has just changed. */
async function followAll(now: Date): Promise<void> {
  const changed = await SocialScheduledPostModel.distinct('campaign_id', { campaign_id: { $gt: '' }, updated_at: { $gte: new Date(now.getTime() - CHANGED_MS) } });
  const docs = await MarketingSocialCampaignModel.find({ $or: [{ status: { $in: ON_THEIR_WAY } }, { campaign_id: { $in: changed } }] }).lean<SocialCampaignDoc[]>();
  await eachOf('social-follow', docs, idOf, (doc) => followPosts(doc, now));
}

/** What the links of campaigns that went out lately brought, a quarter of an hour after the last time. */
async function readDueLinks(now: Date, since: Date): Promise<void> {
  const kept = await clicksKeptSince(now);
  const stale = [{ conversions_at: null }, { conversions_at: { $lt: new Date(now.getTime() - LINKS_EVERY_MS) } }];
  const docs = await MarketingSocialCampaignModel.find({ started_at: { $gte: kept > since ? kept : since }, 'links.0': { $exists: true }, $or: stale })
    .sort({ conversions_at: 1 })
    .limit(MAX_LINKS)
    .lean<SocialCampaignDoc[]>();
  await eachOf('social-links', docs, idOf, (doc) => readLinks(doc, now));
}

const youngPosts = (since: Date) => ({ 'published.published_at': { $gte: since } });

/** Networks that bill each read, or allow few a day, are asked as often as their figures are. */
const SPARING: readonly SocialChannel[] = ['X', 'LINKEDIN'];
/** Whoever takes a post down mostly does so soon. */
const FIRST_DAY_EVERY_MS = 5 * MINUTE_MS;
const LATER_EVERY_MS = HOUR_MS;
const MAX_CHECKS = 10;

/** Whether the networks still have the posts, the longest unasked first. */
async function checkDuePosts(now: Date, since: Date, everyHours: number): Promise<void> {
  const before = (ms: number): Date => new Date(now.getTime() - ms);
  const unasked = (ms: number) => ({ $or: [{ checked_at: null }, { checked_at: { $lt: before(ms) } }] });
  const due = [
    { channel: { $nin: SPARING }, ...unasked(LATER_EVERY_MS) },
    { channel: { $nin: SPARING }, ...youngPosts(before(DAY_MS)), ...unasked(FIRST_DAY_EVERY_MS) },
    { channel: { $in: SPARING }, ...unasked(everyHours * HOUR_MS) },
  ];
  const docs = await MarketingSocialCampaignModel.find({ ...youngPosts(since), $or: due })
    .sort({ checked_at: 1 })
    .limit(MAX_CHECKS)
    .lean<SocialCampaignDoc[]>();
  await eachOf('social-presence', docs, idOf, (doc) => checkPosts(doc, now));
}

/** The figures of campaigns whose posts are young enough to grow, the longest unread first. */
async function readDueFigures(now: Date, since: Date, everyHours: number): Promise<void> {
  const stale = [{ figures_at: null }, { figures_at: { $lt: new Date(now.getTime() - everyHours * HOUR_MS) } }];
  const docs = await MarketingSocialCampaignModel.find({ ...youngPosts(since), $or: stale })
    .sort({ figures_at: 1 })
    .limit(MAX_CAMPAIGNS)
    .lean<SocialCampaignDoc[]>();
  await eachOf('social-figures', docs, idOf, (doc) => readFigures(doc.campaign_id, now));
}

interface DueAccount {
  _id: string;
  channel: SocialChannel;
}

/** The accounts behind those campaigns, once a day: whichever have no yesterday yet. */
async function readDueAccounts(now: Date, since: Date): Promise<void> {
  const accounts = await MarketingSocialCampaignModel.aggregate<DueAccount>([
    { $match: youngPosts(since) },
    { $unwind: '$account_ids' },
    { $group: { _id: '$account_ids', channel: { $first: '$channel' } } },
    { $sort: { _id: 1 } },
  ]);
  const [yesterday] = lastDays(now, 1);
  const read = await SocialPostInsightModel.distinct('account_id', { external_id: '', day: yesterday.key, account_id: { $in: accounts.map((account) => account._id) } });
  const due = accounts.filter((account) => !read.includes(account._id)).slice(0, MAX_ACCOUNTS);
  await eachOf('social-accounts', due, (account) => account._id, (account) => readAccount(account.channel, account._id, now));
}

/** How long an answer is fresh enough not to ask for again. */
const FRESH_MS = MINUTE_MS;

/** Everything about one campaign brought up to date, for somebody looking at it now. */
export async function refreshSocialCampaign(campaignId: string, now = new Date()): Promise<SocialCampaignDoc> {
  await followPosts(await socialCampaignById(campaignId), now);
  const doc = await socialCampaignById(campaignId);
  const isCountable = !doc.started_at || doc.started_at >= (await clicksKeptSince(now));
  if (doc.links.length > 0 && isCountable) await readLinks(doc, now);
  const isFresh = (at: Date | null | undefined): boolean => Boolean(at) && now.getTime() - Number(at) < FRESH_MS;
  // First whether they are still there: one that is gone is not asked for its figures.
  if (doc.published.length > 0 && !isFresh(doc.checked_at)) await checkPosts(doc, now);
  if (doc.published.length > 0 && !isFresh(doc.figures_at)) await readFigures(campaignId, now);
  return doc;
}

export async function runSocialTick(now = new Date()): Promise<void> {
  const { social_insight_days, social_sync_hours } = await campaignSettings();
  const since = new Date(now.getTime() - social_insight_days * DAY_MS);
  await followAll(now);
  await readDueLinks(now, since);
  await checkDuePosts(now, since, social_sync_hours);
  await readDueFigures(now, since, social_sync_hours);
  await readDueAccounts(now, since);
}
