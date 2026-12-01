/**
 * Marketing › Competitors: the words every file of the module shares.
 *
 * A BUSINESS is one line of Duncit's own work (pods, the store, venues…), with
 * its own accounts and its own competitors. A SOURCE is one public place a
 * subject shows up: an account, a channel, a website, a WhatsApp group, a store
 * listing or a reference link. The same readers read both sides, so the two are
 * measured in the same way.
 *
 * A value nobody published is null, never 0: "unknown" must not read as "none".
 */

export const SOURCE_KINDS = [
  'INSTAGRAM',
  'YOUTUBE',
  'WEBSITE',
  'FACEBOOK',
  'THREADS',
  'X',
  'LINKEDIN',
  'PINTEREST',
  'TELEGRAM',
  'WHATSAPP_GROUP',
  'GOOGLE_PLACE',
  'PLAY_STORE',
  'APP_STORE',
  'REFERENCE',
] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

/** Whose source it is: a competitor's, or Duncit's own for one business. */
export const SOURCE_OWNERS = ['COMPETITOR', 'OWN'] as const;
export type SourceOwner = (typeof SOURCE_OWNERS)[number];

/** PARTIAL: read, with something missing (the message says what). UNREADABLE: the network does not let it be read. */
export const SOURCE_STATUSES = ['NEW', 'OK', 'PARTIAL', 'UNREADABLE', 'FAILED'] as const;
export type SourceStatus = (typeof SOURCE_STATUSES)[number];

/** How the figures were read, so nobody takes a search snippet for a network's own number. */
export const READ_WAYS = ['OFFICIAL_API', 'CONNECTED_ACCOUNT', 'PUBLIC_PAGE', 'WEB_SEARCH', 'WHATSAPP'] as const;
export type ReadWay = (typeof READ_WAYS)[number];

export const ITEM_KINDS = ['POST', 'VIDEO', 'PAGE', 'MESSAGE', 'RESULT'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export const COMPETITOR_STATUSES = ['ACTIVE', 'PAUSED', 'ARCHIVED'] as const;
export type CompetitorStatus = (typeof COMPETITOR_STATUSES)[number];

/** How a competitor or a source came to be: added by a person, or found on the internet. */
export const ORIGINS = ['MANUAL', 'FOUND'] as const;
export type Origin = (typeof ORIGINS)[number];

export const DIMENSIONS = ['REACH', 'ENGAGEMENT', 'ACTIVITY', 'GROWTH', 'CONTENT', 'WEB', 'REPUTATION', 'COMMUNITY'] as const;
export type Dimension = (typeof DIMENSIONS)[number];

export type DimensionWeights = Record<Dimension, number>;

/** What each dimension counts for when a business has not set its own weights. */
export const DEFAULT_WEIGHTS: Readonly<DimensionWeights> = {
  REACH: 20,
  ENGAGEMENT: 20,
  ACTIVITY: 15,
  GROWTH: 10,
  CONTENT: 10,
  WEB: 10,
  REPUTATION: 10,
  COMMUNITY: 5,
};

export const SUGGESTION_STATUSES = ['NEW', 'PLANNED', 'IN_PROGRESS', 'DONE', 'DISMISSED'] as const;
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number];

export const SUGGESTION_AREAS = ['CONTENT', 'ADS', 'OFFER', 'PRODUCT', 'COMMUNITY', 'PARTNERSHIP', 'WEBSITE', 'SEO', 'REPUTATION', 'OTHER'] as const;
export type SuggestionArea = (typeof SUGGESTION_AREAS)[number];

export const LEVELS = ['LOW', 'MEDIUM', 'HIGH'] as const;
export type Level = (typeof LEVELS)[number];

export const CANDIDATE_STATUSES = ['NEW', 'ADDED', 'DISMISSED'] as const;
export type CandidateStatus = (typeof CANDIDATE_STATUSES)[number];

export const JOB_STATUSES = ['RUNNING', 'DONE', 'FAILED'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

/** Every figure a read can bring; METRIC_KEYS is the list, SourceMetrics the shape. */
export const METRIC_KEYS = [
  'followers',
  'posts_total',
  'posts_30d',
  'posts_per_week',
  'days_since_last_post',
  'engagement_rate_pct',
  'avg_likes',
  'avg_comments',
  'avg_views',
  /** Share of the recent posts that are video, 0-100. */
  'video_share_pct',
  /** How many different formats the recent posts use. */
  'formats',
  'rating',
  'rating_count',
  'members',
  'messages_per_week',
  'pages',
  /** 0-100 from the website checks. */
  'web_score',
] as const;
export type MetricKey = (typeof METRIC_KEYS)[number];

/** What one read of a source measured. */
export type SourceMetrics = Record<MetricKey, number | null>;

export const metricsOf = (known: Partial<SourceMetrics> = {}): SourceMetrics => {
  const metrics = {} as SourceMetrics;
  for (const key of METRIC_KEYS) metrics[key] = known[key] ?? null;
  return metrics;
};

/** One post, video, page or message a read brought back. */
export interface ReadItem {
  external_id: string;
  kind: ItemKind;
  title: string;
  text: string;
  url: string;
  media_type: string;
  published_at: Date | null;
  likes: number | null;
  comments: number | null;
  views: number | null;
  hashtags: string[];
}

export interface ReadProfile {
  name: string;
  bio: string;
  picture_url: string;
  website: string;
}

export interface SourceRead {
  status: Exclude<SourceStatus, 'NEW'>;
  read_by: ReadWay;
  /** Plain words: why it is partial, unreadable or failed; '' when nothing is missing. */
  message: string;
  profile: ReadProfile;
  metrics: SourceMetrics;
  items: ReadItem[];
  /** Accounts this place names as its own (a website's footer), as addresses. */
  links: string[];
  /** The website checks, by name: whether each one passed. */
  facts: Record<string, boolean>;
}

/** What a reader is given about a source. */
export interface ReadableSource {
  id: string;
  kind: SourceKind;
  url: string;
  handle: string;
  social_account_id: string;
  /** The subject's name and city: a place and a page are searched for by them. */
  subject: string;
  city: string;
}

export interface ReadOptions {
  posts: number;
  pages: number;
  messages: number;
  now: Date;
}

export type SourceReader = (source: ReadableSource, options: ReadOptions) => Promise<SourceRead>;

export const profileOf = (known: Partial<ReadProfile> = {}): ReadProfile => ({ name: '', bio: '', picture_url: '', website: '', ...known });

/** A read that brought nothing back, with why. */
export const noRead = (status: 'UNREADABLE' | 'FAILED', read_by: ReadWay, message: string): SourceRead => ({
  status,
  read_by,
  message,
  profile: profileOf(),
  metrics: metricsOf(),
  items: [],
  links: [],
  facts: {},
});

/** A read that worked; everything not given is unknown. */
export const readOf = (read_by: ReadWay, known: Partial<Omit<SourceRead, 'read_by' | 'metrics' | 'profile'>> & { metrics?: Partial<SourceMetrics>; profile?: Partial<ReadProfile> }): SourceRead => ({
  status: known.message ? 'PARTIAL' : 'OK',
  message: '',
  items: [],
  links: [],
  facts: {},
  ...known,
  read_by,
  profile: profileOf(known.profile),
  metrics: metricsOf(known.metrics),
});

/** Whether a lease is still held. */
export const isHeld = (until: Date | null | undefined): boolean => Boolean(until && new Date(until).getTime() > Date.now());

export const LIMITS = {
  name: { min: 2, max: 80 },
  description: 1000,
  notes: 2000,
  keyword: 60,
  keywords: 30,
  city: 60,
  cities: 30,
  link: 500,
  label: 80,
  brief: 500,
  businesses: 20,
  competitors: 100,
  sources: 25,
  suggestion_title: 160,
  suggestion_detail: 2000,
  bulk: 100,
} as const;
