import { CAMPAIGN_CHANNELS, CAMPAIGN_STATES, isSocialChannel, type CampaignChannel } from '@modules/crm/marketing/campaigns/campaign.types';
import type { TimelinePoint } from '@modules/crm/marketing/campaigns/campaignEvent.service';
import { NETWORK } from '@modules/crm/marketing/campaigns/social/social.figures';
import { consoleLink } from './links';
import { dayTotals, seriesFromDays, type AnalyticsWindow } from './window';
import { sumBy } from './aggregates';
import { within } from './signals';
import {
  breakdown,
  fixedSlices,
  kpi,
  linkEverything,
  pct,
  tally,
  topSlices,
  total,
  trend,
  type AnalyticsBreakdown,
  type AnalyticsKpi,
  type AnalyticsLeaderboard,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import { countByState, loadEngagement, loadLeftOut, loadSentCampaigns, type SentCampaign } from './campaigns.data';

/**
 * Analytics > Campaigns: what every campaign that went out did, whichever its
 * channel. Messages (email, WhatsApp, the app) are sent to people and posts are
 * seen by whoever the network shows them to, so the two are counted apart.
 * A campaign counts in the period it started in, with its figures as they stand.
 */

const PAGE = consoleLink('marketing', '/campaigns');

/** Each channel by name, beside a campaign's own. */
const CHANNEL_NAMES: Readonly<Record<CampaignChannel, string>> = {
  EMAIL: 'Email',
  WHATSAPP: 'WhatsApp',
  NOTIFICATION: 'Notification',
  POPUP: 'Popup',
  STATUS: 'Status',
  ...NETWORK,
};

/** Each channel's list of campaigns in the Marketing console; one campaign is below it. */
const CHANNEL_PATHS: Readonly<Record<CampaignChannel, string>> = {
  EMAIL: '/campaigns/email',
  WHATSAPP: '/campaigns/whatsapp',
  NOTIFICATION: '/campaigns/app/notifications',
  POPUP: '/campaigns/app/popups',
  STATUS: '/campaigns/app/status',
  INSTAGRAM: '/campaigns/social/instagram',
  FACEBOOK: '/campaigns/social/facebook',
  THREADS: '/campaigns/social/threads',
  YOUTUBE: '/campaigns/social/youtube',
  LINKEDIN: '/campaigns/social/linkedin',
  X: '/campaigns/social/x',
};

const MESSAGE_CHANNELS = CAMPAIGN_CHANNELS.filter((channel) => !isSocialChannel(channel));
/** Channels and reasons are named by the console's own copy. */
const NO_NAMES: ReadonlyMap<string, string> = new Map();

type Figure = 'sent' | 'delivered' | 'opened' | 'clicked' | 'failed' | 'unsubscribed' | 'conversions' | 'revenue';
const sumOf = (rows: readonly SentCampaign[], figure: Figure) => total(rows.map((row) => row[figure]));
const isPost = (row: SentCampaign) => isSocialChannel(row.channel);
const isMessage = (row: SentCampaign) => !isPost(row);

function figures(rows: readonly SentCampaign[]) {
  const messages = rows.filter(isMessage);
  const posts = rows.filter(isPost);
  const sent = sumOf(messages, 'sent');
  const delivered = sumOf(messages, 'delivered');
  return {
    campaigns: rows.length,
    sent,
    delivered,
    delivery_rate: pct(delivered, sent),
    open_rate: pct(sumOf(messages, 'opened'), delivered),
    click_rate: pct(sumOf(messages, 'clicked'), delivered),
    failed: sumOf(messages, 'failed'),
    unsubscribed: sumOf(messages, 'unsubscribed'),
    posts: sumOf(posts, 'sent'),
    post_reach: sumOf(posts, 'opened'),
    conversions: sumOf(rows, 'conversions'),
    revenue: Math.round(sumOf(rows, 'revenue')),
  };
}

function campaignKpis(current: readonly SentCampaign[], previous: readonly SentCampaign[]): AnalyticsKpi[] {
  const now = figures(current);
  const before = figures(previous);
  const percent = { format: 'PERCENT' } as const;
  const worse = { higherIsBetter: false } as const;
  return [
    kpi('cmp_campaigns', now.campaigns, before.campaigns),
    kpi('cmp_sent', now.sent, before.sent),
    kpi('cmp_delivered', now.delivered, before.delivered),
    kpi('cmp_delivery_rate', now.delivery_rate, before.delivery_rate, percent),
    kpi('cmp_open_rate', now.open_rate, before.open_rate, percent),
    kpi('cmp_click_rate', now.click_rate, before.click_rate, percent),
    kpi('cmp_failed', now.failed, before.failed, worse),
    kpi('cmp_unsubscribed', now.unsubscribed, before.unsubscribed, worse),
    kpi('cmp_posts', now.posts, before.posts),
    kpi('cmp_post_reach', now.post_reach, before.post_reach),
    kpi('cmp_conversions', now.conversions, before.conversions),
    kpi('cmp_revenue', now.revenue, before.revenue, { format: 'CURRENCY' }),
  ];
}

function campaignTrends(
  rows: readonly SentCampaign[],
  engagement: readonly TimelinePoint[],
  window: AnalyticsWindow
): AnalyticsTrend[] {
  const started = (campaigns: readonly SentCampaign[], valueOf: (row: SentCampaign) => number) =>
    seriesFromDays(
      dayTotals(campaigns, (row) => row.started_at, window.zone, valueOf),
      window
    );
  const did = (valueOf: (point: TimelinePoint) => number) =>
    seriesFromDays(
      engagement.map((point) => ({ _id: point.at, value: valueOf(point) })),
      window
    );
  const messages = rows.filter(isMessage);
  return [
    trend('cmp_messages', window, [
      { key: 'cmp_sent', values: started(messages, (row) => row.sent) },
      { key: 'cmp_delivered', values: started(messages, (row) => row.delivered) },
      { key: 'cmp_failed', values: started(messages, (row) => row.failed) },
    ]),
    trend('cmp_engagement', window, [
      { key: 'cmp_opened', values: did((point) => point.opened) },
      { key: 'cmp_clicked', values: did((point) => point.clicked) },
    ]),
    trend('cmp_launches', window, [
      { key: 'cmp_campaigns', values: started(rows, () => 1) },
      { key: 'cmp_posts', values: started(rows.filter(isPost), (row) => row.sent) },
    ]),
  ];
}

const channelOf = (row: SentCampaign) => row.channel;
const perChannel = (rows: readonly SentCampaign[], figure: Figure) => sumBy(rows, channelOf, (row) => row[figure]);

/** Opened out of delivered, for the channels that delivered something. */
function openRates(rows: readonly SentCampaign[]): Map<string, number> {
  return new Map(
    MESSAGE_CHANNELS.flatMap((channel): Array<[string, number]> => {
      const own = rows.filter((row) => row.channel === channel);
      const delivered = sumOf(own, 'delivered');
      return delivered > 0 ? [[channel, pct(sumOf(own, 'opened'), delivered)]] : [];
    })
  );
}

/** What the networks reported. One that reported nothing is left off, never drawn as a zero. */
const reported = (posts: readonly SentCampaign[]) =>
  new Map([...perChannel(posts, 'opened')].filter(([, reach]) => reach > 0));

function campaignBreakdowns(
  rows: readonly SentCampaign[],
  states: ReadonlyMap<string, number>,
  leftOut: ReadonlyMap<string, number>
): AnalyticsBreakdown[] {
  const channels = tally(rows.map(channelOf));
  const sent = perChannel(rows.filter(isMessage), 'sent');
  return [
    breakdown('cmp_by_channel', fixedSlices(CAMPAIGN_CHANNELS, channels)),
    breakdown('cmp_by_status', fixedSlices(CAMPAIGN_STATES, states), { scope: 'ALL_TIME', ordered: true }),
    breakdown('cmp_sent_by_channel', fixedSlices(MESSAGE_CHANNELS, sent)),
    breakdown('cmp_open_rate_by_channel', topSlices(openRates(rows), NO_NAMES), { format: 'PERCENT' }),
    breakdown('cmp_reach_by_network', topSlices(reported(rows.filter(isPost)), NO_NAMES)),
    breakdown('cmp_left_out', topSlices(leftOut, NO_NAMES)),
  ];
}

/** Ranked as the Campaigns dashboard ranks its best ones: what they led to, then clicks, then opens. */
const better = (a: SentCampaign, b: SentCampaign) =>
  b.conversions - a.conversions || b.clicked - a.clicked || b.opened - a.opened || a.name.localeCompare(b.name);

const didSomething = (row: SentCampaign) => row.conversions + row.clicked + row.opened > 0;

/** Who it got to and who opened it. A post is sent to nobody, and a network that reports no reach leaves it unknown. */
const reachedAndOpened = (row: SentCampaign): Array<number | null> =>
  isPost(row) ? [null, row.opened || null] : [row.delivered, row.opened];

/** The ten campaigns that brought in the most. */
function campaignLeaderboard(rows: readonly SentCampaign[]): AnalyticsLeaderboard {
  const ranked = rows.filter(didSomething).sort(better).slice(0, 10);
  return {
    key: 'cmp_top_campaigns',
    columns: [
      { key: 'cmp_delivered', format: 'COUNT' },
      { key: 'cmp_opened', format: 'COUNT' },
      { key: 'cmp_clicked', format: 'COUNT' },
      { key: 'cmp_conversions', format: 'COUNT' },
      { key: 'cmp_revenue', format: 'CURRENCY' },
    ],
    rows: ranked.map((row) => ({
      id: row.campaign_id,
      name: row.name,
      caption: CHANNEL_NAMES[row.channel],
      link: consoleLink('marketing', `${CHANNEL_PATHS[row.channel]}/${row.campaign_id}`),
      values: [...reachedAndOpened(row), row.clicked, row.conversions, Math.round(row.revenue)],
    })),
  };
}

export async function campaignsAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const [campaigns, states, leftOut] = await Promise.all([
    loadSentCampaigns(window),
    countByState(),
    loadLeftOut(window.from, window.to),
  ]);
  const startedIn = (from: Date, to: Date) => within(campaigns, (row) => row.started_at, from, to);
  const current = startedIn(window.from, window.to);
  const engagement = await loadEngagement(current, window.from, window.to);
  return linkEverything(
    {
      kpis: campaignKpis(current, startedIn(window.prevFrom, window.prevTo)),
      trends: campaignTrends(current, engagement, window),
      breakdowns: campaignBreakdowns(current, states, leftOut),
      leaderboard: campaignLeaderboard(current),
    },
    PAGE
  );
}
