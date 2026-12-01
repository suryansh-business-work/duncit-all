import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import type { SocialCampaignPost, SocialCampaignSource } from '../queries';
import { blankSocialCampaign, copyOfSocialCampaign, fromSocialCampaign, type SocialCampaignValues } from '.';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });

const NOW = new Date('2026-11-30T08:00:00.000Z');
const AHEAD = '2026-12-05T04:30:00.000Z';
const LATER = '2026-12-12T04:30:00.000Z';
const PASSED = '2026-11-29T04:30:00.000Z';

const IMAGE = { url: 'https://ik.imagekit.io/duncit/run.jpg', type: 'IMAGE' as const };

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
});

afterEach(() => {
  vi.useRealTimers();
});

const stored = (over: Partial<SocialCampaignPost> = {}): SocialCampaignPost => ({
  id: 'p1',
  text: 'Join us',
  media_url: null,
  media_type: null,
  media: [{ ...IMAGE, width: 1080, height: 1080, duration_s: null }],
  status: 'DRAFT',
  scheduled_at: null,
  published_at: null,
  idea_id: null,
  needs_approval: false,
  review_note: null,
  approval_run_id: null,
  collaborators: ['the.park'],
  post_type: 'REEL',
  captions: [],
  first_comment: '#run',
  campaign: null,
  targets: [],
  reel_project_id: null,
  pod_id: null,
  ...over,
});

const source = (posts: SocialCampaignPost[], over: Partial<NonNullable<SocialCampaignSource['social']>> = {}, campaign: Partial<SocialCampaignSource['campaign']> = {}): SocialCampaignSource => ({
  campaign: { id: 's1', name: 'Weekend reels', description: 'For runners', state: 'DRAFT', scheduled_at: null, ...campaign },
  social: { goal: 'More bookings', account_ids: ['ig1'], needs_approval: true, plan: posts.map(({ id }) => ({ post_id: id, scheduled_at: null })), posts, ...over },
});

const open = fromSocialCampaign('INSTAGRAM');
const times = ({ posts }: SocialCampaignValues) => posts.map((post) => [post.id, post.scheduled_at]);

describe('a stored campaign', () => {
  it('opens as it was written', () => {
    expect(open(t, source([stored({ idea_id: 'i1', reel_project_id: 'r1', pod_id: 'd1' })]))).toMatchObject({
      name: 'Weekend reels',
      description: 'For runners',
      goal: 'More bookings',
      account_ids: ['ig1'],
      needs_approval: true,
      when: 'NOW',
      at: '',
      posts: [
        {
          id: 'p1',
          text: 'Join us',
          media: [{ ...IMAGE, width: 1080, height: 1080 }],
          post_type: 'REEL',
          first_comment: '#run',
          collaborators: ['the.park'],
          scheduled_at: '',
          idea_id: 'i1',
          reel_project_id: 'r1',
          pod_id: 'd1',
        },
      ],
    });
  });

  it('with nothing written yet starts where a new one does', () => {
    expect(open(t, { ...source([]), social: null })).toEqual({ ...blankSocialCampaign(), name: 'Weekend reels', description: 'For runners' });
  });

  it('opens a post on the words the network shows of it', () => {
    const captions = [{ platform: 'INSTAGRAM' as const, text: 'Only here' }];
    expect(open(t, source([stored({ captions })])).posts[0].text).toBe('Only here');
    expect(fromSocialCampaign('FACEBOOK')(t, source([stored({ captions })])).posts[0].text).toBe('Join us');
  });

  it('has its posts as they were planned, and then whatever the calendar added', () => {
    const posts = [stored({ id: 'a' }), stored({ id: 'b' }), stored({ id: 'c' }), stored({ id: 'd' })];
    const plan = [
      { post_id: 'c', scheduled_at: null },
      { post_id: 'a', scheduled_at: null },
    ];
    expect(open(t, source(posts, { plan })).posts.map((post) => post.id)).toEqual(['c', 'a', 'b', 'd']);
  });

  it('keeps the time of a post that has one of its own, also where the calendar has moved it', () => {
    const posts = [stored({ id: 'a', scheduled_at: AHEAD }), stored({ id: 'b', scheduled_at: LATER }), stored({ id: 'c', scheduled_at: PASSED })];
    const plan = [
      { post_id: 'a', scheduled_at: AHEAD },
      { post_id: 'b', scheduled_at: AHEAD },
      { post_id: 'c', scheduled_at: PASSED },
    ];
    const values = open(t, source(posts, { plan }, { state: 'SCHEDULED', scheduled_at: AHEAD }));
    expect(times(values)).toEqual([
      ['a', AHEAD],
      ['b', LATER],
      // It has passed, and that is for somebody to settle: it is not quietly sent with the rest.
      ['c', PASSED],
    ]);
    // None of them waits for the campaign, so it has no time of its own to keep.
    expect(values).toMatchObject({ when: 'NOW', at: '' });
  });

  it('is booked for the time its other posts wait for, and not for the earliest of them all', () => {
    const posts = [stored({ id: 'a', scheduled_at: AHEAD, status: 'SCHEDULED' }), stored({ id: 'b', scheduled_at: LATER, status: 'SCHEDULED' }), stored({ id: 'c', scheduled_at: '2026-12-20T04:30:00.000Z', status: 'SCHEDULED' })];
    const plan = [
      { post_id: 'a', scheduled_at: AHEAD },
      { post_id: 'b', scheduled_at: null },
      { post_id: 'c', scheduled_at: null },
    ];
    const values = open(t, source(posts, { plan }, { state: 'SCHEDULED', scheduled_at: AHEAD }));
    expect(values).toMatchObject({ when: 'LATER', at: LATER });
    expect(times(values)).toEqual([
      ['a', AHEAD],
      ['b', ''],
      // Moved on the calendar since: it keeps where it was moved to.
      ['c', '2026-12-20T04:30:00.000Z'],
    ]);
  });

  it('that waits for a yes was to go at once, and still is', () => {
    const posts = [stored({ status: 'PENDING_APPROVAL', scheduled_at: PASSED })];
    const values = open(t, source(posts, {}, { state: 'SCHEDULED' }));
    expect(values).toMatchObject({ when: 'NOW', at: '' });
    expect(times(values)).toEqual([['p1', '']]);
  });

  it('that is a draft keeps the day a post was given on the calendar', () => {
    const values = open(t, source([stored({ scheduled_at: AHEAD })]));
    expect(values).toMatchObject({ when: 'NOW', at: '' });
    expect(times(values)).toEqual([['p1', AHEAD]]);
  });

  it('takes a post whose own time was cleared on the calendar with the rest', () => {
    const values = open(t, source([stored()], { plan: [{ post_id: 'p1', scheduled_at: AHEAD }] }));
    expect(times(values)).toEqual([['p1', '']]);
  });

  it('copied is a new one: named so, booked for nothing, and none of its posts is one that exists', () => {
    const copy = copyOfSocialCampaign('INSTAGRAM')(t, source([stored({ scheduled_at: AHEAD, idea_id: 'i1' })], { plan: [{ post_id: 'p1', scheduled_at: AHEAD }] }, { state: 'SENT', scheduled_at: AHEAD }));
    expect(copy).toMatchObject({ name: 'Copy of Weekend reels', when: 'NOW', at: '', goal: 'More bookings', account_ids: ['ig1'], needs_approval: true });
    expect(copy.posts).toMatchObject([{ id: '', scheduled_at: '', text: 'Join us', idea_id: 'i1' }]);
  });
});
