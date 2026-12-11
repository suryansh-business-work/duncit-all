/**
 * The Publishing Guard against a real database: its settings and emergency
 * stop, and every rule a post meant to go out is held to (daily limit,
 * minimum gap, same media, almost the same text, the pod it promotes).
 * Nothing here sends anything.
 */
import { Types } from 'mongoose';
import { PodModel } from '@modules/pods/pod/pod.model';
import { SocialAccountModel, SocialPostModel } from '../../social.model';
import { SocialScheduledPostModel } from '../../social.publish.model';
import { guardProblems, storedGuardPost, when, type GuardPost } from '../../social.publishGuard';
import {
  GUARD_DEFAULTS,
  SocialPublishGuardModel,
  isPublishingStopped,
  loadPublishGuard,
  savePublishGuardLimits,
  setPublishingStopped,
} from '../../social.publishGuard.model';

const USER = new Types.ObjectId().toHexString();
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const AT = new Date('2027-03-10T12:00:00.000Z');
const IMAGE = 'https://ik.imagekit.io/duncit/walk.jpg';
const OTHER = 'https://ik.imagekit.io/duncit/other.jpg';
const CAPTION = 'Join our Sunday dog walk at Cubbon Park with fresh coffee after';
const DIFFERENT = 'Cats nap all afternoon while the rain keeps falling outside';

let account = '';

const connect = (over: Record<string, unknown> = {}) =>
  SocialAccountModel.create({ provider: 'INSTAGRAM', platform: 'INSTAGRAM', external_id: `ig-${new Types.ObjectId().toHexString()}`, name: 'Duncit Pune', ...over });

const post = (over: Partial<GuardPost> = {}): GuardPost => ({
  text: CAPTION,
  media: [{ url: IMAGE }],
  post_type: 'FEED',
  account_ids: [account],
  at: AT,
  now: false,
  ...over,
});

/** A post already queued (or out) for the account, `offset` away from AT. */
const queued = (offset: number, over: Record<string, unknown> = {}) =>
  SocialScheduledPostModel.create({
    text: DIFFERENT,
    media: [{ url: OTHER, type: 'IMAGE' }],
    media_url: OTHER,
    status: 'SCHEDULED',
    scheduled_at: new Date(AT.getTime() + offset),
    targets: [{ account_id: account, platform: 'INSTAGRAM', status: 'PENDING' }],
    ...over,
  });

const livePod = (over: Record<string, unknown> = {}) =>
  PodModel.collection.insertOne({ pod_date_time: new Date(AT.getTime() + 2 * DAY), is_active: true, deleted_at: null, completed_at: null, ...over } as never);

beforeEach(async () => {
  await Promise.all([
    SocialPublishGuardModel.deleteMany({}),
    SocialScheduledPostModel.deleteMany({}),
    SocialPostModel.deleteMany({}),
    SocialAccountModel.deleteMany({}),
    PodModel.deleteMany({}),
  ]);
  account = String((await connect())._id);
});

describe('the settings', () => {
  it('read as the defaults until somebody saves them, and publishing runs', async () => {
    expect(await loadPublishGuard()).toEqual({
      stopped: false,
      stop_reason: '',
      stopped_by: '',
      stopped_at: null,
      ...GUARD_DEFAULTS,
      updated_by: '',
      updated_at: null,
    });
    expect(GUARD_DEFAULTS).toEqual({ daily_limit: 25, min_interval_minutes: 0, duplicate_window_days: 14, caption_similarity: 90 });
    expect(await isPublishingStopped()).toBe(false);
  });

  it('change only the limits given; null keeps a limit as it is', async () => {
    await savePublishGuardLimits({ daily_limit: 5, min_interval_minutes: 30 }, USER);
    const saved = await savePublishGuardLimits({ daily_limit: null, caption_similarity: 80 }, USER);
    expect(saved).toMatchObject({ daily_limit: 5, min_interval_minutes: 30, duplicate_window_days: 14, caption_similarity: 80, updated_by: USER });
    expect(saved.updated_at).toBeInstanceOf(Date);
  });

  it.each([
    [{ daily_limit: 0 }, /^daily_limit: /],
    [{ daily_limit: 51 }, /^daily_limit: /],
    [{ daily_limit: 2.5 }, /^daily_limit: /],
    [{ min_interval_minutes: -1 }, /^min_interval_minutes: /],
    [{ min_interval_minutes: 1441 }, /^min_interval_minutes: /],
    [{ duplicate_window_days: 91 }, /^duplicate_window_days: /],
    [{ caption_similarity: 49 }, /^caption_similarity: /],
    [{ caption_similarity: 101 }, /^caption_similarity: /],
    [{ stopped: true }, /^guard: /],
  ])('refuse %j, and keep what was there', async (input, message) => {
    await expect(savePublishGuardLimits(input, USER)).rejects.toMatchObject({ message: expect.stringMatching(message), extensions: { code: 'BAD_USER_INPUT' } });
    expect(await SocialPublishGuardModel.countDocuments()).toBe(0);
  });

  it('name every wrong limit at once', async () => {
    await expect(savePublishGuardLimits({ daily_limit: 0, caption_similarity: 10 }, USER)).rejects.toThrow(/^daily_limit: .+; caption_similarity: /);
  });
});

describe('the emergency stop', () => {
  it('needs a reason, kept within 300 characters', async () => {
    await expect(setPublishingStopped(true, '  ', USER)).rejects.toThrow('Say why publishing is being stopped.');
    await expect(setPublishingStopped(true, null, USER)).rejects.toThrow('Say why publishing is being stopped.');
    await expect(setPublishingStopped(true, 'x'.repeat(301), USER)).rejects.toThrow('Keep the reason within 300 characters.');
    expect(await isPublishingStopped()).toBe(false);
  });

  it('records who stopped publishing, when and why, and starting again clears it', async () => {
    const stopped = await setPublishingStopped(true, ' Wrong prices in the queue ', USER);
    expect(stopped).toMatchObject({ stopped: true, stop_reason: 'Wrong prices in the queue', stopped_by: USER, updated_by: USER });
    expect(stopped.stopped_at).toBeInstanceOf(Date);
    expect(await isPublishingStopped()).toBe(true);
    const started = await setPublishingStopped(false, undefined, USER);
    expect(started).toMatchObject({ stopped: false, stop_reason: '', stopped_by: '', stopped_at: null });
    expect(await isPublishingStopped()).toBe(false);
  });

  it('keeps the limits as they were', async () => {
    await savePublishGuardLimits({ daily_limit: 3 }, USER);
    expect((await setPublishingStopped(true, 'Audit', USER)).daily_limit).toBe(3);
  });
});

describe('guardProblems', () => {
  it('finds nothing for a post with nothing near it', async () => {
    await queued(20 * DAY, { media: [{ url: IMAGE, type: 'IMAGE' }], text: CAPTION });
    expect(await guardProblems(post())).toEqual([]);
  });

  it('refuses posting now while publishing is stopped, but lets a post wait in the queue', async () => {
    await setPublishingStopped(true, 'Brand review', USER);
    expect(await guardProblems(post({ now: true }))).toEqual(['Publishing is stopped: Brand review. A manager can turn it back on in Social Accounts › Guard.']);
    expect(await guardProblems(post())).toEqual([]);
  });

  describe('the pod a post promotes', () => {
    it('is not asked about without a pod, or with an id that is not one', async () => {
      expect(await guardProblems(post({ pod_id: '' }))).toEqual([]);
      expect(await guardProblems(post({ pod_id: 'nope' }))).toEqual([]);
    });

    it('lets a live, visible pod that starts after the post through', async () => {
      const { insertedId } = await livePod();
      expect(await guardProblems(post({ pod_id: String(insertedId) }))).toEqual([]);
    });

    it.each([
      ['cancelled', { deleted_at: AT }],
      ['finished', { completed_at: AT }],
      ['not published', { is_active: false }],
      ['hidden (a test pod)', { is_hidden: true }],
      ['hidden with its club', { hidden_by_club: true }],
      ['refused by its venue', { venue_approval_status: 'DECLINED' }],
    ])('refuses one that is %s', async (_why, over) => {
      const { insertedId } = await livePod(over);
      expect(await guardProblems(post({ pod_id: String(insertedId) }))).toEqual([
        'The pod this post promotes is not live: it is cancelled, finished, hidden or not published.',
      ]);
    });

    it('refuses one that does not exist', async () => {
      expect(await guardProblems(post({ pod_id: new Types.ObjectId().toHexString() }))).toHaveLength(1);
    });

    it.each([
      ['starts before the post', { pod_date_time: new Date(AT.getTime() - HOUR) }],
      ['starts the moment the post goes out', { pod_date_time: AT }],
      ['has no start', { pod_date_time: null }],
    ])('refuses a pod that %s', async (_why, over) => {
      const { insertedId } = await livePod(over);
      expect(await guardProblems(post({ pod_id: String(insertedId) }))).toEqual(['The pod this post promotes starts before the post would go out.']);
    });
  });

  describe('the daily limit', () => {
    beforeEach(() => savePublishGuardLimits({ daily_limit: 2 }, USER));

    it('refuses a post that would make one 24 hours hold more than the limit, looking back', async () => {
      await queued(-23 * HOUR);
      await queued(-HOUR);
      expect(await guardProblems(post())).toEqual([`Duncit Pune already has 2 posts in the 24 hours around ${when(AT)}; the limit is 2 a day.`]);
    });

    it('and looking ahead', async () => {
      await queued(HOUR);
      await queued(23 * HOUR);
      expect(await guardProblems(post())).toHaveLength(1);
    });

    it('lets a post through when the others are a full day away on either side', async () => {
      await queued(-DAY);
      await queued(-HOUR);
      await queued(DAY);
      expect(await guardProblems(post())).toEqual([]);
    });

    it('does not count a target that failed, another account, a draft, the post itself or posts made in the app', async () => {
      const other = String((await connect({ name: 'Duncit Goa' }))._id);
      await queued(-HOUR, { targets: [{ account_id: account, platform: 'INSTAGRAM', status: 'FAILED' }], status: 'FAILED' });
      await queued(-HOUR, { status: 'PARTIAL', targets: [{ account_id: account, platform: 'INSTAGRAM', status: 'FAILED' }, { account_id: other, platform: 'INSTAGRAM', status: 'PUBLISHED' }] });
      await queued(-HOUR, { targets: [{ account_id: other, platform: 'INSTAGRAM', status: 'PENDING' }] });
      await queued(-HOUR, { status: 'DRAFT' });
      const itself = await queued(0);
      await queued(-2 * HOUR);
      await SocialPostModel.create({ account_id: account, platform: 'INSTAGRAM', external_id: 'm-1', text: DIFFERENT, published_at: new Date(AT.getTime() - HOUR) });
      expect(await guardProblems(post({ id: String(itself._id) }))).toEqual([]);
      // Without its id the post would be compared with itself; an id that is not one excludes nothing.
      expect(await guardProblems(post({ id: 'not-an-id' }))).toHaveLength(1);
    });

    it('counts a post by the moment it went out on that network, not the time it was planned for', async () => {
      await queued(-3 * DAY, { status: 'PUBLISHED', targets: [{ account_id: account, platform: 'INSTAGRAM', status: 'PUBLISHED', published_at: new Date(AT.getTime() - HOUR) }] });
      await queued(-HOUR);
      expect(await guardProblems(post())).toHaveLength(1);
    });
  });

  describe('the minimum gap', () => {
    it('is off by default: two posts may share a minute', async () => {
      await queued(0);
      expect(await guardProblems(post())).toEqual([]);
    });

    it('refuses a post closer than the gap to another on the account, before or after it', async () => {
      await savePublishGuardLimits({ min_interval_minutes: 30 }, USER);
      const near = await queued(-10 * 60_000);
      expect(await guardProblems(post())).toEqual([`Duncit Pune already has a post at ${when(near.scheduled_at ?? AT)}; keep 30 minutes between two posts.`]);
      await near.deleteOne();
      await queued(29 * 60_000);
      expect(await guardProblems(post())).toHaveLength(1);
    });

    it('lets a post exactly the gap away through, and ignores posts made in the app', async () => {
      await savePublishGuardLimits({ min_interval_minutes: 30 }, USER);
      await queued(30 * 60_000);
      await SocialPostModel.create({ account_id: account, platform: 'INSTAGRAM', external_id: 'm-2', text: DIFFERENT, published_at: AT });
      expect(await guardProblems(post())).toEqual([]);
    });
  });

  describe('the same media', () => {
    it('refuses the same picture to the same account within the window, whatever the order or size', async () => {
      const twin = await queued(-5 * DAY, { media: [{ url: `${OTHER}?tr=w-300`, type: 'IMAGE' }, { url: IMAGE, type: 'IMAGE' }] });
      const problems = await guardProblems(post({ media: [{ url: IMAGE }, { url: OTHER }] }));
      expect(problems).toEqual([`Duncit Pune already gets the same picture or video on ${when(twin.scheduled_at ?? AT)}.`]);
    });

    it('lets it through outside the window, with the checks turned off, or as another type of post', async () => {
      await queued(15 * DAY, { media: [{ url: IMAGE, type: 'IMAGE' }] });
      expect(await guardProblems(post())).toEqual([]);
      await queued(DAY, { media: [{ url: IMAGE, type: 'IMAGE' }], post_type: 'STORY' });
      expect(await guardProblems(post())).toEqual([]);
      await savePublishGuardLimits({ duplicate_window_days: 0 }, USER);
      await queued(2 * DAY, { media: [{ url: IMAGE, type: 'IMAGE' }] });
      expect(await guardProblems(post())).toEqual([]);
    });

    it('never matches two posts without media', async () => {
      await queued(DAY, { media: [], media_url: '' });
      expect(await guardProblems(post({ media: [] }))).toEqual([]);
    });

    it('reads a post stored before carousels by its one piece, and one stored before post types as a feed post', async () => {
      await SocialScheduledPostModel.collection.insertOne({
        status: 'SCHEDULED',
        media_url: IMAGE,
        scheduled_at: new Date(AT.getTime() + DAY),
        targets: [{ account_id: account, platform: 'INSTAGRAM', status: 'PENDING' }],
      } as never);
      expect(await guardProblems(post({ text: '' }))).toEqual([`Duncit Pune already gets the same picture or video on ${when(new Date(AT.getTime() + DAY))}.`]);
      expect(await guardProblems(post({ text: '', post_type: 'REEL' }))).toEqual([]);
    });

    it('treats a stored post with neither a list nor a piece as one without media', async () => {
      await SocialScheduledPostModel.collection.insertOne({
        status: 'SCHEDULED',
        scheduled_at: new Date(AT.getTime() + DAY),
        targets: [{ account_id: account, platform: 'INSTAGRAM', status: 'PENDING' }],
      } as never);
      expect(await guardProblems(post({ media: [] }))).toEqual([]);
    });
  });

  describe('almost the same text', () => {
    it('refuses a caption as alike as the setting allows, from Duncit or made in the app', async () => {
      const twin = await queued(-2 * DAY, { text: `${CAPTION}!` });
      expect(await guardProblems(post({ media: [] }))).toEqual([`Duncit Pune already gets almost the same text on ${when(twin.scheduled_at ?? AT)}.`]);
      await twin.deleteOne();
      const at = new Date(AT.getTime() - 3 * DAY);
      await SocialPostModel.create({ account_id: account, platform: 'INSTAGRAM', external_id: 'm-3', text: CAPTION.toUpperCase(), published_at: at });
      expect(await guardProblems(post({ media: [] }))).toEqual([`Duncit Pune already gets almost the same text on ${when(at)}.`]);
    });

    it('lets a Story through, which carries no caption on Instagram', async () => {
      await SocialPostModel.create({ account_id: account, platform: 'INSTAGRAM', external_id: 'm-4', text: CAPTION, published_at: AT });
      expect(await guardProblems(post({ post_type: 'STORY' }))).toEqual([]);
    });

    it('lets a caption through below the setting, and compares nothing when the window is 0', async () => {
      await queued(DAY, { text: CAPTION.replace('after', 'later') });
      expect(await guardProblems(post({ media: [] }))).toEqual([]);
      await savePublishGuardLimits({ caption_similarity: 80 }, USER);
      expect(await guardProblems(post({ media: [] }))).toHaveLength(1);
      await savePublishGuardLimits({ duplicate_window_days: 0 }, USER);
      expect(await guardProblems(post({ media: [] }))).toEqual([]);
    });

    it('reads a post made in the app without text as an empty caption', async () => {
      await SocialPostModel.collection.insertOne({ account_id: account, platform: 'INSTAGRAM', external_id: 'm-5', published_at: AT } as never);
      expect(await guardProblems(post())).toEqual([]);
    });
  });

  it('names every problem with every account, in order, and an account by its handle or as "This account"', async () => {
    await savePublishGuardLimits({ daily_limit: 1 }, USER);
    const handled = String((await connect({ name: '', handle: 'duncit.goa' }))._id);
    const nameless = String((await connect({ name: '' }))._id);
    const gone = new Types.ObjectId().toHexString();
    const targets = [account, handled, nameless, gone].map((account_id) => ({ account_id, platform: 'INSTAGRAM', status: 'PENDING' }));
    await queued(HOUR, { media: [{ url: IMAGE, type: 'IMAGE' }], targets });
    const problems = await guardProblems(post({ account_ids: [account, handled, nameless, gone, account] }));
    const at = when(new Date(AT.getTime() + HOUR));
    expect(problems).toEqual(
      ['Duncit Pune', 'duncit.goa', 'This account', 'This account'].flatMap((name) => [
        `${name} already has 1 posts in the 24 hours around ${when(AT)}; the limit is 1 a day.`,
        `${name} already gets the same picture or video on ${at}.`,
      ])
    );
  });

  it('counts the posts of the same batch checked before as already queued', async () => {
    const sibling = post({ at: new Date(AT.getTime() + HOUR), text: DIFFERENT });
    expect(await guardProblems(post({ text: '' }), [sibling])).toEqual([`Duncit Pune already gets the same picture or video on ${when(sibling.at)}.`]);
    expect(await guardProblems(post({ text: '' }), [{ ...sibling, account_ids: [new Types.ObjectId().toHexString()] }])).toEqual([]);
  });
});

describe('storedGuardPost', () => {
  it('reads a stored post going out at a new time', () => {
    const _id = new Types.ObjectId();
    const targets = [{ account_id: account, status: 'PENDING' }];
    const media = [{ url: IMAGE }];
    expect(storedGuardPost({ _id, text: 'Hi', media, post_type: 'REEL', pod_id: 'p', targets }, AT)).toEqual({
      id: String(_id),
      text: 'Hi',
      media,
      post_type: 'REEL',
      account_ids: [account],
      at: AT,
      now: false,
      pod_id: 'p',
    });
  });

  it('fills in what a post stored before carousels, types, pods or text lacks', () => {
    expect(storedGuardPost({ _id: 'x', media: [], media_url: IMAGE, targets: [] }, AT)).toMatchObject({ text: '', media: [{ url: IMAGE }], post_type: 'FEED', pod_id: '' });
    expect(storedGuardPost({ _id: 'x', targets: [] }, AT).media).toEqual([{ url: '' }]);
  });
});
