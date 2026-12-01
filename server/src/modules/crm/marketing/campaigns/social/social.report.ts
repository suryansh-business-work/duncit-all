import { followerSeries, sentimentCounts } from '../../social/social.analytics';
import { SocialAccountModel, SocialPostModel } from '../../social/social.model';
import type { SocialAccountStatus } from '../../social/social.types';
import { campaignSettings } from '../campaignSettings.service';
import { DAY_MS, type SocialChannel } from '../campaign.types';
import { ACCOUNT_METRICS, type SocialMetric } from './insights/insight.types';
import { clicksByDay, type DayClicks } from './social.clicks';
import { addUp, engagementRate, figuresView } from './social.figures';
import { notFound } from '../campaign.input';
import { today } from './social.reader';
import { socialCampaignById } from './social.service';
import type { CampaignLinkDoc, SocialCampaignDoc } from './socialCampaign.model';
import { SocialPostInsightModel, type SocialPostInsightDoc } from './socialPostInsight.model';

/** Everything a campaign's networks, links and accounts say of it: in all, by post, by day, by link and by account. */

const iso = (value: Date | null | undefined): string | null => (value ? value.toISOString() : null);

/** What grows by the day. */
const TREND = ['views', 'reach', 'engagement', 'likes', 'comments', 'shares', 'saves', 'link_clicks'] as const satisfies readonly SocialMetric[];
type TrendMetric = (typeof TREND)[number];

/** A long campaign's chart ends somewhere. */
const MAX_DAYS = 400;

const noonOf = (day: string): number => Date.parse(`${day}T12:00:00Z`);

function daysBetween(first: string, last: string): string[] {
  const count = (noonOf(last) - noonOf(first)) / DAY_MS + 1;
  return Array.from({ length: Math.min(MAX_DAYS, count) }, (_, index) => new Date(noonOf(first) + index * DAY_MS).toISOString().slice(0, 10));
}

type Gains = Map<string, Partial<Record<TrendMetric, number>>>;

/** What each day added: a network tells totals, so a day is what it has over the day last read. */
function gainsByDay(snapshots: readonly SocialPostInsightDoc[]): Gains {
  const before = new Map<string, SocialPostInsightDoc['figures']>();
  const gains: Gains = new Map();
  for (const { account_id, external_id, day, figures } of snapshots) {
    const key = `${account_id}:${external_id}`;
    const last = before.get(key) ?? {};
    const sums = gains.get(day) ?? {};
    for (const metric of TREND) {
      const value = figures[metric];
      if (value !== undefined) sums[metric] = (sums[metric] ?? 0) + value - (last[metric] ?? 0);
    }
    gains.set(day, sums);
    before.set(key, { ...last, ...figures });
  }
  return gains;
}

const QUIET: DayClicks = { clicks: 0, visitors: 0 };

export type TrendPoint = Record<TrendMetric, number | null> & DayClicks & { day: string; followers: number | null };

const gained = (gains: Partial<Record<TrendMetric, number>>) => Object.fromEntries(TREND.map((metric) => [metric, gains[metric] ?? null])) as Record<TrendMetric, number | null>;

/** The campaign day by day, from its first post to the last day anything was heard. */
export async function trendOf(doc: SocialCampaignDoc): Promise<TrendPoint[]> {
  if (doc.published.length === 0) return [];
  const [snapshots, clicks] = await Promise.all([
    SocialPostInsightModel.find({ campaign_id: doc.campaign_id }).sort({ day: 1 }).lean<SocialPostInsightDoc[]>(),
    clicksByDay(doc.links.map((link) => link.short_link_id)),
  ]);
  const gains = gainsByDay(snapshots);
  const first = today(new Date(Math.min(...doc.published.map((post) => post.published_at.getTime()))));
  const [last] = [first, ...gains.keys(), ...clicks.keys()].sort((a, b) => b.localeCompare(a));
  const days = daysBetween(first, last);
  const followers = await followerSeries(days, doc.account_ids);
  return days.map((day, index) => ({
    day,
    ...gained(gains.get(day) ?? {}),
    ...(clicks.get(day) ?? QUIET),
    followers: followers[index],
  }));
}

/** A link as it is listed, with what it brought. */
export const linkView = ({ last_at, ...link }: CampaignLinkDoc) => ({ ...link, last_at: iso(last_at) });

const postsView = (doc: SocialCampaignDoc, names: ReadonlyMap<string, string>) =>
  doc.published.map((post) => ({
    post_id: post.post_id,
    account_id: post.account_id,
    account_name: names.get(post.account_id) ?? '',
    text: post.text,
    media_url: post.media_url,
    permalink: post.permalink,
    published_at: post.published_at.toISOString(),
    read_at: iso(post.read_at),
    last_seen_at: iso(post.seen_at),
    deleted_at: iso(post.gone_at),
    deletion_acknowledged_at: iso(post.acknowledged_at),
    engagement_rate: engagementRate(post.figures),
    figures: figuresView(doc.channel, 'post', post, [post]),
  }));

interface AccountRow {
  _id: unknown;
  name?: string;
  handle?: string;
  avatar_url?: string;
  status: SocialAccountStatus;
  followers?: number;
}

async function accountsOf(doc: SocialCampaignDoc): Promise<Map<string, AccountRow>> {
  const rows = await SocialAccountModel.find({ _id: { $in: doc.account_ids } }).select('name handle avatar_url status followers').lean<AccountRow[]>();
  return new Map(rows.map((row) => [String(row._id), row]));
}

/** What each account itself did on the days since the campaign started. */
async function accountDays(doc: SocialCampaignDoc): Promise<Map<string, SocialPostInsightDoc[]>> {
  const since = today(doc.started_at ?? new Date());
  const rows = await SocialPostInsightModel.find({ account_id: { $in: doc.account_ids }, external_id: '', day: { $gte: since } }).sort({ day: 1 }).lean<SocialPostInsightDoc[]>();
  const byAccount = new Map<string, SocialPostInsightDoc[]>();
  for (const row of rows) byAccount.set(row.account_id, [...(byAccount.get(row.account_id) ?? []), row]);
  return byAccount;
}

const dayView = ({ day, figures }: SocialPostInsightDoc) => ({ day, ...Object.fromEntries(ACCOUNT_METRICS.map((metric) => [metric, figures[metric] ?? null])) });

/** Each account it goes out on, as it is now and as it was at launch. One disconnected since keeps its name and its days. */
async function accountsView(doc: SocialCampaignDoc, rows: ReadonlyMap<string, AccountRow>) {
  const days = await accountDays(doc);
  const atLaunch = new Map(doc.accounts.map((account) => [account.account_id, account]));
  return doc.account_ids.map((account_id) => {
    const row = rows.get(account_id);
    const before = atLaunch.get(account_id);
    const read = days.get(account_id) ?? [];
    const followers = row?.followers ?? null;
    return {
      account_id,
      name: row?.name || before?.name || '',
      handle: row?.handle ?? '',
      avatar_url: row?.avatar_url ?? '',
      status: row?.status ?? null,
      followers,
      followers_at_launch: before?.followers ?? null,
      followers_gained: followers === null || !before ? null : followers - before.followers,
      figures: figuresView(doc.channel, 'account', addUp(read), read),
      days: read.map(dayView),
    };
  });
}

/** How the comments on its posts read, where the account's sync has brought them in. */
async function sentimentOf(doc: SocialCampaignDoc) {
  const keys = doc.published.filter((post) => post.external_id).map(({ account_id, external_id }) => ({ account_id, external_id }));
  const synced = keys.length > 0 ? await SocialPostModel.find({ $or: keys }).select('_id').lean() : [];
  return sentimentCounts({ post_id: { $in: synced.map((post) => String(post._id)) } });
}

/** When the networks are asked again; null once its posts are too old for that. */
async function nextRead(doc: SocialCampaignDoc, now: Date): Promise<Date | null> {
  const { social_sync_hours, social_insight_days } = await campaignSettings();
  const young = doc.published.some((post) => now.getTime() - post.published_at.getTime() <= social_insight_days * DAY_MS);
  if (!young) return null;
  return doc.figures_at ? new Date(doc.figures_at.getTime() + social_sync_hours * 60 * 60_000) : now;
}

export async function socialCampaignInsights(channel: SocialChannel, campaignId: string, now = new Date()) {
  const doc = await socialCampaignById(campaignId);
  if (doc.channel !== channel) throw notFound();
  const accounts = await accountsView(doc, await accountsOf(doc));
  const names = new Map(accounts.map((account) => [account.account_id, account.name]));
  const [trend, sentiment, next] = await Promise.all([trendOf(doc), sentimentOf(doc), nextRead(doc, now)]);
  return {
    id: doc.campaign_id,
    channel: doc.channel,
    read_at: iso(doc.figures_at),
    reading: doc.reading_at !== null,
    next_read_at: iso(next),
    engagement_rate: engagementRate(doc.figures),
    figures: figuresView(doc.channel, 'post', doc, doc.published),
    posts: postsView(doc, names),
    trend,
    links: doc.links.map(linkView),
    link_totals: { clicks: doc.click_count, people: doc.unique_click_count, conversions: doc.conversions, revenue: doc.revenue, read_at: iso(doc.conversions_at) },
    accounts,
    sentiment,
  };
}
