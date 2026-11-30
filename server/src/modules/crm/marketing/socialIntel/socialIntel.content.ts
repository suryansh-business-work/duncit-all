import { extractEmails, extractPhones } from '../igLeads/igLead.contacts';
import type { IntelLeadContext, IntelMedia, IntelProfile, PostRole, PostSignals, PostTiming, ProfileSignals } from './socialIntel.types';

/**
 * Deterministic content rules: what a caption or bio says, read word for word.
 * No AI, no network — the same text always gives the same signals, and every
 * signal keeps the words that triggered it so a person can see why.
 *
 * The hard line: a post only counts as the account's own event when the
 * account says so ("we are hosting", "join us", "organised by @itself"). A
 * caption that credits someone else ("hosted by @other", "#repost") is a
 * promotion, and a caption with both kinds of cue is UNCLEAR — neither
 * earns hosting credit.
 */

/** The vocabulary an admin may extend in Social Intelligence settings. */
export interface ContentVocabulary {
  booking_domains: readonly string[];
  event_terms: readonly string[];
}

const EXCERPT = 220;
const MAX_LIST = 10;
const MIN_CITY = 3;

/** Phrases (compared on normalised words) that say the account itself runs the event. */
const ORGANIZER_CUES = [
  'we are hosting',
  'we re hosting',
  'we are organising',
  'we are organizing',
  'we are back with',
  'we present',
  'we bring you',
  'we invite you',
  'join us',
  'our workshop',
  'our event',
  'our show',
  'our play',
  'our next',
  'our upcoming',
  'our first',
  'our meetup',
  'hosted by us',
  'organised by us',
  'organized by us',
  'presented by us',
];
/** Phrases that credit the event to someone else, or repost it. */
const PROMOTION_CUES = ['repost', 'regram', 'reposted', 'shoutout', 'shout out', 'check out', 'do check', 'go watch', 'catch them'];
const SPONSORED_CUES = ['paid partnership', 'sponsored by', 'sponsored post'];
/** Hashtags that disclose a paid post (#ad alone is too short to trust as a word in a sentence). */
const SPONSORED_TAGS = ['ad', 'ads', 'sponsored', 'paidpartnership', 'advertisement'];
const COHOST_CUES = ['in collaboration with', 'in collab with', 'collaboration with', 'co hosted', 'cohosted', 'co hosting', 'in association with', 'partnered with', 'together with'];
const PAST_CUES = ['thank you for coming', 'thanks for coming', 'what a night', 'was a success', 'houseful', 'house full', 'sold out', 'glimpses', 'memories from', 'throwback', 'last night', 'last week', 'yesterday', 'recap', 'highlights from'];
const UPCOMING_CUES = ['coming soon', 'this saturday', 'this sunday', 'this weekend', 'tomorrow', 'register now', 'book now', 'book your', 'limited seats', 'save the date', 'upcoming', 'tickets live', 'registrations open'];

/** "hosted by @x" / "organised by @x" / "presented by @x" / "curated by @x": whose event it says it is. */
const CREDIT = /(?:hosted|organi[sz]ed|presented|curated)\s{1,3}by\s{1,3}@([a-z0-9._]{1,30})/gi;
/** A raw "via @x" or "x @y" credit (lower-cased caption). */
const RAW_PROMOTION = ['via @'];
const HASHTAG = /#([\p{L}\p{N}_]{1,80})/gu;
const MENTION = /(?<![\w.@])@([a-z0-9._]{1,30})/gi;
const URL_TOKEN = /https?:\/\/[^\s<>"'`]{1,300}/gi;
const RUPEE_BEFORE = /(?:₹|\brs\.?|\binr)\s?\d[\d,]{0,8}/gi;
const RUPEE_AFTER = /\b\d[\d,]{1,8}\s?(?:\/-|rupees\b)/gi;

const uniq = (values: readonly string[], limit = MAX_LIST) => [...new Set(values)].slice(0, limit);

/** Lower-case words with single spaces and a space at each end, so `includes(' term ')` matches whole words only. */
export function normalise(value: string): string {
  return ` ${value.toLowerCase().replaceAll(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
}

const phrase = (term: string) => normalise(term);

/** The phrases from `list` that appear as whole words in `normalised` text. */
export function cuesIn(normalised: string, list: readonly string[]): string[] {
  return list.filter((term) => {
    const wanted = phrase(term);
    return wanted.trim().length > 0 && normalised.includes(wanted);
  });
}

const matchAll = (text: string, pattern: RegExp, group = 0) => [...text.matchAll(pattern)].map((m) => m[group] ?? '');

export const hashtagsOf = (caption: string) => uniq(matchAll(caption, HASHTAG, 1).map((tag) => tag.toLowerCase()), 30);

export const mentionsOf = (caption: string) => uniq(matchAll(caption, MENTION, 1).map((h) => h.toLowerCase().replace(/\.+$/, '')), 20);

export const pricesOf = (caption: string) => uniq([...matchAll(caption, RUPEE_BEFORE), ...matchAll(caption, RUPEE_AFTER)].map((p) => p.trim()));

/** Links to a known booking or registration platform: full URLs and bare `domain/path` words alike. */
export function bookingLinksOf(text: string, domains: readonly string[]): string[] {
  const words = [...matchAll(text, URL_TOKEN), ...text.split(/\s+/)];
  const lowerDomains = domains.map((d) => d.toLowerCase()).filter(Boolean);
  const found = words
    .map((word) => word.replace(/[).,!?]+$/, ''))
    .filter((word) => lowerDomains.some((domain) => word.toLowerCase().includes(domain)));
  return uniq(found.map((word) => (/^https?:\/\//i.test(word) ? word : `https://${word}`)), 5);
}

/** The lead's city (and locality) as whole words, and as they appear inside hashtags (#lucknowtheatre). */
function cityTokens(context: IntelLeadContext): string[] {
  return [context.city, context.area]
    .map((value) => value.toLowerCase().replaceAll(/[^\p{L}\p{N}]+/gu, ''))
    .filter((token) => token.length >= MIN_CITY);
}

function cityWords(context: IntelLeadContext): string[] {
  return [context.city, context.area].map((value) => normalise(value)).filter((value) => value.trim().length >= MIN_CITY);
}

export function mentionsCity(normalised: string, context: IntelLeadContext): boolean {
  return cityWords(context).some((word) => normalised.includes(word));
}

export function hashtagsMentionCity(hashtags: readonly string[], context: IntelLeadContext): boolean {
  const tokens = cityTokens(context);
  return tokens.length > 0 && hashtags.some((tag) => tokens.some((token) => tag.includes(token)));
}

function timingOf(normalised: string): PostTiming {
  const past = cuesIn(normalised, PAST_CUES).length > 0;
  const upcoming = cuesIn(normalised, UPCOMING_CUES).length > 0;
  if (past === upcoming) return 'UNKNOWN';
  return past ? 'PAST' : 'UPCOMING';
}

interface RoleInput {
  event: boolean;
  organizer: string[];
  promotion: string[];
  sponsored: string[];
  cohost: string[];
  otherMentions: string[];
}

/** Whose event the post says it is. Order matters: a paid post is SPONSORED before anything else. */
export function roleOf(input: RoleInput): PostRole {
  if (!input.event) return 'GENERAL';
  if (input.sponsored.length > 0) return 'SPONSORED';
  const organizer = input.organizer.length > 0;
  const promotion = input.promotion.length > 0;
  if (promotion) return organizer ? 'UNCLEAR' : 'PROMOTION';
  if (input.cohost.length > 0 && input.otherMentions.length > 0) return 'CO_HOST';
  return organizer ? 'ORGANIZER' : 'UNCLEAR';
}

/** Everything the rules read in one post. `self` is the profile's own username, so "hosted by @self" counts as its own. */
export function postSignals(media: IntelMedia, context: IntelLeadContext, vocabulary: ContentVocabulary): PostSignals {
  const caption = media.caption ?? '';
  const lower = caption.toLowerCase();
  const words = normalise(caption);
  const self = context.username.toLowerCase();
  const hashtags = hashtagsOf(caption);
  const mentions = mentionsOf(caption);
  const otherMentions = mentions.filter((handle) => handle !== self);
  const credits = matchAll(caption, CREDIT, 1).map((h) => h.toLowerCase());
  const creditsOther = credits.filter((handle) => handle !== self);
  const creditsSelf = credits.includes(self);
  const eventTerms = cuesIn(words, vocabulary.event_terms);
  const organizer = [...cuesIn(words, ORGANIZER_CUES), ...(creditsSelf ? [`by @${self}`] : [])];
  const promotion = [
    ...cuesIn(words, PROMOTION_CUES),
    ...RAW_PROMOTION.filter((cue) => lower.includes(cue)),
    ...(creditsSelf ? [] : creditsOther.map((handle) => `by @${handle}`)),
  ];
  const sponsored = [...cuesIn(words, SPONSORED_CUES), ...hashtags.filter((tag) => SPONSORED_TAGS.includes(tag)).map((tag) => `#${tag}`)];
  const cohost = cuesIn(words, COHOST_CUES);
  const role = roleOf({ event: eventTerms.length > 0, organizer, promotion, sponsored, cohost, otherMentions });
  const cues = { ORGANIZER: organizer, CO_HOST: cohost, SPONSORED: sponsored, PROMOTION: promotion, UNCLEAR: [...organizer, ...promotion], GENERAL: [] };
  return {
    media_id: media.id,
    permalink: media.permalink,
    timestamp: media.timestamp,
    media_type: media.media_product_type || media.media_type,
    excerpt: caption.replaceAll(/\s+/g, ' ').trim().slice(0, EXCERPT),
    hashtags,
    mentions,
    booking_links: bookingLinksOf(caption, vocabulary.booking_domains),
    prices: pricesOf(caption),
    event: eventTerms.length > 0,
    event_terms: eventTerms,
    role,
    role_cues: uniq(cues[role]),
    timing: timingOf(words),
    city_match: mentionsCity(words, context) || hashtagsMentionCity(hashtags, context),
    city_hashtag: hashtagsMentionCity(hashtags, context),
    collaboration: cohost.length > 0 && otherMentions.length > 0,
    like_count: media.like_count,
    comments_count: media.comments_count,
  };
}

/** What the account wrote about itself: its bio and website. */
export function profileSignals(profile: IntelProfile, context: IntelLeadContext, vocabulary: ContentVocabulary): ProfileSignals {
  const bio = `${profile.biography} ${profile.website}`;
  const words = normalise(`${profile.name} ${profile.biography}`);
  return {
    bio_city_match: mentionsCity(words, context) || hashtagsMentionCity([profile.username.toLowerCase()], context),
    bio_booking_links: bookingLinksOf(bio, vocabulary.booking_domains),
    bio_emails: extractEmails(profile.biography),
    bio_phones: extractPhones(profile.biography),
    bio_event_terms: cuesIn(words, vocabulary.event_terms),
  };
}

/** A post the account itself organised or co-hosted (the only kinds that earn hosting credit). */
export const isOwnEvent = (post: PostSignals) => post.event && (post.role === 'ORGANIZER' || post.role === 'CO_HOST');

/** An own event that names a price or a booking link. */
export const isTicketed = (post: PostSignals) => isOwnEvent(post) && (post.prices.length > 0 || post.booking_links.length > 0);
