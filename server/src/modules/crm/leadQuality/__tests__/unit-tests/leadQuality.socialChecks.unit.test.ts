import { analyzeLookup } from '@modules/crm/marketing/socialIntel/socialIntel.analysis';
import { SOCIAL_INTEL_DEFAULTS } from '@modules/crm/marketing/socialIntel/socialIntel.settings';
import type { IntelLookup, IntelMedia } from '@modules/crm/marketing/socialIntel/socialIntel.types';
import { socialFindings } from '../../leadQuality.findings';
import type { LeadFacts } from '../../leadQuality.lead';
import { contentOutcome, profileOutcome, toDiscovered, type SocialRead } from '../../leadQuality.socialChecks';

/**
 * The Instagram content checks earn points only for what the profile itself
 * shows. Content is never FAILED from absence (the read is a recent sample);
 * a promotion of someone else's event never counts as hosting; engagement
 * with an anomaly waits for a person.
 */

const NOW = new Date('2026-11-29T00:00:00Z');
const DAY = 86_400_000;

const facts: LeadFacts = {
  id: 'lead1',
  entity_type: 'COMMUNITY_LEAD',
  name: 'Lucknow Theatre',
  city: 'Lucknow',
  area: '',
  address: '',
  emails: [],
  phones: [],
  website: '',
  instagram_handle: 'lucknowtheatre',
  lead_status: 'New',
};

let seq = 0;
const post = (daysAgo: number, caption: string, likes: number | null = 100, comments: number | null = 10): IntelMedia => {
  seq += 1;
  return {
    id: `m${seq}`,
    caption,
    media_type: 'VIDEO',
    media_product_type: 'REELS',
    permalink: `https://www.instagram.com/reel/p${seq}/`,
    timestamp: new Date(NOW.getTime() - daysAgo * DAY).toISOString(),
    like_count: likes,
    comments_count: comments,
  };
};

function read(media: IntelMedia[], overrides: Partial<IntelLookup['profile'] & object> = {}): SocialRead {
  const lookup: IntelLookup = {
    username: 'lucknowtheatre',
    status: 'OK',
    profile: { ig_user_id: '1', username: 'lucknowtheatre', name: 'Theatre Collective', biography: 'Plays and workshops', website: '', profile_picture_url: '', followers: 2939, follows: 300, media_count: 593, ...overrides },
    media,
    fields_unavailable: [],
    fetched_at: NOW.toISOString(),
    from_cache: false,
    stale: false,
    diagnostics: [],
    via_account: null,
  };
  return { lookup, analysis: analyzeLookup(lookup, { city: facts.city, area: facts.area }, SOCIAL_INTEL_DEFAULTS, NOW) };
}

const OWN = 'Join us for our play this Saturday! Tickets ₹299 on insider.in/lt #lucknowtheatre';
const PROMO = 'Go watch the play hosted by @natya_lko #lucknow';

describe('INSTAGRAM_EVENT_POSTS', () => {
  it('counts only the account’s own events and names the promotions it left out', () => {
    const outcome = contentOutcome('INSTAGRAM_EVENT_POSTS', 2, read([post(1, OWN), post(5, OWN), post(9, PROMO)]), facts);
    expect(outcome).toMatchObject({ status: 'VERIFIED', source_url: expect.stringContaining('instagram.com/reel/') });
    expect(outcome?.evidence).toContain('2 of the last 3 posts');
    expect(outcome?.evidence).toContain("1 post(s) promoting other organisers' events were not counted");
    expect(outcome?.meta).toMatchObject({ method: 'RULES', confidence: 'MEDIUM', engine_version: '2.0.0' });
    expect(outcome?.meta?.sources).toHaveLength(2);
  });

  it('stays PENDING — never FAILED — when the sample shows too few, even if it is full of promotions', () => {
    const outcome = contentOutcome('INSTAGRAM_EVENT_POSTS', 1, read([post(1, PROMO), post(2, PROMO)]), facts);
    expect(outcome).toMatchObject({ status: 'PENDING' });
    expect(outcome?.evidence).toContain('Only 0 of the last 2 posts');
  });

  it('says so when no recent post could be read', () => {
    expect(contentOutcome('INSTAGRAM_EVENT_POSTS', 1, read([]), facts)).toMatchObject({ status: 'PENDING', evidence: expect.stringContaining('No recent posts') });
  });
});

describe('ticketed events, city, hashtags and booking links', () => {
  it('verifies own events with a price or booking link', () => {
    expect(contentOutcome('INSTAGRAM_TICKETED_EVENTS', 1, read([post(1, OWN)]), facts)?.status).toBe('VERIFIED');
    expect(contentOutcome('INSTAGRAM_TICKETED_EVENTS', 1, read([post(1, PROMO)]), facts)?.status).toBe('PENDING');
  });

  it('matches the city from the username or bio, else from two posts', () => {
    expect(contentOutcome('INSTAGRAM_CITY_MATCH', 0, read([]), facts)).toMatchObject({ status: 'VERIFIED', evidence: expect.stringContaining('names Lucknow') });
    const elsewhere = read([post(1, 'Show in Lucknow tonight'), post(2, 'Back in Lucknow')], { username: 'stagecraft', name: 'Stage', biography: 'Plays' });
    expect(contentOutcome('INSTAGRAM_CITY_MATCH', 0, elsewhere, facts)?.status).toBe('VERIFIED');
    const once = read([post(1, 'Show in Lucknow tonight')], { username: 'stagecraft', name: 'Stage', biography: 'Plays' });
    expect(contentOutcome('INSTAGRAM_CITY_MATCH', 0, once, facts)?.status).toBe('PENDING');
  });

  it('cannot match a city the lead does not have', () => {
    expect(contentOutcome('INSTAGRAM_LOCAL_HASHTAGS', 1, read([post(1, OWN)]), { ...facts, city: '' })).toMatchObject({ status: 'PENDING', evidence: expect.stringContaining('no city') });
  });

  it('counts posts whose hashtags name the city', () => {
    expect(contentOutcome('INSTAGRAM_LOCAL_HASHTAGS', 2, read([post(1, OWN), post(2, PROMO)]), facts)?.status).toBe('VERIFIED');
    expect(contentOutcome('INSTAGRAM_LOCAL_HASHTAGS', 3, read([post(1, OWN), post(2, PROMO)]), facts)?.status).toBe('PENDING');
  });

  it('finds a booking link in own event posts but not in promotions', () => {
    expect(contentOutcome('INSTAGRAM_BOOKING_LINK', 0, read([post(1, OWN)]), facts)).toMatchObject({ status: 'VERIFIED', evidence: expect.stringContaining('insider.in/lt') });
    expect(contentOutcome('INSTAGRAM_BOOKING_LINK', 0, read([post(1, 'Tickets for the play hosted by @natya_lko on insider.in/x')]), facts)?.status).toBe('PENDING');
  });
});

describe('INSTAGRAM_ENGAGEMENT_RATE (threshold in hundredths of a percent)', () => {
  it('verifies a healthy rate with no anomaly, worded as an assessment rather than proof', () => {
    const outcome = contentOutcome('INSTAGRAM_ENGAGEMENT_RATE', 300, read([post(1, OWN, 100, 10), post(2, OWN, 110, 9)]), facts);
    expect(outcome?.status).toBe('VERIFIED');
    expect(outcome?.evidence).toContain('not proof that every interaction is genuine');
    // (105 avg likes + 9.5 avg comments) / 2939 followers × 100 = 3.8959… → 3.9
    expect(outcome?.meta?.observed).toEqual(expect.arrayContaining([{ key: 'engagement_rate_pct', value: '3.9' }]));
  });

  it('fails a measured rate under the threshold', () => {
    expect(contentOutcome('INSTAGRAM_ENGAGEMENT_RATE', 1000, read([post(1, OWN, 100, 10)]), facts)?.status).toBe('FAILED');
  });

  it('waits for a person when the counts look odd, and stays pending when likes are hidden', () => {
    const odd = contentOutcome('INSTAGRAM_ENGAGEMENT_RATE', 100, read([post(1, OWN, 900, 10)], { followers: 1000 }), facts);
    expect(odd).toMatchObject({ status: 'PENDING', evidence: expect.stringContaining('HIGH_RATE') });
    expect(contentOutcome('INSTAGRAM_ENGAGEMENT_RATE', 100, read([post(1, OWN, null, 3)]), facts)?.status).toBe('PENDING');
  });
});

describe('INSTAGRAM_POSTING_CONSISTENCY', () => {
  it('verifies enough posts in 90 days, fails too few only when the read covers the 90 days', () => {
    expect(contentOutcome('INSTAGRAM_POSTING_CONSISTENCY', 2, read([post(1, 'a'), post(30, 'b')]), facts)?.status).toBe('VERIFIED');
    expect(contentOutcome('INSTAGRAM_POSTING_CONSISTENCY', 3, read([post(1, 'a'), post(120, 'b')]), facts)?.status).toBe('FAILED');
    expect(contentOutcome('INSTAGRAM_POSTING_CONSISTENCY', 3, read([post(1, 'a'), post(2, 'b')]), facts)).toMatchObject({ status: 'PENDING', evidence: expect.stringContaining('does not reach back 90 days') });
  });
});

describe('profile checks and collaborations', () => {
  it('keeps the V1 wording for the profile checks, read from the newest post', () => {
    const profile = toDiscovered(read([post(3, 'a')]).lookup);
    if (!profile) throw new Error('expected a profile');
    expect(profile.last_post_url).toContain('instagram.com/reel/');
    expect(profileOutcome('INSTAGRAM_RECENT_POST_DAYS', 60, profile, NOW)).toMatchObject({ status: 'VERIFIED', evidence: '@lucknowtheatre last posted 3 days ago (needs within 60).' });
    expect(profileOutcome('INSTAGRAM_FOLLOWERS_MIN', 5000, profile, NOW)).toMatchObject({ status: 'FAILED', evidence: '@lucknowtheatre has 2939 followers (needs 5000).' });
  });

  it('counts collaborations that name another account', () => {
    expect(contentOutcome('INSTAGRAM_COLLABORATIONS', 1, read([post(1, 'Our show in collaboration with @kathak_house')]), facts)?.status).toBe('VERIFIED');
  });

  it('has no outcome without an analysed profile', () => {
    const blank: SocialRead = { lookup: { ...read([]).lookup, profile: null, status: 'NOT_READABLE' }, analysis: null };
    expect(contentOutcome('INSTAGRAM_EVENT_POSTS', 1, blank, facts)).toBeNull();
    expect(toDiscovered(blank.lookup)).toBeNull();
  });
});

describe('socialFindings', () => {
  it('reports every signal, labels facts and inferences, and never offers followers as members', () => {
    const findings = socialFindings(read([post(1, OWN), post(9, PROMO)], { biography: 'Plays | hello@lucknowtheatre.in' }), 'Lucknow');
    const by = Object.fromEntries(findings.map((f) => [f.signal, f]));
    expect(findings).toHaveLength(11);
    expect(by.PROFILE).toMatchObject({ status: 'FOUND', kind: 'FACT', confidence: 'HIGH' });
    expect(by.PROFILE?.summary).toContain('not evidence of community members');
    expect(by.OWN_EVENTS).toMatchObject({ status: 'FOUND', kind: 'INFERENCE', related_checks: ['INSTAGRAM_EVENT_POSTS'] });
    expect(by.EVENT_PROMOTIONS).toMatchObject({ status: 'REVIEW' });
    expect(by.PUBLIC_CONTACT).toMatchObject({ status: 'REVIEW', confidence: 'LOW' });
    expect(by.PUBLIC_CONTACT?.summary).toContain('who answers it is not verified');
  });

  it('is empty when the profile could not be read', () => {
    expect(socialFindings({ lookup: { ...read([]).lookup, profile: null }, analysis: null }, 'Lucknow')).toEqual([]);
  });
});
