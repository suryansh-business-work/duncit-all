jest.mock('@modules/crm/leadDuplicate/leadDuplicate.service', () => ({
  findLeadDuplicates: jest.fn(),
  findInstagramDuplicates: jest.fn(),
}));
jest.mock('@modules/crm/emailVerification/emailVerification.service', () => ({
  emailVerificationService: { statuses: jest.fn() },
}));
jest.mock('@modules/crm/emailVerification/emailVerification.check', () => ({ checkAndRecord: jest.fn() }));
jest.mock('@modules/crm/marketing/socialIntel/socialIntel.service', () => ({ lookupProfile: jest.fn() }));
jest.mock('@modules/crm/marketing/socialIntel/socialIntel.settings', () => {
  const actual = jest.requireActual('@modules/crm/marketing/socialIntel/socialIntel.settings');
  return { ...actual, loadSocialIntelSettings: jest.fn().mockResolvedValue(actual.SOCIAL_INTEL_DEFAULTS) };
});
jest.mock('@modules/crm/marketing/igLeads/igLead.serper', () => ({
  searchPlaces: jest.fn(),
  serperReady: jest.fn(),
  profileUsername: jest.fn(),
}));
jest.mock('@utils/open-graph', () => ({ fetchOpenGraph: jest.fn() }));

import { findInstagramDuplicates, findLeadDuplicates } from '@modules/crm/leadDuplicate/leadDuplicate.service';
import { emailVerificationService } from '@modules/crm/emailVerification/emailVerification.service';
import { checkAndRecord } from '@modules/crm/emailVerification/emailVerification.check';
import { lookupProfile } from '@modules/crm/marketing/socialIntel/socialIntel.service';
import { diagnostic } from '@modules/crm/marketing/socialIntel/socialIntel.errors';
import type { IntelLookup, IntelMedia } from '@modules/crm/marketing/socialIntel/socialIntel.types';
import { searchPlaces, serperReady } from '@modules/crm/marketing/igLeads/igLead.serper';
import { fetchOpenGraph } from '@utils/open-graph';
import { isExternalCheck, namesMatch, runAutoChecks } from '../../leadQuality.checks';
import type { LeadFacts } from '../../leadQuality.lead';
import type { AutoCheck, QualityItem } from '../../leadQuality.rules';

/**
 * The automatic checks say VERIFIED or FAILED only when their source settles
 * it; anything less stays PENDING with the reason. Sources that call out
 * (Instagram, Google Maps, the website) run only when asked.
 */

const facts: LeadFacts = {
  id: 'lead1',
  entity_type: 'VENUE_LEAD',
  name: 'The Barn Cafe',
  city: 'Lucknow',
  area: 'Gomti Nagar',
  address: '',
  emails: ['hello@thebarn.in'],
  phones: ['9876543210'],
  website: 'https://thebarn.in',
  instagram_handle: 'thebarn',
  lead_status: 'New',
};

const item = (key: string, auto_check: AutoCheck, threshold: number | null = null): QualityItem => ({
  key,
  criterion_key: key,
  sub_key: null,
  name: key,
  points: 500,
  mandatory: false,
  auto_check,
  threshold,
  guidance: '',
});

const options = { external: true, actor: { id: 'u1', email: 'u1@duncit.com' }, now: new Date('2026-11-22T00:00:00Z') };

const profile = {
  username: 'thebarn',
  name: 'The Barn',
  bio: 'Cafe and events',
  website: 'https://thebarn.in',
  followers: 1500,
  follows: 10,
  media_count: 40,
  profile_picture_url: '',
  last_post_at: '2026-11-01T10:00:00Z',
  last_post_url: 'https://www.instagram.com/p/abc/',
};

interface ProfileLike {
  username: string;
  name: string;
  bio: string;
  website: string;
  followers: number | null;
  follows: number | null;
  media_count: number | null;
  last_post_at: string | null;
  last_post_url: string;
}

/** The read Social Intelligence returns for a profile like the one above (newest post first). */
function lookupOf(p: ProfileLike, media?: IntelMedia[]): IntelLookup {
  const posts: IntelMedia[] =
    media ??
    (p.last_post_at
      ? [{ id: 'm1', caption: 'Open mic night', media_type: 'IMAGE', media_product_type: 'FEED', permalink: p.last_post_url, timestamp: p.last_post_at, like_count: 50, comments_count: 4 }]
      : []);
  return {
    username: p.username,
    status: 'OK',
    profile: { ig_user_id: '1', username: p.username, name: p.name, biography: p.bio, website: p.website, profile_picture_url: '', followers: p.followers, follows: p.follows, media_count: p.media_count },
    media: posts,
    fields_unavailable: [],
    fetched_at: '2026-11-21T00:00:00Z',
    from_cache: false,
    stale: false,
    diagnostics: [],
    via_account: { handle: 'duncit', provider: 'FACEBOOK' },
  };
}

const unavailableLookup = (code: 'RATE_LIMITED' | 'REAUTHORIZATION_REQUIRED' | 'UNVERIFIABLE_PROFILE', status: IntelLookup['status'] = 'UNAVAILABLE'): IntelLookup => ({
  ...lookupOf(profile),
  status,
  profile: null,
  media: [],
  diagnostics: [diagnostic(code)],
});

beforeEach(() => {
  (findLeadDuplicates as jest.Mock).mockResolvedValue([]);
  (findInstagramDuplicates as jest.Mock).mockResolvedValue([]);
  (emailVerificationService.statuses as jest.Mock).mockResolvedValue([]);
  (lookupProfile as jest.Mock).mockResolvedValue(lookupOf(profile));
  (serperReady as jest.Mock).mockResolvedValue(true);
  (searchPlaces as jest.Mock).mockResolvedValue([]);
  (fetchOpenGraph as jest.Mock).mockResolvedValue({ title: null, description: null, image: null, site_name: null });
});

describe('namesMatch', () => {
  it('matches when most of the lead name words appear in the listing title', () => {
    expect(namesMatch('The Barn Cafe', 'Barn Cafe & Bistro')).toBe(true);
    expect(namesMatch('The Barn Cafe', 'Coffee House')).toBe(false);
    expect(namesMatch('', 'Anything')).toBe(false);
  });
});

describe('isExternalCheck', () => {
  it('marks the checks that call out', () => {
    expect(isExternalCheck('GOOGLE_MAPS_LISTING')).toBe(true);
    expect(isExternalCheck('CRM_UNIQUENESS')).toBe(false);
    expect(isExternalCheck('EMAIL_DELIVERABLE')).toBe(false);
  });
});

describe('CRM_UNIQUENESS', () => {
  it('verifies a lead nobody else shares an identity with', async () => {
    const run = await runAutoChecks(facts, [item('dedup', 'CRM_UNIQUENESS')], options);
    expect(run.outcomes.get('dedup')).toMatchObject({ status: 'VERIFIED' });
    expect(findLeadDuplicates).toHaveBeenCalledWith(expect.objectContaining({ website: 'https://thebarn.in' }), { entity_type: 'VENUE_LEAD', id: 'lead1' });
  });

  it('fails a lead whose phone is on another lead, naming that lead', async () => {
    (findLeadDuplicates as jest.Mock).mockResolvedValue([{ field: 'PHONE', value: '9876543210', entity_type: 'HOST_LEAD', lead_id: 'h1', lead_name: 'Ravi', city: '', lead_status: '' }]);
    const run = await runAutoChecks(facts, [item('dedup', 'CRM_UNIQUENESS')], options);
    expect(run.outcomes.get('dedup')).toMatchObject({ status: 'FAILED', evidence: expect.stringContaining('Host lead "Ravi" (h1)') });
  });

  it('fails a lead whose Instagram profile is on another lead', async () => {
    (findInstagramDuplicates as jest.Mock).mockResolvedValue([{ entity_type: 'VENUE_LEAD', lead_id: 'v2', lead_name: 'Barn 2', city: '' }]);
    const run = await runAutoChecks(facts, [item('dedup', 'CRM_UNIQUENESS')], options);
    expect(run.outcomes.get('dedup')).toMatchObject({ status: 'FAILED', source_url: 'https://www.instagram.com/thebarn/' });
  });

  it('draws no conclusion for a lead with nothing to compare', async () => {
    const bare = { ...facts, emails: [], phones: [], website: '', instagram_handle: '' };
    const run = await runAutoChecks(bare, [item('dedup', 'CRM_UNIQUENESS')], options);
    expect(run.outcomes.has('dedup')).toBe(false);
  });
});

describe('EMAIL_DELIVERABLE', () => {
  it('verifies from the Email Verifier record', async () => {
    (emailVerificationService.statuses as jest.Mock).mockResolvedValue([{ email: 'hello@thebarn.in', status: 'VERIFIED', checked_at: '2026-11-20T00:00:00Z', suggestion: '' }]);
    const run = await runAutoChecks(facts, [item('email', 'EMAIL_DELIVERABLE')], { ...options, external: false });
    expect(run.outcomes.get('email')).toMatchObject({ status: 'VERIFIED', evidence: expect.stringContaining('2026-11-20') });
    expect(checkAndRecord).not.toHaveBeenCalled();
  });

  it('fails when every email on the lead is undeliverable', async () => {
    (emailVerificationService.statuses as jest.Mock).mockResolvedValue([{ email: 'hello@thebarn.in', status: 'INVALID', checked_at: '2026-11-20T00:00:00Z', suggestion: '' }]);
    const run = await runAutoChecks(facts, [item('email', 'EMAIL_DELIVERABLE')], options);
    expect(run.outcomes.get('email')?.status).toBe('FAILED');
  });

  it('checks unchecked emails live only when external checks are on', async () => {
    (emailVerificationService.statuses as jest.Mock)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ email: 'hello@thebarn.in', status: 'VERIFIED', checked_at: '2026-11-22T00:00:00Z', suggestion: '' }]);
    const run = await runAutoChecks(facts, [item('email', 'EMAIL_DELIVERABLE')], options);
    expect(checkAndRecord).toHaveBeenCalledWith('hello@thebarn.in', options.actor, 'SINGLE');
    expect(run.outcomes.get('email')?.status).toBe('VERIFIED');
  });

  it('leaves a risky or unchecked email pending', async () => {
    (emailVerificationService.statuses as jest.Mock).mockResolvedValue([{ email: 'hello@thebarn.in', status: 'RISKY', checked_at: '2026-11-20T00:00:00Z', suggestion: '' }]);
    const run = await runAutoChecks(facts, [item('email', 'EMAIL_DELIVERABLE')], options);
    expect(run.outcomes.has('email')).toBe(false);
  });
});

describe('Instagram checks', () => {
  it('verifies a readable business profile, followers over the threshold and a recent post', async () => {
    const run = await runAutoChecks(
      facts,
      [item('ig', 'INSTAGRAM_BUSINESS_PROFILE'), item('followers', 'INSTAGRAM_FOLLOWERS_MIN', 1000), item('recent', 'INSTAGRAM_RECENT_POST_DAYS', 90)],
      options
    );
    expect(run.outcomes.get('ig')).toMatchObject({ status: 'VERIFIED', source_url: 'https://www.instagram.com/thebarn/' });
    expect(run.outcomes.get('followers')).toMatchObject({ status: 'VERIFIED', evidence: '@thebarn has 1500 followers (needs 1000).' });
    expect(run.outcomes.get('recent')).toMatchObject({ status: 'VERIFIED', source_url: 'https://www.instagram.com/p/abc/' });
    expect(run.outcomes.get('followers')?.meta).toMatchObject({ provider: 'INSTAGRAM_BUSINESS_DISCOVERY', method: 'API_METRIC', confidence: 'HIGH' });
    expect(lookupProfile).toHaveBeenCalledTimes(1);
  });

  it('fails too few followers and a stale last post', async () => {
    (lookupProfile as jest.Mock).mockResolvedValue(lookupOf({ ...profile, followers: 400, last_post_at: '2026-01-01T00:00:00Z' }));
    const run = await runAutoChecks(facts, [item('followers', 'INSTAGRAM_FOLLOWERS_MIN', 1000), item('recent', 'INSTAGRAM_RECENT_POST_DAYS', 90)], options);
    expect(run.outcomes.get('followers')?.status).toBe('FAILED');
    expect(run.outcomes.get('recent')?.status).toBe('FAILED');
  });

  it('fails an account with no posts and stays pending when Instagram does not say', async () => {
    (lookupProfile as jest.Mock).mockResolvedValue(lookupOf({ ...profile, followers: null, media_count: 0, last_post_at: null }));
    const run = await runAutoChecks(facts, [item('followers', 'INSTAGRAM_FOLLOWERS_MIN', 1000), item('recent', 'INSTAGRAM_RECENT_POST_DAYS', 90)], options);
    expect(run.outcomes.get('followers')?.status).toBe('PENDING');
    expect(run.outcomes.get('recent')).toMatchObject({ status: 'FAILED', evidence: '@thebarn has no posts.' });
  });

  it('keeps a personal or missing account pending — never failed, never called fake', async () => {
    (lookupProfile as jest.Mock).mockResolvedValue(unavailableLookup('UNVERIFIABLE_PROFILE', 'NOT_READABLE'));
    const run = await runAutoChecks(facts, [item('ig', 'INSTAGRAM_BUSINESS_PROFILE'), item('events', 'INSTAGRAM_EVENT_POSTS', 1)], options);
    expect(run.outcomes.get('ig')).toMatchObject({ status: 'PENDING', evidence: expect.stringContaining('check it by hand') });
    expect(run.outcomes.get('ig')?.evidence).toContain('does not make it fake');
    expect(run.outcomes.get('events')?.status).toBe('PENDING');
    expect(run.diagnostics.map((d) => d.code)).toEqual(['UNVERIFIABLE_PROFILE']);
  });

  it('gives no outcome when no Instagram account can read profiles, so earlier evidence is kept, and says why', async () => {
    (lookupProfile as jest.Mock).mockResolvedValue(unavailableLookup('REAUTHORIZATION_REQUIRED'));
    const run = await runAutoChecks(facts, [item('ig', 'INSTAGRAM_BUSINESS_PROFILE')], options);
    expect(run.outcomes.size).toBe(0);
    expect(run.skipped).toEqual([expect.stringContaining('Connect or reconnect one in Marketing › Social Accounts')]);
    expect(run.diagnostics).toEqual([expect.objectContaining({ code: 'REAUTHORIZATION_REQUIRED', retryable: false })]);
  });

  it('treats a rate limit as API trouble: no outcome for any Instagram item, one diagnostic, retryable', async () => {
    (lookupProfile as jest.Mock).mockResolvedValue(unavailableLookup('RATE_LIMITED'));
    const run = await runAutoChecks(facts, [item('followers', 'INSTAGRAM_FOLLOWERS_MIN', 1000), item('rate', 'INSTAGRAM_ENGAGEMENT_RATE', 100)], options);
    expect(run.outcomes.size).toBe(0);
    expect(run.skipped).toEqual([expect.stringContaining('Earlier evidence is kept')]);
    expect(run.diagnostics).toEqual([expect.objectContaining({ code: 'RATE_LIMITED', retryable: true })]);
  });

  it('uses a profile the discovery step already read instead of reading it again', async () => {
    const run = await runAutoChecks(facts, [item('ig', 'INSTAGRAM_BUSINESS_PROFILE')], { ...options, prefetched: { instagram: profile } });
    expect(run.outcomes.get('ig')?.status).toBe('VERIFIED');
    expect(lookupProfile).not.toHaveBeenCalled();
  });

  it('reads the profile once for every Instagram item, content checks included', async () => {
    const run = await runAutoChecks(facts, [item('ig', 'INSTAGRAM_BUSINESS_PROFILE'), item('posting', 'INSTAGRAM_POSTING_CONSISTENCY', 1), item('city', 'INSTAGRAM_CITY_MATCH')], options);
    expect(lookupProfile).toHaveBeenCalledTimes(1);
    expect(lookupProfile).toHaveBeenCalledWith('thebarn', expect.objectContaining({ refresh: false, cache_only: false }));
    expect(run.outcomes.get('posting')).toMatchObject({ status: 'VERIFIED' });
    expect(run.outcomes.get('city')).toMatchObject({ status: 'PENDING' });
  });

  it('runs Instagram checks from the stored read only in a preview, and nothing else external', async () => {
    const run = await runAutoChecks(facts, [item('ig', 'INSTAGRAM_BUSINESS_PROFILE'), item('maps', 'GOOGLE_MAPS_LISTING')], { ...options, external: false, cache_only: true });
    expect(lookupProfile).toHaveBeenCalledWith('thebarn', expect.objectContaining({ cache_only: true }));
    expect([...run.outcomes.keys()]).toEqual(['ig']);
    expect(searchPlaces).not.toHaveBeenCalled();
  });

  it('asks for a fresh, deeper read on deep verification', async () => {
    await runAutoChecks(facts, [item('ig', 'INSTAGRAM_BUSINESS_PROFILE')], { ...options, refresh: true, media_limit: 50 });
    expect(lookupProfile).toHaveBeenCalledWith('thebarn', expect.objectContaining({ refresh: true, media_limit: 50 }));
  });
});

describe('Google Maps checks', () => {
  const listing = {
    title: 'The Barn Cafe & Bistro',
    address: '12 Vibhuti Khand, Gomti Nagar',
    phone: '',
    website: '',
    category: 'Cafe',
    rating: 4.4,
    rating_count: 25,
    maps_url: 'https://www.google.com/maps?cid=1',
  };

  it('verifies a matching listing and enough reviews', async () => {
    (searchPlaces as jest.Mock).mockResolvedValue([{ ...listing, title: 'Unrelated Gym' }, listing]);
    const run = await runAutoChecks(facts, [item('maps', 'GOOGLE_MAPS_LISTING'), item('reviews', 'GOOGLE_REVIEWS_MIN', 10)], options);
    expect(searchPlaces).toHaveBeenCalledWith('The Barn Cafe Gomti Nagar Lucknow');
    expect(run.outcomes.get('maps')).toMatchObject({ status: 'VERIFIED', source_url: 'https://www.google.com/maps?cid=1' });
    expect(run.outcomes.get('reviews')?.status).toBe('VERIFIED');
  });

  it('fails too few reviews and stays pending without a matching listing', async () => {
    (searchPlaces as jest.Mock).mockResolvedValue([{ ...listing, rating_count: 3 }]);
    const fewReviews = await runAutoChecks(facts, [item('reviews', 'GOOGLE_REVIEWS_MIN', 10)], options);
    expect(fewReviews.outcomes.get('reviews')?.status).toBe('FAILED');
    (searchPlaces as jest.Mock).mockResolvedValue([]);
    const none = await runAutoChecks(facts, [item('maps', 'GOOGLE_MAPS_LISTING')], options);
    expect(none.outcomes.get('maps')).toMatchObject({ status: 'PENDING', evidence: expect.stringContaining('No Google Maps listing') });
  });

  it('says why it skipped when Serper is not configured', async () => {
    (serperReady as jest.Mock).mockResolvedValue(false);
    const run = await runAutoChecks(facts, [item('maps', 'GOOGLE_MAPS_LISTING')], options);
    expect(run.skipped).toEqual([expect.stringContaining('Serper API key')]);
  });
});

describe('WEBSITE_REACHABLE', () => {
  it('verifies a website that answers with a page and leaves a silent one pending', async () => {
    (fetchOpenGraph as jest.Mock).mockResolvedValueOnce({ title: 'The Barn', description: null, image: null, site_name: null });
    const live = await runAutoChecks(facts, [item('web', 'WEBSITE_REACHABLE')], options);
    expect(live.outcomes.get('web')).toMatchObject({ status: 'VERIFIED', source_url: 'https://thebarn.in' });
    const silent = await runAutoChecks(facts, [item('web', 'WEBSITE_REACHABLE')], options);
    expect(silent.outcomes.get('web')?.status).toBe('PENDING');
  });
});

describe('runAutoChecks', () => {
  it('runs only database checks when external checks are off', async () => {
    const run = await runAutoChecks(facts, [item('dedup', 'CRM_UNIQUENESS'), item('maps', 'GOOGLE_MAPS_LISTING'), item('manual', 'NONE')], { ...options, external: false });
    expect([...run.outcomes.keys()]).toEqual(['dedup']);
    expect(searchPlaces).not.toHaveBeenCalled();
  });

  it('reports a check that throws instead of failing the whole run', async () => {
    (findLeadDuplicates as jest.Mock).mockRejectedValue(new Error('db down'));
    const run = await runAutoChecks(facts, [item('dedup', 'CRM_UNIQUENESS'), item('web', 'WEBSITE_REACHABLE')], options);
    expect(run.outcomes.has('dedup')).toBe(false);
    expect(run.skipped).toEqual([expect.stringContaining('db down')]);
    expect(run.outcomes.get('web')?.status).toBe('PENDING');
  });
});
