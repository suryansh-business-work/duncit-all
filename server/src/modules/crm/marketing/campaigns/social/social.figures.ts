import type { SocialChannel } from '../campaign.types';
import { INSIGHTS } from './insights';
import { ACCOUNT_METRICS, SOCIAL_METRICS, type Figures, type Gaps, type MetricGap, type Reading, type SocialMetric } from './insights/insight.types';
import type { PublishedPost } from './socialCampaign.model';

/** Adding up what the networks gave, and saying in words why something is not there. */

type Read = Pick<PublishedPost, 'figures' | 'gaps'>;

const known = (posts: readonly Read[], metric: SocialMetric): number[] => posts.flatMap((post) => post.figures[metric] ?? []);

/** Which missing figure to speak of first: what somebody can do something about, then what comes by itself. */
const FIRST: readonly MetricGap[] = [
  'RECONNECT',
  'MISSING_PERMISSION',
  'API_NOT_ENABLED',
  'API_VERSION',
  'ACCESS_LEVEL',
  'NOT_CONFIGURED',
  'DISCONNECTED',
  'NO_ACCOUNT',
  'RATE_LIMITED',
  'UNAVAILABLE',
  'NOT_YET',
  'NOT_ENOUGH_DATA',
  'TOO_OLD',
  'NO_POST_ID',
  'POST_NOT_FOUND',
  'NOT_SUPPORTED',
];

/** Of several reasons, the one to speak of. */
export function foremost(gaps: readonly (MetricGap | null | undefined)[]): MetricGap {
  return FIRST.find((gap) => gaps.includes(gap)) ?? 'NOT_YET';
}

/** How long people watched on average, over posts some of which were watched far more than others. */
function averageWatch(posts: readonly Read[]): number | null {
  const watched = posts.flatMap(({ figures }) => (figures.avg_watch_s === undefined ? [] : [{ average: figures.avg_watch_s, plays: figures.video_views ?? figures.views ?? 1 }]));
  const plays = watched.reduce((sum, one) => sum + one.plays, 0);
  if (plays === 0) return null;
  return Math.round((watched.reduce((sum, one) => sum + one.average * one.plays, 0) / plays) * 10) / 10;
}

function total(posts: readonly Read[], metric: SocialMetric): number | null {
  if (metric === 'avg_watch_s') return averageWatch(posts);
  const values = known(posts, metric);
  return values.length > 0 ? Math.round(values.reduce((sum, value) => sum + value, 0) * 10) / 10 : null;
}

/** Every figure over several posts. One nobody gave is missing, and never a zero. */
export function addUp(posts: readonly Read[]): Reading {
  const figures: Figures = {};
  const gaps: Gaps = {};
  if (posts.length === 0) return { figures, gaps };
  for (const metric of SOCIAL_METRICS) {
    const value = total(posts, metric);
    if (value === null) gaps[metric] = foremost(posts.map((post) => post.gaps[metric]));
    else figures[metric] = value;
  }
  return { figures, gaps };
}

/** A newer reading over an older one. What a network no longer tells is kept as it last was. */
export function newer(old: Reading, read: Reading): Reading {
  const figures: Figures = { ...old.figures, ...read.figures };
  const missing = Object.entries(read.gaps).filter(([metric]) => figures[metric as SocialMetric] === undefined);
  return { figures, gaps: Object.fromEntries(missing) as Gaps };
}

/** People who did something, out of those who saw it: of the reach where a network gives one, else of the views. */
export function engagementRate({ engagement, reach, views }: Figures): number | null {
  const seen = reach ?? views;
  return engagement === undefined || !seen ? null : Math.round((engagement / seen) * 10_000) / 100;
}

export const NETWORK: Readonly<Record<SocialChannel, string>> = {
  INSTAGRAM: 'Instagram',
  FACEBOOK: 'Facebook',
  THREADS: 'Threads',
  YOUTUBE: 'YouTube',
  LINKEDIN: 'LinkedIn',
  X: 'X',
};

/** The permission each network's figures need, as its own console names it. */
const PERMISSION: Readonly<Record<SocialChannel, string>> = {
  INSTAGRAM: 'instagram_manage_insights',
  FACEBOOK: 'read_insights (and pages_manage_engagement for a video)',
  THREADS: 'threads_manage_insights',
  YOUTUBE: 'yt-analytics.readonly (YouTube Analytics)',
  LINKEDIN: 'rw_organization_admin',
  X: 'tweet.read',
};

const API_OFF: Readonly<Partial<Record<SocialChannel, string>>> = { YOUTUBE: 'Switch on the YouTube Analytics API in APIs & Services › Library of the Google Cloud project.' };

type Why = (channel: SocialChannel) => string;

const WHY: Readonly<Record<MetricGap, Why>> = {
  NOT_SUPPORTED: (channel) => `${NETWORK[channel]} does not count this here.`,
  MISSING_PERMISSION: (channel) => `The connection was not given ${PERMISSION[channel]}. Add it to the app in ${NETWORK[channel]}’s console, then reconnect the account under Settings › Social accounts to see this.`,
  RECONNECT: () => 'The account’s access has expired. Reconnect it under Settings › Social accounts to see this.',
  DISCONNECTED: () => 'The account is no longer connected, so its figures stay as they were.',
  NO_ACCOUNT: (channel) => `No ${NETWORK[channel]} account is connected. Connect one under Settings › Social accounts.`,
  NOT_CONFIGURED: (channel) => `Add the ${NETWORK[channel]} app under Tech › Environment Variables or Marketing › Settings › Integrations.`,
  API_NOT_ENABLED: (channel) => API_OFF[channel] ?? `An API this comes from is switched off in ${NETWORK[channel]}’s developer console. Switch it on there.`,
  API_VERSION: (channel) => `${NETWORK[channel]} has retired the API version in use. Set a newer one on its entry under Tech › Environment Variables.`,
  ACCESS_LEVEL: (channel) => `The app’s plan on ${NETWORK[channel]} does not include this, or its credits have run out. Check both in its developer console.`,
  TOO_OLD: (channel) => `${NETWORK[channel]} no longer keeps this for a post this old.`,
  NOT_ENOUGH_DATA: (channel) => `Too few people have seen it for ${NETWORK[channel]} to say.`,
  NOT_YET: (channel) => `${NETWORK[channel]} has not reported this yet. It can take up to three days.`,
  RATE_LIMITED: (channel) => `${NETWORK[channel]} is limiting how often it may be asked. It is asked again later.`,
  POST_NOT_FOUND: (channel) => `${NETWORK[channel]} no longer has this post.`,
  NO_POST_ID: (channel) => `${NETWORK[channel]} never said which post this became, so its figures cannot be read.`,
  UNAVAILABLE: (channel) => `${NETWORK[channel]} could not be reached. It is asked again later.`,
};

/** Why a figure is not there, and what to do about it. */
export const whyMissing = (channel: SocialChannel, gap: MetricGap): string => WHY[gap](channel);

export interface FigureView {
  metric: string;
  value: number | null;
  gap: MetricGap | null;
  why: string;
  posts: number;
}

type Subject = 'post' | 'account';
const METRICS: Readonly<Record<Subject, readonly SocialMetric[]>> = { post: SOCIAL_METRICS, account: ACCOUNT_METRICS };

/** Before anything was read: it will be, unless the network never counts it. */
const unread = (channel: SocialChannel, of: Subject, metric: SocialMetric): MetricGap => (INSIGHTS[channel][of][metric] ? 'NOT_YET' : 'NOT_SUPPORTED');

/** The figures of posts, or of an account's days, as every screen shows them: one by one, each with its value or its reason. */
export function figuresView(channel: SocialChannel, of: Subject, { figures, gaps }: Reading, read: readonly Read[]): FigureView[] {
  return METRICS[of].map((metric) => {
    const value = figures[metric] ?? null;
    const gap = value === null ? (gaps[metric] ?? unread(channel, of, metric)) : null;
    return { metric: metric.toUpperCase(), value, gap, why: gap ? whyMissing(channel, gap) : '', posts: known(read, metric).length };
  });
}
