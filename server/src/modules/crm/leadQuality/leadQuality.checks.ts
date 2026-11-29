import { logs } from '@observability/log';
import { fetchOpenGraph } from '@utils/open-graph';
import { findInstagramDuplicates, findLeadDuplicates } from '@modules/crm/leadDuplicate/leadDuplicate.service';
import { emailVerificationService } from '@modules/crm/emailVerification/emailVerification.service';
import { checkAndRecord } from '@modules/crm/emailVerification/emailVerification.check';
import { searchPlaces, serperReady, type PlaceHit } from '@modules/crm/marketing/igLeads/igLead.serper';
import type { DiscoveredProfile } from '@modules/crm/marketing/igLeads/igLead.types';
import { analyzeLookup } from '@modules/crm/marketing/socialIntel/socialIntel.analysis';
import { lookupProfile } from '@modules/crm/marketing/socialIntel/socialIntel.service';
import { loadSocialIntelSettings } from '@modules/crm/marketing/socialIntel/socialIntel.settings';
import type { IntelDiagnostic } from '@modules/crm/marketing/socialIntel/socialIntel.types';
import { LEAD_LABELS } from '@modules/crm/crm/leadModels';
import { observed, type CheckOutcome } from './leadQuality.evidence';
import type { LeadFacts } from './leadQuality.lead';
import type { AutoCheck, QualityItem } from './leadQuality.rules';
import { contentOutcome, isSocialContentCheck, profileOutcome, profileUrl, SOCIAL_CONTENT_CHECKS, toDiscovered, type SocialRead } from './leadQuality.socialChecks';

export type { CheckOutcome } from './leadQuality.evidence';

/**
 * The automatic checks: each one reads a real source and says VERIFIED or
 * FAILED only when that source settles it — anything less is PENDING with a
 * note saying why, never a guess. Database checks (CRM uniqueness, the Email
 * Verifier's records) always run; checks that call out (Instagram, Google
 * Maps, the website) run only when asked, because they spend API quota.
 *
 * When Instagram cannot be asked (no connected account, an expired token, a
 * rate limit, a Meta outage) the Instagram checks give NO outcome, so the
 * evidence an item already has is kept, and the reason is returned as a
 * diagnostic. API trouble is never scored as poor lead quality.
 */

export interface CheckRun {
  /** By item key. An item with no outcome keeps whatever it had. */
  outcomes: Map<string, CheckOutcome>;
  /** Checks that could not run, and why — shown to the person, never swallowed. */
  skipped: string[];
  /** Why the Instagram read could not settle something (API trouble or an unreadable profile). */
  diagnostics: IntelDiagnostic[];
  /** The analysed Instagram read, when one was made — the service keeps its findings. */
  social: SocialRead | null;
}

export interface CheckOptions {
  /** Also run the checks that call Instagram, Google Maps or the lead's website. */
  external: boolean;
  /** Who the Email Verifier records the check against. */
  actor: { id: string; email: string };
  now?: Date;
  /** Deep verification: read Instagram afresh (ignoring the cache) and read more posts. */
  refresh?: boolean;
  media_limit?: number | null;
  /** Previews: run the Instagram checks from the last stored read only (never calling Meta), even without `external`. */
  cache_only?: boolean;
  /** Sources a discovery step already read (the profile or listing it found), so they are not paid for twice. */
  prefetched?: { instagram?: DiscoveredProfile | null; place?: PlaceHit | null };
}

const LOG = 'lead-quality';
const NAME_MATCH_SHARE = 0.6;
const EMAILS_CHECKED_LIVE = 2;

const EXTERNAL: readonly AutoCheck[] = [
  'INSTAGRAM_BUSINESS_PROFILE',
  'INSTAGRAM_FOLLOWERS_MIN',
  'INSTAGRAM_RECENT_POST_DAYS',
  'GOOGLE_MAPS_LISTING',
  'GOOGLE_REVIEWS_MIN',
  'WEBSITE_REACHABLE',
  ...SOCIAL_CONTENT_CHECKS,
];

export const isExternalCheck = (check: AutoCheck): boolean => EXTERNAL.includes(check);

const outcome = (status: CheckOutcome['status'], evidence: string, source_url = '', meta?: CheckOutcome['meta']): CheckOutcome => ({ status, evidence, source_url, meta });
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

const tokens = (value: string) => value.toLowerCase().split(/[^a-z0-9]+/).filter((token) => token.length >= 3);

/** True when most of the lead's name words appear in a listing title ("The Barn Cafe" ~ "Barn Cafe & Bistro"). */
export function namesMatch(name: string, title: string): boolean {
  const wanted = tokens(name);
  if (wanted.length === 0) return false;
  const have = new Set(tokens(title));
  return wanted.filter((token) => have.has(token)).length / wanted.length >= NAME_MATCH_SHARE;
}

/** Each source is read at most once per run, however many items use it. */
function memo<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | undefined;
  return () => {
    pending ??= load();
    return pending;
  };
}

type Unavailable = { unavailable: string };
const isUnavailable = (value: unknown): value is Unavailable =>
  typeof value === 'object' && value !== null && 'unavailable' in value;

const dbMeta = (provider: string) => ({ provider, method: 'DATABASE' as const, confidence: 'HIGH' as const, observed: [], sources: [], source_published_at: null, engine_version: '' });

function sources(facts: LeadFacts, options: CheckOptions) {
  const social = memo(async (): Promise<SocialRead> => {
    const now = options.now ?? new Date();
    const lookup = await lookupProfile(facts.instagram_handle, {
      refresh: options.refresh === true,
      cache_only: options.cache_only === true,
      media_limit: options.media_limit ?? null,
      now,
    });
    const settings = await loadSocialIntelSettings(now.getTime());
    return { lookup, analysis: lookup.status === 'OK' ? analyzeLookup(lookup, { city: facts.city, area: facts.area }, settings, now) : null };
  });
  return {
    duplicates: memo(async () => {
      const self = { entity_type: facts.entity_type, id: facts.id };
      const [contacts, instagram] = await Promise.all([
        findLeadDuplicates({ contacts: facts.emails.map((email) => ({ email })).concat(facts.phones.map((mobile_number) => ({ mobile_number, email: '' }))), website: facts.website }, self),
        facts.instagram_handle ? findInstagramDuplicates(facts.instagram_handle, self) : Promise.resolve([]),
      ]);
      return { contacts, instagram };
    }),
    emails: memo(() => emailVerificationService.statuses(facts.emails)),
    social,
    place: memo(async (): Promise<PlaceHit | null | Unavailable> => {
      if (options.prefetched?.place) return options.prefetched.place;
      if (!(await serperReady())) return { unavailable: 'Google Maps checks need the Serper API key (Tech › Environment).' };
      const hits = await searchPlaces([facts.name, facts.area, facts.city].filter(Boolean).join(' '));
      return hits.find((hit) => namesMatch(facts.name, hit.title)) ?? null;
    }),
    website: memo(() => fetchOpenGraph(/^https?:\/\//i.test(facts.website) ? facts.website : `https://${facts.website}`)),
  };
}

type Sources = ReturnType<typeof sources>;

interface RunState {
  skipped: Set<string>;
  diagnostics: Map<string, IntelDiagnostic>;
}

async function uniqueness(facts: LeadFacts, src: Sources): Promise<CheckOutcome | null> {
  if (facts.emails.length + facts.phones.length === 0 && !facts.website && !facts.instagram_handle) return null;
  const { contacts, instagram } = await src.duplicates();
  const meta = dbMeta('CRM');
  const first = contacts[0];
  if (first) {
    return outcome('FAILED', `${first.field} ${first.value} is already on ${LEAD_LABELS[first.entity_type]} "${first.lead_name}" (${first.lead_id}).`, '', meta);
  }
  const other = instagram[0];
  if (other) {
    return outcome('FAILED', `Instagram @${facts.instagram_handle} is already on ${LEAD_LABELS[other.entity_type]} "${other.lead_name}" (${other.lead_id}).`, profileUrl(facts.instagram_handle), meta);
  }
  return outcome('VERIFIED', 'No other CRM lead of any type shares its phone, email, website or Instagram profile.', '', meta);
}

async function emailDeliverable(facts: LeadFacts, src: Sources, options: CheckOptions): Promise<CheckOutcome | null> {
  if (facts.emails.length === 0) return null;
  let rows = await src.emails();
  const unchecked = facts.emails.filter((email) => !rows.some((row) => row.email === email));
  if (options.external && unchecked.length > 0 && !rows.some((row) => row.status === 'VERIFIED')) {
    await Promise.all(unchecked.slice(0, EMAILS_CHECKED_LIVE).map((email) => checkAndRecord(email, options.actor, 'SINGLE')));
    rows = await emailVerificationService.statuses(facts.emails);
  }
  const meta = dbMeta('EMAIL_VERIFIER');
  const verified = rows.find((row) => row.status === 'VERIFIED');
  if (verified) return outcome('VERIFIED', `${verified.email} was verified deliverable by the Email Verifier on ${verified.checked_at.slice(0, 10)}.`, '', meta);
  const allInvalid = rows.length === facts.emails.length && rows.every((row) => row.status === 'INVALID');
  if (allInvalid) return outcome('FAILED', `The Email Verifier found every email on this lead undeliverable (${facts.emails.join(', ')}).`, '', meta);
  return null;
}

const UNREADABLE = (handle: string) =>
  `Meta did not return @${handle} as a business or creator account — it may be personal, private or misspelt, which alone does not make it fake; check it by hand.`;

/**
 * The analysed read, or null when the check must give no outcome (no handle,
 * or the API could not be asked — the reason goes to skipped + diagnostics).
 */
async function usableRead(facts: LeadFacts, src: Sources, state: RunState): Promise<SocialRead | 'NOT_READABLE' | null> {
  if (!facts.instagram_handle) return null;
  const read = await src.social();
  for (const problem of read.lookup.diagnostics) state.diagnostics.set(problem.code, problem);
  if (read.lookup.status === 'NOT_READABLE') return 'NOT_READABLE';
  if (read.lookup.status !== 'OK') {
    const problem = read.lookup.diagnostics[0];
    state.skipped.add(`Instagram: ${problem?.message ?? 'the profile could not be read now'} Earlier evidence is kept.`);
    return null;
  }
  return read;
}

async function instagramCheck(item: QualityItem, facts: LeadFacts, src: Sources, options: CheckOptions, state: RunState): Promise<CheckOutcome | null> {
  if (!facts.instagram_handle) return null;
  const now = options.now ?? new Date();
  const threshold = item.threshold ?? 0;
  if (options.prefetched?.instagram && !isSocialContentCheck(item.auto_check)) {
    return profileOutcome(item.auto_check, threshold, options.prefetched.instagram, now);
  }
  const read = await usableRead(facts, src, state);
  if (read === null) return null;
  if (read === 'NOT_READABLE') return outcome('PENDING', UNREADABLE(facts.instagram_handle), profileUrl(facts.instagram_handle));
  if (isSocialContentCheck(item.auto_check)) return contentOutcome(item.auto_check, threshold, read, facts);
  const profile = toDiscovered(read.lookup);
  return profile ? profileOutcome(item.auto_check, threshold, profile, now) : null;
}

async function placeCheck(check: AutoCheck, item: QualityItem, facts: LeadFacts, src: Sources, skipped: Set<string>): Promise<CheckOutcome | null> {
  if (!facts.name) return null;
  const place = await src.place();
  if (isUnavailable(place)) {
    skipped.add(place.unavailable);
    return null;
  }
  const web = (metrics = observed({})) => ({ provider: 'GOOGLE_MAPS', method: 'WEB' as const, confidence: 'HIGH' as const, observed: metrics, sources: [], source_published_at: null, engine_version: '' });
  if (!place) return outcome('PENDING', `No Google Maps listing matching "${facts.name}" was found in ${facts.city || 'the search'}.`, '', web());
  const summary = `Google Maps lists "${place.title}"${place.address ? ` at ${place.address}` : ''}${place.rating_count === null ? '' : ` with ${place.rating_count} reviews (${place.rating ?? '?'}★)`}.`;
  const meta = web(observed({ rating: place.rating, reviews: place.rating_count }));
  if (check === 'GOOGLE_MAPS_LISTING') return outcome('VERIFIED', summary, place.maps_url, meta);
  const threshold = item.threshold ?? 0;
  if (place.rating_count === null) return outcome('PENDING', `${summary} Google did not report a review count.`, place.maps_url, meta);
  return outcome(place.rating_count >= threshold ? 'VERIFIED' : 'FAILED', `${summary} Needs ${threshold} reviews.`, place.maps_url, meta);
}

async function websiteCheck(facts: LeadFacts, src: Sources): Promise<CheckOutcome | null> {
  if (!facts.website) return null;
  const page = await src.website();
  const title = page.title ?? page.site_name ?? page.description;
  const meta = { provider: 'WEBSITE', method: 'WEB' as const, confidence: 'MEDIUM' as const, observed: [], sources: [], source_published_at: null, engine_version: '' };
  if (title) return outcome('VERIFIED', `The website answered with the page "${title.slice(0, 120)}".`, facts.website, meta);
  return outcome('PENDING', 'The website did not answer with a readable page; check it by hand.', facts.website, meta);
}

function runOne(item: QualityItem, facts: LeadFacts, src: Sources, options: CheckOptions, state: RunState): Promise<CheckOutcome | null> {
  switch (item.auto_check) {
    case 'CRM_UNIQUENESS':
      return uniqueness(facts, src);
    case 'EMAIL_DELIVERABLE':
      return emailDeliverable(facts, src, options);
    case 'GOOGLE_MAPS_LISTING':
    case 'GOOGLE_REVIEWS_MIN':
      return placeCheck(item.auto_check, item, facts, src, state.skipped);
    case 'WEBSITE_REACHABLE':
      return websiteCheck(facts, src);
    case 'NONE':
      return Promise.resolve(null);
    default:
      return instagramCheck(item, facts, src, options, state);
  }
}

/** Run every item's automatic check that applies; external ones only when `options.external`. */
export function runAutoChecks(facts: LeadFacts, items: readonly QualityItem[], options: CheckOptions): Promise<CheckRun> {
  return runAutoChecksWith(facts, items, options, sources(facts, options));
}

/** Deep verification: the checks plus the analysed Instagram read itself, even when no item uses an Instagram check. */
export async function runDeepChecks(facts: LeadFacts, items: readonly QualityItem[], options: CheckOptions): Promise<CheckRun> {
  const src = sources(facts, options);
  const run = await runAutoChecksWith(facts, items, options, src);
  if (!facts.instagram_handle) return run;
  try {
    const read = await src.social();
    const known = new Set(run.diagnostics.map((d) => d.code));
    const extra = read.lookup.diagnostics.filter((d) => !known.has(d.code));
    return { ...run, social: read, diagnostics: [...run.diagnostics, ...extra] };
  } catch (error) {
    logs.server.warn(LOG, 'deep-read', { error, lead_id: facts.id });
    return { ...run, skipped: [...run.skipped, `Instagram: the profile could not be read (${messageOf(error).slice(0, 160)}).`] };
  }
}

/** Whether an item's check runs in this pass: external checks only when asked; Instagram ones from the cache in a preview. */
function runnableIn(item: QualityItem, options: CheckOptions): boolean {
  if (item.auto_check === 'NONE') return false;
  if (options.external || !isExternalCheck(item.auto_check)) return true;
  return options.cache_only === true && item.auto_check.startsWith('INSTAGRAM_');
}

async function runAutoChecksWith(facts: LeadFacts, items: readonly QualityItem[], options: CheckOptions, src: Sources): Promise<CheckRun> {
  const state: RunState = { skipped: new Set<string>(), diagnostics: new Map() };
  const outcomes = new Map<string, CheckOutcome>();
  const runnable = items.filter((item) => runnableIn(item, options));
  for (const item of runnable) {
    try {
      const result = await runOne(item, facts, src, options, state);
      if (result) outcomes.set(item.key, result);
    } catch (error) {
      logs.server.warn(LOG, 'check', { error, check: item.auto_check, entity_type: facts.entity_type, lead_id: facts.id });
      state.skipped.add(`${item.name}: the ${item.auto_check} check failed (${messageOf(error).slice(0, 160)}).`);
    }
  }
  return { outcomes, skipped: [...state.skipped], diagnostics: [...state.diagnostics.values()], social: null };
}
