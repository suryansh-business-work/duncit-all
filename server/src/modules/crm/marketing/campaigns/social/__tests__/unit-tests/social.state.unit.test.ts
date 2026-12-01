/** Where a campaign of posts is, read off its posts. */
import { errorOf, failedCount, holdReason, newlyOut, socialActions, statusOf, timesOf, type CampaignPost } from '../../social.state';
import type { PublishedPost, SocialCampaignStatus } from '../../socialCampaign.model';
import { NOW, hoursAgo } from '../fakeNetwork';

type Target = CampaignPost['targets'][number];
const target = (over: Partial<Target> = {}): Target => ({ account_id: 'a1', status: 'PENDING', ...over });
const post = (over: Partial<CampaignPost> = {}): CampaignPost => ({ _id: 'p1', status: 'DRAFT', scheduled_at: null, published_at: null, targets: [target()], ...over });
const out = (over: Partial<Target> = {}): Target => target({ status: 'PUBLISHED', external_id: 'x1', permalink: 'https://x.com/1', published_at: hoursAgo(1), ...over });
const published = (over: Partial<PublishedPost> = {}): PublishedPost => ({
  post_id: 'p1',
  account_id: 'a1',
  external_id: 'x1',
  permalink: '',
  text: '',
  media_url: '',
  media_type: null,
  post_type: 'FEED',
  published_at: hoursAgo(1),
  figures: {},
  gaps: {},
  read_at: null,
  seen_at: null,
  gone_at: null,
  acknowledged_at: null,
  acknowledged_by: null,
  ...over,
});
const status = (posts: CampaignPost[], current: SocialCampaignStatus = 'SCHEDULED', known: PublishedPost[] = []) => statusOf({ status: current, published: known }, posts, NOW);

const later = new Date(NOW.getTime() + 3_600_000);
const scheduled = (over: Partial<CampaignPost> = {}) => post({ status: 'SCHEDULED', scheduled_at: later, ...over });
const sent = (over: Partial<CampaignPost> = {}) => post({ status: 'PUBLISHED', targets: [out()], ...over });

describe('statusOf', () => {
  it('is a draft while all of it is, or when nothing of it is left', () => {
    expect(status([post(), post()])).toBe('DRAFT');
    expect(status([], 'SCHEDULED')).toBe('DRAFT');
  });

  it('is scheduled while it waits for its time or for a reviewer', () => {
    expect(status([scheduled(), post()])).toBe('SCHEDULED');
    expect(status([post({ status: 'PENDING_APPROVAL', scheduled_at: hoursAgo(1) })])).toBe('SCHEDULED');
    expect(status([post({ status: 'SCHEDULED' })])).toBe('SCHEDULED');
  });

  it('is going out once any of it is due, tried, going or out', () => {
    expect(status([scheduled({ scheduled_at: hoursAgo(0) })])).toBe('SENDING');
    expect(status([scheduled({ targets: [target({ attempts: 1 })] })])).toBe('SENDING');
    expect(status([post({ status: 'PUBLISHING' }), scheduled()])).toBe('SENDING');
    expect(status([sent(), scheduled()])).toBe('SENDING');
    // Out on one account, and waiting to try the other again.
    expect(status([scheduled({ targets: [out(), target({ account_id: 'a2', attempts: 1 })] })])).toBe('SENDING');
  });

  it('is sent, partly sent or failed once nothing is waiting', () => {
    expect(status([sent(), sent()])).toBe('SENT');
    expect(status([sent(), post({ status: 'FAILED', targets: [target({ status: 'FAILED' })] })])).toBe('PARTIAL');
    expect(status([post({ status: 'PARTIAL', targets: [out(), target({ status: 'FAILED' })] })])).toBe('PARTIAL');
    // A reviewer sent one back; the rest is out.
    expect(status([sent(), post()])).toBe('PARTIAL');
    expect(status([post({ status: 'FAILED', targets: [target({ status: 'FAILED' })] }), post()])).toBe('FAILED');
  });

  it('stays as it was once its posts are deleted here, for what is out stays out', () => {
    expect(status([], 'SENT', [published()])).toBe('SENT');
    expect(status([post()], 'PARTIAL', [published()])).toBe('PARTIAL');
  });

  it('stays called off, whatever its posts do', () => expect(status([sent(), scheduled()], 'CANCELLED')).toBe('CANCELLED'));
});

describe('newlyOut', () => {
  it('finds each account a post is out on, once, oldest first', () => {
    const posts = [
      sent({ _id: 'p2', text: 'Dogs '.repeat(200), media_url: 'https://cdn/x.jpg', media_type: 'IMAGE', post_type: 'REEL', targets: [out({ account_id: 'a2', published_at: hoursAgo(1) }), out({ published_at: hoursAgo(3) }), target({ account_id: 'a3', status: 'FAILED' })] }),
      scheduled({ _id: 'p3' }),
    ];
    const found = newlyOut([], posts, NOW);
    expect(found.map((one) => [one.post_id, one.account_id])).toEqual([['p2', 'a1'], ['p2', 'a2']]);
    expect(found[0]).toMatchObject({ external_id: 'x1', permalink: 'https://x.com/1', media_type: 'IMAGE', post_type: 'REEL', figures: {}, gaps: {}, read_at: null });
    expect(found[0].text).toHaveLength(500);
    expect(newlyOut([published({ post_id: 'p2', account_id: 'a1' })], posts, NOW).map((one) => one.account_id)).toEqual(['a2']);
  });

  it('makes do with what a target says', () => {
    const bare = { account_id: 'a1', status: 'PUBLISHED' as const };
    expect(newlyOut([], [post({ status: 'PUBLISHED', published_at: hoursAgo(2), targets: [bare] })], NOW)[0]).toMatchObject({ external_id: '', permalink: '', text: '', media_url: '', media_type: null, post_type: 'FEED', published_at: hoursAgo(2) });
    expect(newlyOut([], [post({ status: 'PUBLISHED', targets: [bare] })], NOW)[0].published_at).toEqual(NOW);
  });
});

describe('what is said of it', () => {
  it('gives the first refusal in the network’s own words, else the reviewer’s', () => {
    const refused = post({ status: 'FAILED', targets: [target({ status: 'FAILED', error: '' }), target({ status: 'FAILED', error: 'The caption is too long' })] });
    expect(errorOf([sent(), refused])).toBe('The caption is too long');
    expect(errorOf([post({ review_note: 'Too salesy' }), refused])).toBe('The caption is too long');
    expect(errorOf([post({ review_note: 'Too salesy' })])).toBe('Sent back by the reviewer: Too salesy');
    expect(errorOf([sent({ review_note: 'old note' })])).toBeNull();
  });

  it('counts the accounts that failed, and says when it waits for a reviewer', () => {
    expect(failedCount([post({ targets: [target({ status: 'FAILED' }), out()] }), post({ targets: [target({ status: 'FAILED' })] })])).toBe(2);
    expect(holdReason([scheduled(), post({ status: 'PENDING_APPROVAL' })])).toBe('APPROVAL');
    expect(holdReason([scheduled()])).toBe('');
  });
});

describe('timesOf', () => {
  const none = { started_at: null, sent_at: null };

  it('starts with its first post and ends with its last', () => {
    const posts = [published({ published_at: hoursAgo(5) }), published({ post_id: 'p2', published_at: hoursAgo(2) })];
    expect(timesOf(none, 'SENT', posts, NOW)).toEqual({ started_at: hoursAgo(5), sent_at: hoursAgo(2) });
    expect(timesOf(none, 'SENDING', posts, NOW)).toEqual({ started_at: hoursAgo(5), sent_at: null });
  });

  it('keeps the times it has, and has none before it starts', () => {
    const had = { started_at: hoursAgo(9), sent_at: hoursAgo(8) };
    expect(timesOf(had, 'SENT', [published()], NOW)).toEqual(had);
    expect(timesOf(had, 'CANCELLED', [], NOW)).toEqual(had);
    expect(timesOf(none, 'SCHEDULED', [], NOW)).toEqual(none);
    // It failed everywhere: it was tried, and it is over.
    expect(timesOf(none, 'FAILED', [], NOW)).toEqual({ started_at: NOW, sent_at: NOW });
  });
});

describe('socialActions', () => {
  it.each([
    ['DRAFT', 0, 0, ['EDIT', 'LAUNCH', 'DUPLICATE', 'DELETE']],
    ['SCHEDULED', 0, 0, ['EDIT', 'LAUNCH', 'CANCEL', 'DUPLICATE']],
    ['SENDING', 1, 0, ['CANCEL', 'DUPLICATE']],
    ['SENT', 3, 0, ['DUPLICATE']],
    ['PARTIAL', 2, 1, ['RETRY', 'DUPLICATE']],
    ['PARTIAL', 2, 0, ['DUPLICATE']],
    ['FAILED', 0, 2, ['RETRY', 'DUPLICATE', 'DELETE']],
    ['FAILED', 0, 0, ['DUPLICATE', 'DELETE']],
    ['CANCELLED', 0, 0, ['DUPLICATE', 'DELETE']],
    ['CANCELLED', 1, 0, ['DUPLICATE']],
  ] as const)('%s with %i out and %i failed', (state, sentCount, failed, actions) => expect(socialActions({ state, sent: sentCount, failed })).toEqual(actions));
});
