import { isOwnEvent, isTicketed } from '@modules/crm/marketing/socialIntel/socialIntel.content';
import type { PostSignals } from '@modules/crm/marketing/socialIntel/socialIntel.types';
import { firstSources, type EvidenceConfidence, type EvidenceMethod } from './leadQuality.evidence';
import type { AutoCheck } from './leadQuality.rules';
import { profileUrl, type SocialRead } from './leadQuality.socialChecks';

/**
 * What a deep verification found on the lead's Instagram, signal by signal,
 * whatever the published scoring model checks automatically. The CRM shows
 * these beside the items so a person can record evidence from them, and MCP
 * reads them as evidence gaps — a finding never moves a score by itself.
 *
 *  - FACT: a number Meta returned (followers, likes, post dates).
 *  - INFERENCE: what the content rules read in the account's own words.
 * Followers are never offered as community members, and a phone number in a
 * bio is a public contact, not proof of who the admin is.
 */

export const FINDING_SIGNALS = [
  'PROFILE',
  'CITY',
  'OWN_EVENTS',
  'EVENT_PROMOTIONS',
  'TICKETED_EVENTS',
  'BOOKING_LINK',
  'LOCAL_HASHTAGS',
  'COLLABORATIONS',
  'ENGAGEMENT',
  'POSTING',
  'PUBLIC_CONTACT',
] as const;
export type FindingSignal = (typeof FINDING_SIGNALS)[number];
export type FindingStatus = 'FOUND' | 'NOT_FOUND' | 'REVIEW';
export type FindingKind = 'FACT' | 'INFERENCE';

export interface SocialFinding {
  signal: FindingSignal;
  status: FindingStatus;
  kind: FindingKind;
  summary: string;
  source_urls: string[];
  confidence: EvidenceConfidence;
  method: EvidenceMethod;
  /** The automatic checks that read this signal, so the settings page can suggest one. */
  related_checks: AutoCheck[];
}

const links = (posts: readonly PostSignals[]) => firstSources(posts.map((p) => p.permalink));

function finding(signal: FindingSignal, status: FindingStatus, summary: string, extra: Partial<SocialFinding> = {}): SocialFinding {
  return { signal, status, kind: 'INFERENCE', summary, source_urls: [], confidence: 'MEDIUM', method: 'RULES', related_checks: [], ...extra };
}

function postFinding(signal: FindingSignal, posts: readonly PostSignals[], sample: number, found: string, missing: string, related: AutoCheck[]): SocialFinding {
  if (posts.length === 0) return finding(signal, 'NOT_FOUND', missing.replace('{sample}', String(sample)), { related_checks: related });
  return finding(signal, 'FOUND', found.replace('{count}', String(posts.length)).replace('{sample}', String(sample)), { source_urls: links(posts), related_checks: related });
}

type Analysed = { handle: string; url: string; sample: number; read: SocialRead & { analysis: NonNullable<SocialRead['analysis']> } };

function profileFinding({ handle, url, read }: Analysed): SocialFinding {
  const p = read.lookup.profile;
  const followers = p?.followers ?? 'an unknown number of';
  return finding('PROFILE', 'FOUND', `@${handle} is a readable business or creator account "${p?.name ?? ''}" with ${followers} followers and ${p?.media_count ?? '?'} posts. Followers are an audience, not evidence of community members.`, {
    kind: 'FACT',
    confidence: 'HIGH',
    method: 'API_METRIC',
    source_urls: [url],
    related_checks: ['INSTAGRAM_BUSINESS_PROFILE', 'INSTAGRAM_FOLLOWERS_MIN'],
  });
}

function cityFinding({ url, sample, read }: Analysed, place: string): SocialFinding {
  const related: AutoCheck[] = ['INSTAGRAM_CITY_MATCH'];
  if (!place) return finding('CITY', 'NOT_FOUND', 'The lead has no city to compare with.', { confidence: 'LOW', related_checks: related });
  if (read.analysis.profile.bio_city_match) return finding('CITY', 'FOUND', `The bio or username names ${place}.`, { source_urls: [url], related_checks: related });
  const posts = read.analysis.posts.filter((p) => p.city_match);
  if (posts.length === 0) return finding('CITY', 'NOT_FOUND', `Neither the bio nor the last ${sample} posts name ${place}.`, { related_checks: related });
  return finding('CITY', 'FOUND', `${posts.length} of the last ${sample} posts name ${place}.`, { source_urls: links(posts), related_checks: related });
}

function promotionsFinding({ sample, read }: Analysed): SocialFinding {
  const promos = read.analysis.posts.filter((p) => p.event && p.role === 'PROMOTION');
  if (promos.length === 0) return finding('EVENT_PROMOTIONS', 'NOT_FOUND', `None of the last ${sample} posts promote another organiser's event.`);
  return finding('EVENT_PROMOTIONS', 'REVIEW', `${promos.length} of the last ${sample} posts promote events credited to other organisers; they are not counted as hosting.`, { source_urls: links(promos) });
}

function bookingFinding({ url, read }: Analysed): SocialFinding {
  const own = read.analysis.posts.filter((p) => isOwnEvent(p) && p.booking_links.length > 0);
  const all = firstSources([...read.analysis.profile.bio_booking_links, ...own.flatMap((p) => p.booking_links)]);
  const related: AutoCheck[] = ['INSTAGRAM_BOOKING_LINK'];
  if (all.length === 0) return finding('BOOKING_LINK', 'NOT_FOUND', 'No booking or registration link in the bio or the account’s own event posts.', { related_checks: related });
  return finding('BOOKING_LINK', 'FOUND', `Booking or registration links: ${all.join(', ')}.`, { source_urls: own.length > 0 ? links(own) : [url], related_checks: related });
}

function engagementFinding({ url, sample, read }: Analysed): SocialFinding {
  const e = read.analysis.engagement;
  const how = { kind: 'FACT' as const, method: 'API_METRIC' as const, related_checks: ['INSTAGRAM_ENGAGEMENT_RATE' as const] };
  if (e.engagement_rate_pct === null) {
    return finding('ENGAGEMENT', 'NOT_FOUND', `Engagement could not be measured over ${sample} posts: likes or comments are hidden, or followers are unknown.`, how);
  }
  const base = `Engagement rate ${e.engagement_rate_pct}% over ${sample} posts (avg ${e.avg_likes} likes, ${e.avg_comments} comments; median ${e.median_likes} likes)`;
  if (e.anomalies.length > 0) return finding('ENGAGEMENT', 'REVIEW', `${base}; flagged: ${e.anomalies.join(', ')}.`, { ...how, source_urls: [url] });
  return finding('ENGAGEMENT', 'FOUND', `${base}.`, { ...how, source_urls: [url] });
}

function postingFinding({ url, read }: Analysed): SocialFinding {
  const e = read.analysis.engagement;
  return finding('POSTING', e.posts_last_90_days > 0 ? 'FOUND' : 'NOT_FOUND', `${e.posts_last_90_days} posts in the last 90 days, ${e.posts_last_30_days} in the last 30; last post ${e.days_since_last_post ?? '?'} days ago; ${e.consistency.toLowerCase()} rhythm.`, {
    kind: 'FACT',
    confidence: 'HIGH',
    method: 'API_METRIC',
    source_urls: [url],
    related_checks: ['INSTAGRAM_RECENT_POST_DAYS', 'INSTAGRAM_POSTING_CONSISTENCY'],
  });
}

function contactFinding({ url, read }: Analysed): SocialFinding {
  const contacts = [...read.analysis.profile.bio_emails, ...read.analysis.profile.bio_phones];
  if (contacts.length === 0) return finding('PUBLIC_CONTACT', 'NOT_FOUND', 'The bio publishes no email or phone number.', { confidence: 'LOW' });
  return finding('PUBLIC_CONTACT', 'REVIEW', `The bio publishes ${contacts.join(', ')}. It is the account’s public contact; who answers it is not verified.`, { confidence: 'LOW', source_urls: [url] });
}

/** Every signal of one analysed read. Empty when the profile could not be read. */
export function socialFindings(read: SocialRead, place: string): SocialFinding[] {
  const { lookup, analysis } = read;
  if (!lookup.profile || !analysis) return [];
  const handle = lookup.profile.username;
  const posts = analysis.posts;
  const ctx: Analysed = { handle, url: profileUrl(handle), sample: posts.length, read: { lookup, analysis } };
  const sample = posts.length;
  return [
    profileFinding(ctx),
    cityFinding(ctx, place),
    postFinding('OWN_EVENTS', posts.filter(isOwnEvent), sample, '{count} of the last {sample} posts announce or recap events the account itself organised or co-hosted.', 'None of the last {sample} posts show an event the account itself organised.', ['INSTAGRAM_EVENT_POSTS']),
    promotionsFinding(ctx),
    postFinding('TICKETED_EVENTS', posts.filter(isTicketed), sample, '{count} of the account’s own event posts name a price or booking link.', 'None of the account’s own event posts in the last {sample} name a price or booking link.', ['INSTAGRAM_TICKETED_EVENTS']),
    bookingFinding(ctx),
    postFinding('LOCAL_HASHTAGS', posts.filter((p) => p.city_hashtag), sample, '{count} of the last {sample} posts use hashtags naming the lead’s city.', 'None of the last {sample} posts use a hashtag naming the lead’s city.', ['INSTAGRAM_LOCAL_HASHTAGS']),
    postFinding('COLLABORATIONS', posts.filter((p) => p.collaboration), sample, '{count} of the last {sample} posts name a collaboration with another account.', 'None of the last {sample} posts name a collaboration.', ['INSTAGRAM_COLLABORATIONS']),
    engagementFinding(ctx),
    postingFinding(ctx),
    contactFinding(ctx),
  ];
}
