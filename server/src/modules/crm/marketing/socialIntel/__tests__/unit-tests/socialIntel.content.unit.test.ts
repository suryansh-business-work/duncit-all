import { bookingLinksOf, hashtagsOf, isOwnEvent, isTicketed, mentionsOf, postSignals, pricesOf, profileSignals, roleOf } from '../../socialIntel.content';
import { SOCIAL_INTEL_DEFAULTS } from '../../socialIntel.settings';
import type { IntelLeadContext, IntelMedia, IntelProfile } from '../../socialIntel.types';

/**
 * The content rules read captions word for word. The line they hold: a post
 * counts as the account's own event only when the account says so; a caption
 * crediting someone else, or reposting, is a promotion and never hosting.
 */

const vocabulary = SOCIAL_INTEL_DEFAULTS;
const lucknow: IntelLeadContext = { username: 'lucknowtheatre', city: 'Lucknow', area: 'Gomti Nagar' };

const media = (caption: string, extra: Partial<IntelMedia> = {}): IntelMedia => ({
  id: 'm1',
  caption,
  media_type: 'VIDEO',
  media_product_type: 'REELS',
  permalink: 'https://www.instagram.com/reel/abc/',
  timestamp: '2026-11-20T10:00:00+0000',
  like_count: 120,
  comments_count: 8,
  ...extra,
});

describe('extraction', () => {
  it('reads hashtags and mentions, but not the domain of an email address', () => {
    const caption = 'Join us! #LucknowTheatre #Natak with @rangmanch_lko — write to hello@gmail.com';
    expect(hashtagsOf(caption)).toEqual(['lucknowtheatre', 'natak']);
    expect(mentionsOf(caption)).toEqual(['rangmanch_lko']);
  });

  it('finds rupee prices written either way and ignores plain numbers', () => {
    expect(pricesOf('Tickets ₹299 | Rs. 1,499 for two | 500/- at the door | 2 shows at 7')).toEqual(['₹299', 'Rs. 1,499', '500/-']);
  });

  it('keeps only links to the configured booking sites, with or without https', () => {
    const text = 'Book: https://in.bookmyshow.com/events/xyz). Or insider.in/abc, and see https://example.com/blog';
    expect(bookingLinksOf(text, vocabulary.booking_domains)).toEqual(['https://in.bookmyshow.com/events/xyz', 'https://insider.in/abc']);
    expect(bookingLinksOf(text, [])).toEqual([]);
  });
});

describe('roleOf', () => {
  const base = { event: true, organizer: [], promotion: [], sponsored: [], cohost: [], otherMentions: [] };

  it('is GENERAL without an event word, SPONSORED before anything else', () => {
    expect(roleOf({ ...base, event: false, organizer: ['join us'] })).toBe('GENERAL');
    expect(roleOf({ ...base, organizer: ['join us'], sponsored: ['#ad'] })).toBe('SPONSORED');
  });

  it('is UNCLEAR when the post both credits someone else and claims the event, or claims nothing', () => {
    expect(roleOf({ ...base, organizer: ['join us'], promotion: ['repost'] })).toBe('UNCLEAR');
    expect(roleOf(base)).toBe('UNCLEAR');
  });

  it('needs another account named to be a co-host', () => {
    expect(roleOf({ ...base, cohost: ['in collaboration with'], otherMentions: ['natya'] })).toBe('CO_HOST');
    expect(roleOf({ ...base, cohost: ['in collaboration with'], organizer: ['our show'] })).toBe('ORGANIZER');
  });
});

describe('postSignals', () => {
  it('counts the account’s own workshop, with its price, booking link, city hashtag and timing', () => {
    const post = postSignals(
      media('We are hosting an acting workshop this Saturday in Gomti Nagar! ₹499. Register: https://forms.gle/abc #lucknowtheatre'),
      lucknow,
      vocabulary
    );
    expect(post).toMatchObject({ event: true, role: 'ORGANIZER', timing: 'UPCOMING', city_match: true, city_hashtag: true, prices: ['₹499'] });
    expect(post.booking_links).toEqual(['https://forms.gle/abc']);
    expect(post.role_cues).toContain('we are hosting');
    expect(isOwnEvent(post)).toBe(true);
    expect(isTicketed(post)).toBe(true);
  });

  it('treats "hosted by @someone-else" as a promotion — never hosting credit', () => {
    const post = postSignals(media('Catch this play hosted by @natya_lko this Sunday! Tickets on bookmyshow.com/natya'), lucknow, vocabulary);
    expect(post.role).toBe('PROMOTION');
    expect(post.role_cues).toEqual(['by @natya_lko']);
    expect(isOwnEvent(post)).toBe(false);
    expect(isTicketed(post)).toBe(false);
  });

  it('counts "organised by @itself" as its own event', () => {
    const post = postSignals(media('Theatre festival organised by @lucknowtheatre at Sangeet Natak Akademi'), lucknow, vocabulary);
    expect(post.role).toBe('ORGANIZER');
  });

  it('treats a repost as a promotion and a paid post as sponsored', () => {
    expect(postSignals(media('#repost Open mic night tonight'), lucknow, vocabulary).role).toBe('PROMOTION');
    expect(postSignals(media('Join us for the show #ad'), lucknow, vocabulary).role).toBe('SPONSORED');
  });

  it('reads a recap as a past event and a collaboration with another account', () => {
    const post = postSignals(media('What a night! Our play was houseful. In collaboration with @kathak_house'), lucknow, vocabulary);
    expect(post).toMatchObject({ timing: 'PAST', collaboration: true, role: 'CO_HOST' });
  });

  it('is plain content when no event word appears, and keeps unknown counts null', () => {
    const post = postSignals(media('Happy Diwali from all of us', { like_count: null, comments_count: null }), lucknow, vocabulary);
    expect(post).toMatchObject({ event: false, role: 'GENERAL', like_count: null, comments_count: null, city_match: false });
  });

  it('matches no city when the lead has none', () => {
    const post = postSignals(media('#lucknow show tonight'), { username: 'x', city: '', area: '' }, vocabulary);
    expect(post.city_match).toBe(false);
  });
});

describe('profileSignals', () => {
  const profile: IntelProfile = {
    ig_user_id: '1',
    username: 'lucknowtheatre',
    name: 'Lucknow Theatre',
    biography: 'Plays and workshops. Book: insider.in/lt | hello@lucknowtheatre.in | 98765 43210',
    website: 'https://lucknowtheatre.in',
    profile_picture_url: '',
    followers: 2939,
    follows: 300,
    media_count: 593,
  };

  it('reads the city from the name or username, booking links and the contacts the account published', () => {
    const signals = profileSignals(profile, lucknow, vocabulary);
    expect(signals).toMatchObject({ bio_city_match: true, bio_booking_links: ['https://insider.in/lt'], bio_emails: ['hello@lucknowtheatre.in'], bio_phones: ['919876543210'] });
    expect(signals.bio_event_terms).toEqual(expect.arrayContaining(['workshops']));
  });

  it('finds no city when neither the bio nor the username names it', () => {
    expect(profileSignals({ ...profile, name: 'Stage', username: 'stagecraft', biography: 'Plays' }, lucknow, vocabulary).bio_city_match).toBe(false);
  });
});
