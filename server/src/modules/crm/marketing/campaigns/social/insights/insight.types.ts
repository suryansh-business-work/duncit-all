import type { SocialAccountHandle, SocialAppCredentials, SocialMediaType, SocialPostType } from '../../../social/social.types';

/**
 * What a network tells about a post or an account, in the same words for every
 * network. Each figure is a count, except the two watch times, which are seconds.
 */
export const SOCIAL_METRICS = [
  'views',
  'reach',
  'engagement',
  'likes',
  'comments',
  'shares',
  'saves',
  'link_clicks',
  'post_clicks',
  'profile_visits',
  'follows',
  'video_views',
  'watch_time_s',
  'avg_watch_s',
] as const;
export type SocialMetric = (typeof SOCIAL_METRICS)[number];

/** The ones a network gives for a whole account, by the day. */
export const ACCOUNT_METRICS: readonly SocialMetric[] = ['views', 'reach', 'engagement', 'profile_visits', 'link_clicks', 'follows'];

/**
 * Why a figure is not there. A figure nobody gave is never a zero.
 *  - NOT_SUPPORTED      the network does not count it for this kind of post
 *  - MISSING_PERMISSION the connection was not given the permission
 *  - RECONNECT          the account's access has expired
 *  - DISCONNECTED       the account is no longer connected
 *  - NO_ACCOUNT         no account of the network is connected
 *  - NOT_CONFIGURED     the network's app is not set up
 *  - API_NOT_ENABLED    the API is switched off in the network's console
 *  - API_VERSION        the API version the app is pinned to was retired
 *  - ACCESS_LEVEL       the app's plan does not include it, or its credits ran out
 *  - TOO_OLD            the network keeps it for a while, and that has passed
 *  - NOT_ENOUGH_DATA    too few people for the network to say
 *  - NOT_YET            not reported yet
 *  - RATE_LIMITED       asked too often; it is asked again later
 *  - POST_NOT_FOUND     the network no longer has the post
 *  - NO_POST_ID         the network never said which post this became
 *  - UNAVAILABLE        no answer, or one that could not be read
 */
export const METRIC_GAPS = [
  'NOT_SUPPORTED',
  'MISSING_PERMISSION',
  'RECONNECT',
  'DISCONNECTED',
  'NO_ACCOUNT',
  'NOT_CONFIGURED',
  'API_NOT_ENABLED',
  'API_VERSION',
  'ACCESS_LEVEL',
  'TOO_OLD',
  'NOT_ENOUGH_DATA',
  'NOT_YET',
  'RATE_LIMITED',
  'POST_NOT_FOUND',
  'NO_POST_ID',
  'UNAVAILABLE',
] as const;
export type MetricGap = (typeof METRIC_GAPS)[number];

export type Figures = Partial<Record<SocialMetric, number>>;
export type Gaps = Partial<Record<SocialMetric, MetricGap>>;

/** What was read of one post, or of one account on one day: each figure, or why there is none. */
export interface Reading {
  figures: Figures;
  gaps: Gaps;
}

/** A connected account, opened for reading. */
export interface InsightAccount {
  handle: SocialAccountHandle;
  /** What the connection was granted; empty when that was never recorded. */
  scopes: readonly string[];
  creds: SocialAppCredentials;
}

/** One published post, as the network knows it. */
export interface InsightPost {
  external_id: string;
  published_at: Date;
  post_type: SocialPostType;
  media_type: SocialMediaType | null;
}

/** A day in the admin's time zone, with where it starts and ends. */
export interface InsightDay {
  /** yyyy-MM-dd. */
  key: string;
  start: Date;
  end: Date;
}

/** A permission that opens a figure; any one of these will do, and none means it is public. */
export type Needs = Partial<Record<SocialMetric, readonly string[]>>;

/**
 * Whether the network still has a post. One it could not be asked about is not
 * known, and never taken for gone.
 */
export type Presence = 'THERE' | 'GONE' | 'UNKNOWN';

/** One network's own insights API. Neither read ever throws: what could not be read says why. Both are asked about at least one thing. */
export interface NetworkInsights {
  /** The figures the network gives for a post, and what each needs. */
  post: Needs;
  /** The figures it gives for an account, and what each needs. */
  account: Needs;
  /** By the network's id of the post, which every post asked about has. */
  readPostInsights(account: InsightAccount, posts: readonly InsightPost[], now: Date): Promise<Map<string, Reading>>;
  /** By day. */
  readAccountInsights(account: InsightAccount, days: readonly InsightDay[]): Promise<Map<string, Reading>>;
  /** Ask for the posts themselves, by the network's id. Never throws either; a post that is not in the answer is not known. */
  lookUp(account: InsightAccount, posts: readonly InsightPost[]): Promise<Map<string, Presence>>;
}
