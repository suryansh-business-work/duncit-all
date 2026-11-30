/**
 * Social Profile Intelligence: what Duncit can read about another business or
 * creator account through the official Instagram Business Discovery API, and
 * what that content shows. Shared by CRM lead verification, the Marketing
 * portal's Social Intelligence page and MCP.
 *
 * Everything here is either a value Meta returned or a finding derived from
 * those values by the rules in socialIntel.content.ts / .engagement.ts. A
 * value Meta did not send is `null` — never 0 — so "unavailable" can never be
 * read as "none".
 */

/** Bumped whenever the rules that turn content into findings change, and stored on every finding they made. */
export const SOCIAL_INTEL_ENGINE_VERSION = '2.0.0';

export const INTEL_PROVIDER = 'INSTAGRAM_BUSINESS_DISCOVERY';

/**
 * Why a lookup could not settle something. API problems (the first six and
 * REAUTHORIZATION_REQUIRED) say nothing about the lead's quality; the
 * evidence ones (INSUFFICIENT / CONFLICTING / UNVERIFIABLE) describe the profile.
 */
export const INTEL_DIAGNOSTIC_CODES = [
  'API_RESTRICTED',
  'PERMISSION_MISSING',
  'TOKEN_EXPIRED',
  'RATE_LIMITED',
  'TEMPORARY_ERROR',
  'INSUFFICIENT_EVIDENCE',
  'CONFLICTING_EVIDENCE',
  'UNVERIFIABLE_PROFILE',
  'REAUTHORIZATION_REQUIRED',
] as const;
export type IntelDiagnosticCode = (typeof INTEL_DIAGNOSTIC_CODES)[number];

/** Codes that are about the connection or Meta, not the lead: earlier evidence is kept when one of these stops a check. */
export const API_DIAGNOSTICS: ReadonlySet<IntelDiagnosticCode> = new Set([
  'API_RESTRICTED',
  'PERMISSION_MISSING',
  'TOKEN_EXPIRED',
  'RATE_LIMITED',
  'TEMPORARY_ERROR',
  'REAUTHORIZATION_REQUIRED',
]);

export interface IntelDiagnostic {
  code: IntelDiagnosticCode;
  provider: string;
  /** Plain words for the reader; Meta's own text cut to a line, never a token. */
  message: string;
  meta_code: number | null;
  meta_subcode: number | null;
  /** Meta's fbtrace_id for the failed request, for a support ticket. */
  trace_id: string | null;
  /** Worth trying again later (rate limit, Meta-side blip). */
  retryable: boolean;
  at: string;
}

/** A profile as Business Discovery returns it. */
export interface IntelProfile {
  ig_user_id: string | null;
  username: string;
  name: string;
  biography: string;
  website: string;
  profile_picture_url: string;
  followers: number | null;
  follows: number | null;
  media_count: number | null;
}

/** One post, reel or carousel. Counts are null when Meta did not send them (likes hidden, or the field is unavailable). */
export interface IntelMedia {
  id: string;
  caption: string;
  media_type: string;
  media_product_type: string;
  permalink: string;
  timestamp: string | null;
  like_count: number | null;
  comments_count: number | null;
}

export type IntelLookupStatus = 'OK' | 'NOT_READABLE' | 'UNAVAILABLE';

/** One lookup: the profile and its recent media, where they came from, and what went wrong if anything did. */
export interface IntelLookup {
  username: string;
  /** OK: read. NOT_READABLE: Meta does not return this account (personal, private or no such username). UNAVAILABLE: the API could not be asked or failed. */
  status: IntelLookupStatus;
  profile: IntelProfile | null;
  media: IntelMedia[];
  /** Fields Meta refused for this app, so their values are unknown rather than empty. */
  fields_unavailable: string[];
  fetched_at: string | null;
  from_cache: boolean;
  /** An older snapshot shown because the fresh read failed. Checks never score from it. */
  stale: boolean;
  diagnostics: IntelDiagnostic[];
  /** The connected Duncit account the read went through (its handle and app), never its token. */
  via_account: { handle: string; provider: string } | null;
}

export type PostRole = 'ORGANIZER' | 'CO_HOST' | 'SPONSORED' | 'PROMOTION' | 'GENERAL' | 'UNCLEAR';
export type PostTiming = 'PAST' | 'UPCOMING' | 'UNKNOWN';

/** What the rules read in one caption. Every finding carries the words that triggered it. */
export interface PostSignals {
  media_id: string;
  permalink: string;
  timestamp: string | null;
  media_type: string;
  excerpt: string;
  hashtags: string[];
  mentions: string[];
  booking_links: string[];
  prices: string[];
  event: boolean;
  event_terms: string[];
  role: PostRole;
  role_cues: string[];
  timing: PostTiming;
  city_match: boolean;
  city_hashtag: boolean;
  collaboration: boolean;
  like_count: number | null;
  comments_count: number | null;
}

export interface ProfileSignals {
  bio_city_match: boolean;
  bio_booking_links: string[];
  /** Emails and phone numbers the account itself published in its bio — public contacts, not proof of who answers them. */
  bio_emails: string[];
  bio_phones: string[];
  bio_event_terms: string[];
}

export type ConsistencyLabel = 'REGULAR' | 'IRREGULAR' | 'SPARSE' | 'UNKNOWN';
export type EngagementAnomaly = 'HIGH_RATE' | 'COMMENT_HEAVY' | 'LIKE_SPIKE' | 'LIKES_HIDDEN';

export interface EngagementMetrics {
  sample_size: number;
  /** Posts whose like / comment count Meta sent. */
  with_likes: number;
  with_comments: number;
  avg_likes: number | null;
  avg_comments: number | null;
  median_likes: number | null;
  median_comments: number | null;
  /** (avg likes + avg comments) / followers × 100, two decimals; null when either side is unknown. */
  engagement_rate_pct: number | null;
  posts_last_30_days: number;
  posts_last_90_days: number;
  /** Over the span the sample covers; null with fewer than two dated posts. */
  posts_per_week: number | null;
  days_since_last_post: number | null;
  /** Whether the sample reaches back 90 days (or holds every post), so a low 90-day count is a fact rather than a short sample. */
  covers_90_days: boolean;
  consistency: ConsistencyLabel;
  anomalies: EngagementAnomaly[];
}

export interface IntelTotals {
  posts: number;
  event_posts: number;
  organizer_event_posts: number;
  ticketed_organizer_posts: number;
  promotion_posts: number;
  sponsored_posts: number;
  city_posts: number;
  city_hashtag_posts: number;
  collaboration_posts: number;
}

/** The analysis of one lookup for one lead (the lead's city decides the city findings). */
export interface IntelAnalysis {
  posts: PostSignals[];
  profile: ProfileSignals;
  engagement: EngagementMetrics;
  totals: IntelTotals;
  engine_version: string;
}

/** Who/where the lead is, so findings can be matched to it. */
export interface IntelLeadContext {
  username: string;
  city: string;
  area: string;
}
