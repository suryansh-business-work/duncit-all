import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import type { SocialChannel } from '../../channels';
import { newPost, type CampaignPostValues } from '../posts/post-values';
import { ACCOUNTS_MAX, blankSocialCampaign, GOAL_MAX, POSTS_MAX, socialCampaignSchema, toSocialInput, type SocialCampaignValues } from '.';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });

const NOW = new Date('2026-11-30T08:00:00.000Z');
const AHEAD = '2026-12-05T04:30:00.000Z';
const LATER = '2026-12-12T04:30:00.000Z';
const PASSED = '2026-11-29T04:30:00.000Z';

const IMAGE = { url: 'https://ik.imagekit.io/duncit/run.jpg', type: 'IMAGE' as const };
const VIDEO = { url: 'https://ik.imagekit.io/duncit/run.mp4', type: 'VIDEO' as const };

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
});

afterEach(() => {
  vi.useRealTimers();
});

const valid = (over: Partial<SocialCampaignValues> = {}): SocialCampaignValues => ({
  ...blankSocialCampaign(),
  name: 'Weekend reels',
  account_ids: ['ig1'],
  posts: [newPost({ text: 'Join us', media: [IMAGE] })],
  ...over,
});

/** What the form says, by the field it says it under. */
const problems = (over: Partial<SocialCampaignValues>, channel: SocialChannel = 'INSTAGRAM', usable: ReadonlySet<string> | null = null): Record<string, string> => {
  const result = socialCampaignSchema(t, channel, usable).safeParse(valid(over));
  return Object.fromEntries((result.error?.issues ?? []).map((issue) => [issue.path.join('.'), issue.message]));
};

describe('a campaign that can go out', () => {
  it('needs an account, a name and a post', () => {
    expect(problems({})).toEqual({});
    expect(problems({ account_ids: [], name: 'ab', posts: [] })).toEqual({
      account_ids: 'Pick at least one account to post to',
      name: 'Use at least 3 characters',
      posts: 'Write at least one post',
    });
  });

  it('holds no more than the server takes', () => {
    const many = (count: number) => Array.from({ length: count }, (_, index) => `a${index}`);
    expect(problems({ account_ids: many(ACCOUNTS_MAX) })).toEqual({});
    expect(problems({ account_ids: many(ACCOUNTS_MAX + 1) })).toEqual({ account_ids: 'Pick at most 20 accounts' });
    expect(problems({ goal: 'x'.repeat(GOAL_MAX) })).toEqual({});
    expect(problems({ goal: 'x'.repeat(GOAL_MAX + 1) })).toEqual({ goal: 'Use at most 200 characters' });
    const posts = (count: number) => Array.from({ length: count }, () => newPost({ text: 'Join us', media: [IMAGE] }));
    expect(problems({ posts: posts(POSTS_MAX) })).toEqual({});
    expect(problems({ posts: posts(POSTS_MAX + 1) })).toEqual({ posts: 'A campaign takes at most 30 posts' });
  });

  it('goes out on accounts that can be posted to, once it is known which', () => {
    expect(problems({ account_ids: ['ig1', 'gone'] }, 'INSTAGRAM', null)).toEqual({});
    expect(problems({ account_ids: ['ig1', 'gone'] }, 'INSTAGRAM', new Set(['ig1', 'gone']))).toEqual({});
    expect(problems({ account_ids: ['ig1', 'gone'] }, 'INSTAGRAM', new Set(['ig1']))).toEqual({ account_ids: 'Reconnect or take out the accounts that cannot be posted to' });
  });

  it.each<[SocialChannel, Partial<CampaignPostValues>]>([
    ['INSTAGRAM', { text: 'No picture' }],
    ['YOUTUBE', { text: 'A picture', media: [IMAGE] }],
    ['X', { text: 'x'.repeat(281) }],
    ['LINKEDIN', { media: [IMAGE] }],
    ['FACEBOOK', { text: '', media: [] }],
    ['THREADS', { text: 'x'.repeat(501) }],
  ])('%s is held to the rules the composer has for it', (channel, post) => {
    expect(problems({ posts: [newPost(post)] }, channel)).toEqual({ posts: 'Finish the posts that are not ready first' });
  });

  it('may be a post of nothing but a video on a network that asks for one', () => {
    expect(problems({ posts: [newPost({ text: 'Watch it', media: [VIDEO] })] }, 'YOUTUBE')).toEqual({});
  });

  it('has no post whose own time has passed', () => {
    expect(problems({ posts: [newPost({ text: 'Join us', media: [IMAGE], scheduled_at: AHEAD })] })).toEqual({});
    expect(problems({ posts: [newPost({ text: 'Join us', media: [IMAGE], scheduled_at: PASSED })] })).toEqual({ posts: 'Finish the posts that are not ready first' });
  });

  it('needs a time to come when it is for later', () => {
    expect(problems({ when: 'LATER', at: '' })).toEqual({ at: 'Pick a date and time' });
    expect(problems({ when: 'LATER', at: PASSED }).at).toContain('That time has passed');
    expect(problems({ when: 'LATER', at: AHEAD })).toEqual({});
  });
});

describe('what is sent to the server', () => {
  it('is everything that was written, trimmed, saved and done with in one go', () => {
    const post = newPost({ text: ' Join us ', media: [{ ...IMAGE, width: 1080, height: null }], first_comment: ' #run ', collaborators: ['the.park'], scheduled_at: AHEAD, idea_id: 'i1' });
    expect(toSocialInput('INSTAGRAM', valid({ name: ' Weekend reels ', description: ' x ', goal: ' y ', posts: [post], needs_approval: true, when: 'LATER', at: LATER }), undefined, 'LATER')).toEqual({
      channel: 'INSTAGRAM',
      name: 'Weekend reels',
      description: 'x',
      goal: 'y',
      account_ids: ['ig1'],
      posts: [{ text: ' Join us ', media: [IMAGE], post_type: 'FEED', first_comment: '#run', collaborators: ['the.park'], scheduled_at: AHEAD, idea_id: 'i1' }],
      needs_approval: true,
      schedule: { when: 'LATER', at: LATER },
    });
  });

  it('is kept as a draft whatever time was picked, over the campaign it changes', () => {
    expect(toSocialInput('X', valid({ when: 'LATER', at: LATER }), 's1', 'DRAFT')).toMatchObject({ id: 's1', channel: 'X', schedule: { when: 'DRAFT' } });
  });

  it('names a saved post, and leaves what it was made from to what is stored', () => {
    const { posts } = toSocialInput('INSTAGRAM', valid({ posts: [newPost({ id: 'p1', idea_id: 'i1', reel_project_id: 'r1', pod_id: 'd1' }), newPost({ reel_project_id: 'r2', pod_id: 'd2' })] }), 's1', 'NOW');
    expect(posts[0]).toMatchObject({ id: 'p1', scheduled_at: null });
    for (const origin of ['idea_id', 'reel_project_id', 'pod_id']) expect(posts[0]).not.toHaveProperty(origin);
    expect(posts[1]).toMatchObject({ reel_project_id: 'r2', pod_id: 'd2' });
    expect(posts[1]).not.toHaveProperty('id');
  });
});
