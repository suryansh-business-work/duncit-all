import type { DiscoveredProfile } from '@modules/crm/marketing/igLeads/igLead.types';
import { isOwnEvent, isTicketed } from '@modules/crm/marketing/socialIntel/socialIntel.content';
import { INTEL_PROVIDER, SOCIAL_INTEL_ENGINE_VERSION, type IntelAnalysis, type IntelLookup, type PostSignals } from '@modules/crm/marketing/socialIntel/socialIntel.types';
import { firstSources, observed, type CheckOutcome, type EvidenceConfidence, type EvidenceMethod, type ObservedMetric } from './leadQuality.evidence';
import type { LeadFacts } from './leadQuality.lead';
import type { AutoCheck, EvidenceStatus } from './leadQuality.rules';

/**
 * The Instagram checks: what a profile read through Business Discovery
 * settles about one quality item.
 *
 * VERIFIED needs the profile itself to show it (a count, a date, or the
 * account's own words in a caption). Content findings are never FAILED from
 * absence — the read covers recent posts only, so "not seen" stays PENDING.
 * Only measured facts (followers, days since a post, posting in a window the
 * read fully covers, an engagement rate) can fail. A post that promotes
 * someone else's event never counts as hosting.
 */

const DAY_MS = 86_400_000;
const PERCENT_SCALE = 100;
const CITY_POSTS_FOR_MATCH = 2;

export const profileUrl = (handle: string) => `https://www.instagram.com/${handle}/`;

export interface SocialRead {
  lookup: IntelLookup;
  analysis: IntelAnalysis | null;
}

export const SOCIAL_CONTENT_CHECKS: readonly AutoCheck[] = [
  'INSTAGRAM_EVENT_POSTS',
  'INSTAGRAM_TICKETED_EVENTS',
  'INSTAGRAM_LOCAL_HASHTAGS',
  'INSTAGRAM_CITY_MATCH',
  'INSTAGRAM_BOOKING_LINK',
  'INSTAGRAM_ENGAGEMENT_RATE',
  'INSTAGRAM_POSTING_CONSISTENCY',
  'INSTAGRAM_COLLABORATIONS',
];

export const isSocialContentCheck = (check: AutoCheck) => SOCIAL_CONTENT_CHECKS.includes(check);

function make(
  status: EvidenceStatus,
  evidence: string,
  source_url: string,
  how: { method: EvidenceMethod; confidence: EvidenceConfidence; observed?: ObservedMetric[]; sources?: string[]; published?: string | null }
): CheckOutcome {
  return {
    status,
    evidence,
    source_url,
    meta: {
      provider: INTEL_PROVIDER,
      method: how.method,
      confidence: how.confidence,
      observed: how.observed ?? [],
      sources: firstSources(how.sources ?? []),
      source_published_at: how.published ?? null,
      engine_version: SOCIAL_INTEL_ENGINE_VERSION,
    },
  };
}

/** The profile read as the older discovery shape, so the three profile checks read it the same way. */
export function toDiscovered(lookup: IntelLookup): DiscoveredProfile | null {
  const p = lookup.profile;
  if (!p) return null;
  const newest = lookup.media.find((m) => m.timestamp);
  return {
    username: p.username,
    name: p.name,
    bio: p.biography,
    website: p.website,
    followers: p.followers,
    follows: p.follows,
    media_count: p.media_count,
    profile_picture_url: p.profile_picture_url,
    last_post_at: newest?.timestamp ?? null,
    last_post_url: newest?.permalink ?? '',
  };
}

/** The three checks that read the profile alone (business account, followers, latest post). Wording kept from V1. */
export function profileOutcome(check: AutoCheck, threshold: number, profile: DiscoveredProfile, now: Date): CheckOutcome {
  const url = profileUrl(profile.username);
  const metrics = observed({ followers: profile.followers, media_count: profile.media_count, last_post_at: profile.last_post_at });
  const api = { method: 'API_METRIC' as const, confidence: 'HIGH' as const, observed: metrics };
  if (check === 'INSTAGRAM_BUSINESS_PROFILE') {
    return make('VERIFIED', `@${profile.username} is a readable Instagram business/creator account "${profile.name}" with ${profile.followers ?? '?'} followers and ${profile.media_count ?? '?'} posts.`, url, api);
  }
  if (check === 'INSTAGRAM_FOLLOWERS_MIN') {
    if (profile.followers === null) return make('PENDING', `Instagram did not report a follower count for @${profile.username}.`, url, api);
    return make(profile.followers >= threshold ? 'VERIFIED' : 'FAILED', `@${profile.username} has ${profile.followers} followers (needs ${threshold}).`, url, api);
  }
  if (!profile.last_post_at) {
    const none = profile.media_count === 0;
    return make(none ? 'FAILED' : 'PENDING', none ? `@${profile.username} has no posts.` : `Instagram did not report the latest post of @${profile.username}.`, url, api);
  }
  const ageDays = Math.floor((now.getTime() - new Date(profile.last_post_at).getTime()) / DAY_MS);
  return make(ageDays <= threshold ? 'VERIFIED' : 'FAILED', `@${profile.username} last posted ${ageDays} days ago (needs within ${threshold}).`, profile.last_post_url || url, {
    ...api,
    published: profile.last_post_at,
  });
}

const permalinks = (posts: readonly PostSignals[]) => posts.map((p) => p.permalink).filter(Boolean);
const newestTime = (posts: readonly PostSignals[]) => posts.find((p) => p.timestamp)?.timestamp ?? null;
const quote = (post: PostSignals | undefined) => (post?.excerpt ? ` Latest: "${post.excerpt.slice(0, 140)}"` : '');

interface ContentInput {
  handle: string;
  sample: number;
  threshold: number;
  analysis: IntelAnalysis;
  facts: LeadFacts;
}

/** A count of matching posts against the threshold: VERIFIED when met, PENDING otherwise (never FAILED from a sample). */
function countOutcome(input: ContentInput, matching: PostSignals[], what: string, extra = ''): CheckOutcome {
  const { handle, sample, threshold } = input;
  const met = matching.length >= threshold;
  const lead = met ? '' : 'Only ';
  const text = `${lead}${matching.length} of the last ${sample} posts of @${handle} ${what} (needs ${threshold}).${extra}${met ? quote(matching[0]) : ''}`;
  return make(met ? 'VERIFIED' : 'PENDING', text, matching[0]?.permalink || profileUrl(handle), {
    method: 'RULES',
    confidence: 'MEDIUM',
    observed: observed({ matching_posts: matching.length, sample_posts: sample, threshold }),
    sources: permalinks(matching),
    published: newestTime(matching),
  });
}

function eventPosts(input: ContentInput): CheckOutcome {
  const own = input.analysis.posts.filter(isOwnEvent);
  const promos = input.analysis.totals.promotion_posts;
  const note = promos > 0 ? ` ${promos} post(s) promoting other organisers' events were not counted.` : '';
  return countOutcome(input, own, 'announce or recap events the account itself organised or co-hosted', note);
}

function cityOutcome(input: ContentInput, mode: 'hashtags' | 'match'): CheckOutcome {
  const place = [input.facts.city, input.facts.area].filter(Boolean).join(' / ');
  if (!place) return make('PENDING', 'The lead has no city or locality to compare the profile with.', profileUrl(input.handle), { method: 'RULES', confidence: 'LOW' });
  if (mode === 'hashtags') {
    return countOutcome(input, input.analysis.posts.filter((p) => p.city_hashtag), `use hashtags naming ${place}`);
  }
  const posts = input.analysis.posts.filter((p) => p.city_match);
  if (input.analysis.profile.bio_city_match) {
    return make('VERIFIED', `The bio or username of @${input.handle} names ${place}.`, profileUrl(input.handle), { method: 'RULES', confidence: 'MEDIUM', sources: permalinks(posts) });
  }
  const met = posts.length >= CITY_POSTS_FOR_MATCH;
  return make(met ? 'VERIFIED' : 'PENDING', `${posts.length} of the last ${input.sample} posts of @${input.handle} name ${place}${met ? '' : ` (needs ${CITY_POSTS_FOR_MATCH}, or the bio)`}.`, posts[0]?.permalink || profileUrl(input.handle), {
    method: 'RULES',
    confidence: 'MEDIUM',
    observed: observed({ matching_posts: posts.length, sample_posts: input.sample }),
    sources: permalinks(posts),
    published: newestTime(posts),
  });
}

function bookingOutcome(input: ContentInput): CheckOutcome {
  const bio = input.analysis.profile.bio_booking_links;
  const posts = input.analysis.posts.filter((p) => isOwnEvent(p) && p.booking_links.length > 0);
  const links = [...bio, ...posts.flatMap((p) => p.booking_links)];
  if (links.length === 0) return make('PENDING', `No booking or registration link was found in the bio of @${input.handle} or its own event posts.`, profileUrl(input.handle), { method: 'RULES', confidence: 'MEDIUM' });
  const where = bio.length > 0 ? 'its bio or website' : 'its own event posts';
  return make('VERIFIED', `@${input.handle} links to booking or registration in ${where}: ${firstSources(links).join(', ')}.`, posts[0]?.permalink || profileUrl(input.handle), {
    method: 'RULES',
    confidence: 'MEDIUM',
    sources: permalinks(posts),
    published: newestTime(posts),
  });
}

function engagementOutcome(input: ContentInput): CheckOutcome {
  const e = input.analysis.engagement;
  const url = profileUrl(input.handle);
  const metrics = observed({ engagement_rate_pct: e.engagement_rate_pct, avg_likes: e.avg_likes, avg_comments: e.avg_comments, median_likes: e.median_likes, sample_posts: e.sample_size, anomalies: e.anomalies.join(' ') });
  const how = { method: 'API_METRIC' as const, confidence: 'MEDIUM' as const, observed: metrics };
  const needed = (input.threshold / PERCENT_SCALE).toFixed(2);
  if (e.engagement_rate_pct === null) return make('PENDING', `Engagement could not be measured for @${input.handle}: likes or comments are hidden, or followers are unknown.`, url, how);
  if (e.anomalies.length > 0) {
    return make('PENDING', `@${input.handle} engages at ${e.engagement_rate_pct}% over ${e.sample_size} posts, but ${e.anomalies.join(', ')} needs a person's look before it counts.`, url, how);
  }
  const met = Math.round(e.engagement_rate_pct * PERCENT_SCALE) >= input.threshold;
  const text = `@${input.handle} engages at ${e.engagement_rate_pct}% (avg ${e.avg_likes} likes, ${e.avg_comments} comments over ${e.sample_size} posts; needs ${needed}%).`;
  return make(met ? 'VERIFIED' : 'FAILED', met ? `${text} An evidence-based assessment with no anomaly found — not proof that every interaction is genuine.` : text, url, how);
}

/** Met → VERIFIED; short of it → FAILED only when the read covers the whole 90 days, else PENDING. */
function postingStatus(met: boolean, covers90: boolean): EvidenceStatus {
  if (met) return 'VERIFIED';
  return covers90 ? 'FAILED' : 'PENDING';
}

function postingOutcome(input: ContentInput): CheckOutcome {
  const e = input.analysis.engagement;
  const count = e.posts_last_90_days;
  const status = postingStatus(count >= input.threshold, e.covers_90_days);
  const short = status === 'PENDING' ? ' The read does not reach back 90 days.' : '';
  return make(status, `@${input.handle} posted ${count} times in the last 90 days (needs ${input.threshold}; ${e.consistency.toLowerCase()} rhythm).${short}`, profileUrl(input.handle), {
    method: 'API_METRIC',
    confidence: 'HIGH',
    observed: observed({ posts_last_90_days: count, posts_per_week: e.posts_per_week, days_since_last_post: e.days_since_last_post, consistency: e.consistency }),
  });
}

/** One content check's outcome from an analysed read. */
export function contentOutcome(check: AutoCheck, threshold: number, read: SocialRead, facts: LeadFacts): CheckOutcome | null {
  const { analysis, lookup } = read;
  if (!analysis || !lookup.profile) return null;
  const input: ContentInput = { handle: lookup.profile.username, sample: analysis.posts.length, threshold, analysis, facts };
  if (analysis.posts.length === 0 && check !== 'INSTAGRAM_CITY_MATCH' && check !== 'INSTAGRAM_BOOKING_LINK') {
    return make('PENDING', `No recent posts of @${input.handle} could be read.`, profileUrl(input.handle), { method: 'RULES', confidence: 'LOW' });
  }
  switch (check) {
    case 'INSTAGRAM_EVENT_POSTS':
      return eventPosts(input);
    case 'INSTAGRAM_TICKETED_EVENTS':
      return countOutcome(input, analysis.posts.filter(isTicketed), 'announce their own events with a price or booking link');
    case 'INSTAGRAM_LOCAL_HASHTAGS':
      return cityOutcome(input, 'hashtags');
    case 'INSTAGRAM_CITY_MATCH':
      return cityOutcome(input, 'match');
    case 'INSTAGRAM_BOOKING_LINK':
      return bookingOutcome(input);
    case 'INSTAGRAM_ENGAGEMENT_RATE':
      return engagementOutcome(input);
    case 'INSTAGRAM_POSTING_CONSISTENCY':
      return postingOutcome(input);
    case 'INSTAGRAM_COLLABORATIONS':
      return countOutcome(input, analysis.posts.filter((p) => p.collaboration), 'name a collaboration with another account');
    default:
      return null;
  }
}
