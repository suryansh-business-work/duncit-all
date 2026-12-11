/**
 * Writing a campaign of posts, sending it, calling it off and trying it again,
 * against a real database and the composer's real service. Only the network send
 * and the media check are stood in for.
 */
jest.mock('@modules/crm/marketing/social/social.publisher', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.publisher'),
  publishNow: jest.fn(),
}));
jest.mock('@modules/crm/marketing/social/social.media.check', () => ({ mediaReachProblems: jest.fn(async () => []) }));

import { MarketingRunModel } from '../../../../runs/marketingRun.model';
import { ShortLinkModel } from '../../../../shortLink.model';
import { SocialAccountModel } from '../../../../social/social.model';
import { publishNow } from '../../../../social/social.publisher';
import { SocialScheduledPostModel } from '../../../../social/social.publish.model';
import { socialPublishService } from '../../../../social/social.publish.service';
import { updateCampaignSettings } from '../../../campaignSettings.service';
import { campaignSlug } from '../../../campaignUtm';
import type { SocialCampaignInput } from '../../social.input';
import { cancelSocialCampaign, launchSocialCampaign, removeSocialCampaign, retrySocialCampaign, saveSocialCampaign, socialCampaignById } from '../../social.service';
import { MarketingSocialCampaignModel } from '../../socialCampaign.model';
import { CLIP, IMAGE, PHOTO, POSTER, campaignOf, connected, editor, indexesBuilt, inHours, manager, postsIn, publish, queued, stored } from '../fixtures';

beforeAll(indexesBuilt, 60_000);

const send = publishNow as jest.Mock;
const boss = manager();

let account = '';

const input = (over: Partial<SocialCampaignInput> = {}): SocialCampaignInput => ({
  channel: 'INSTAGRAM',
  name: 'Diwali dogs',
  account_ids: [account],
  posts: [{ text: 'One', media: [IMAGE] }, { text: 'Two', media: [PHOTO], scheduled_at: null }],
  ...over,
});

const refusal = (work: Promise<unknown>) => work.then(() => { throw new Error('it was not refused'); }, (error: { message: string; extensions: { code: string; field?: string } }) => error);

beforeEach(async () => {
  send.mockReset().mockResolvedValue(undefined);
  await Promise.all([
    MarketingSocialCampaignModel.deleteMany({}),
    SocialScheduledPostModel.deleteMany({}),
    SocialAccountModel.deleteMany({}),
    ShortLinkModel.deleteMany({}),
    MarketingRunModel.deleteMany({}),
  ]);
  await updateCampaignSettings({ utm_enabled: true });
  account = await connected('INSTAGRAM');
});

describe('saving', () => {
  it('writes each post as a draft of Publishing, in order, with the campaign on it', async () => {
    const at = inHours(5);
    const doc = await saveSocialCampaign(
      input({
        description: 'Two posts',
        goal: '50 bookings',
        posts: [
          { text: 'One https://duncit.com/pods', media: [IMAGE, CLIP], collaborators: ['duncit.pune'], first_comment: 'First!' },
          { text: 'Two', media: [CLIP], post_type: 'REEL', scheduled_at: at.toISOString() },
        ],
      }),
      boss
    );
    expect(doc).toMatchObject({ channel: 'INSTAGRAM', name: 'Diwali dogs', description: 'Two posts', goal: '50 bookings', status: 'DRAFT', account_ids: [account], audience_name: 'Duncit INSTAGRAM', needs_approval: false, created_by: boss.id, scheduled_at: null });
    const [one, two] = await postsIn(doc.campaign_id);
    expect(doc.plan).toEqual([{ post_id: String(one._id), at: null }, { post_id: String(two._id), at }]);
    // A draft keeps its links as they were typed.
    expect(one).toMatchObject({ text: 'One https://duncit.com/pods', status: 'DRAFT', scheduled_at: null, collaborators: ['duncit.pune'], first_comment: 'First!' });
    expect(one.media).toHaveLength(2);
    expect(two).toMatchObject({ status: 'DRAFT', post_type: 'REEL', scheduled_at: at });
    expect(await ShortLinkModel.countDocuments()).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });

  it('takes a half-written one: no accounts, no posts, words that are not there yet', async () => {
    expect(await saveSocialCampaign(input({ account_ids: [], posts: [] }), boss)).toMatchObject({ status: 'DRAFT', plan: [], audience_name: '' });
    const wordless = await saveSocialCampaign(input({ posts: [{}] }), boss);
    expect((await postsIn(wordless.campaign_id))[0]).toMatchObject({ text: '', media: [] });
  });

  it('changes a saved one: posts edited, added, put in order and left out', async () => {
    const doc = await saveSocialCampaign(input({ posts: [{ text: 'One', media: [IMAGE] }, { text: 'Two', media: [PHOTO] }, { text: 'Three', media: [POSTER] }] }), boss);
    const [one, two, three] = doc.plan.map((post) => post.post_id);
    const again = await saveSocialCampaign(input({ id: doc.campaign_id, name: 'Diwali cats', posts: [{ id: three, text: 'Three!', media: [POSTER] }, { text: 'Four', media: [CLIP] }, { id: one, text: 'One', media: [IMAGE] }] }), boss);
    const posts = await postsIn(doc.campaign_id);
    const text = new Map(posts.map((post) => [String(post._id), post.text]));
    expect(again).toMatchObject({ campaign_id: doc.campaign_id, name: 'Diwali cats' });
    expect(again.plan.map((post) => text.get(post.post_id))).toEqual(['Three!', 'Four', 'One']);
    expect(text.has(two)).toBe(false);
  });

  it('keeps the reel and the pod a post carries when an edit does not mention them', async () => {
    const reel = '65a1b2c3d4e5f6a7b8c9d0e1';
    const doc = await saveSocialCampaign(input({ posts: [{ text: 'One', media: [CLIP], reel_project_id: reel, pod_id: reel }] }), boss);
    const id = doc.plan[0].post_id;
    await saveSocialCampaign(input({ id: doc.campaign_id, posts: [{ id, text: 'One!', media: [CLIP] }] }), boss);
    expect((await postsIn(doc.campaign_id))[0]).toMatchObject({ text: 'One!', reel_project_id: reel, pod_id: reel });
    await saveSocialCampaign(input({ id: doc.campaign_id, posts: [{ id, text: 'One!', media: [CLIP], reel_project_id: null }] }), boss);
    expect((await postsIn(doc.campaign_id))[0].reel_project_id).toBe('');
  });

  it('names an account by its handle, or by its network, when it has no name', async () => {
    const [plain, handled] = [await connected('INSTAGRAM', { name: '' }), await connected('INSTAGRAM', { name: '', handle: 'duncit.pune' })];
    expect((await saveSocialCampaign(input({ account_ids: [plain, handled] }), boss)).audience_name.split(', ').sort()).toEqual(['Instagram', 'duncit.pune']);
  });

  it('marks the one an editor saves as needing a yes, and the one a manager says so of', async () => {
    expect((await saveSocialCampaign(input(), editor())).needs_approval).toBe(true);
    expect((await saveSocialCampaign(input({ needs_approval: true }), boss)).needs_approval).toBe(true);
  });

  it.each([
    ['an account of another network', async () => ({ account_ids: [await connected('FACEBOOK')] }), 'Pick connected Instagram accounts only', 'account_ids'],
    ['an account that is gone', async () => ({ account_ids: ['65a1b2c3d4e5f6a7b8c9d0e1'] }), 'Pick connected Instagram accounts only', 'account_ids'],
    ['an account that is not one', async () => ({ account_ids: ['me'] }), 'Pick connected Instagram accounts only', 'account_ids'],
    ['a post of somebody else’s', async () => ({ posts: [{ id: String((await queued('another'))._id), text: 'Mine now' }] }), 'One of the posts is not part of this campaign', 'posts'],
    ['a name that is too short', async () => ({ name: 'Hi' }), 'name: ', 'name'],
  ])('refuses %s', async (_what, over, message, field) => {
    const error = await refusal(saveSocialCampaign(input(await over()), boss));
    expect(error.message).toContain(message);
    expect(error.extensions).toEqual({ code: 'BAD_USER_INPUT', field });
  });

  it('leaves nothing behind when a new one cannot be written down', async () => {
    await refusal(saveSocialCampaign(input({ posts: [{ text: 'One', media: [IMAGE] }, { text: 'Two', media: [{ url: 'https://evil.test/x.jpg', type: 'IMAGE' }] }] }), boss));
    expect(await MarketingSocialCampaignModel.countDocuments()).toBe(0);
    expect(await SocialScheduledPostModel.countDocuments()).toBe(0);
  });

  it('refuses one post twice', async () => {
    const doc = await saveSocialCampaign(input(), boss);
    const id = doc.plan[0].post_id;
    expect((await refusal(saveSocialCampaign(input({ id: doc.campaign_id, posts: [{ id, text: 'a' }, { id, text: 'b' }] }), boss))).message).toBe('One of the posts is not part of this campaign');
  });

  it('keeps a campaign on its network, and knows one that does not exist', async () => {
    const doc = await saveSocialCampaign(input(), boss);
    const facebook = await connected('FACEBOOK');
    const moved = await refusal(saveSocialCampaign(input({ id: doc.campaign_id, channel: 'FACEBOOK', account_ids: [facebook] }), boss));
    expect(moved.message).toContain('A campaign stays on its network');
    expect(moved.extensions.field).toBe('channel');
    expect((await refusal(saveSocialCampaign(input({ id: 'nobody' }), boss))).extensions.code).toBe('NOT_FOUND');
  });

  it('refuses to change one that has started, and puts back where it is when a post of it is already going', async () => {
    const doc = await saveSocialCampaign(input(), boss);
    await MarketingSocialCampaignModel.updateOne({ campaign_id: doc.campaign_id }, { $set: { status: 'SENT' } });
    expect((await refusal(saveSocialCampaign(input({ id: doc.campaign_id }), boss))).message).toBe('That campaign has started and cannot be changed');

    const at = inHours(4);
    const other = await saveSocialCampaign(input(), boss);
    await launchSocialCampaign(other.campaign_id, at, boss);
    await publish(other.plan[0].post_id);
    const error = await refusal(saveSocialCampaign(input({ id: other.campaign_id, posts: [] }), boss));
    expect(error.message).toBe('Some of its posts are already out, so it cannot be changed any more');
    expect(await stored(other.campaign_id)).toMatchObject({ status: 'SENDING', scheduled_at: at });
  });
});

describe('launching', () => {
  it('sends every post now, its links the campaign’s own, and keeps who it went to', async () => {
    const doc = await saveSocialCampaign(input({ posts: [{ text: 'One https://duncit.com/pods', media: [IMAGE] }, { text: 'Two', media: [PHOTO] }] }), boss);
    await launchSocialCampaign(doc.campaign_id, null, boss);
    const launched = await stored(doc.campaign_id);
    const posts = await postsIn(doc.campaign_id);
    expect(posts.map((post) => post.status)).toEqual(['SCHEDULED', 'SCHEDULED']);
    expect(send.mock.calls.map(([id]) => id).sort()).toEqual(posts.map((post) => String(post._id)).sort());
    expect(launched).toMatchObject({ status: 'SENDING', scheduled_at: null, accounts: [{ account_id: account, name: 'Duncit INSTAGRAM', followers: 1200 }], utm: { source: 'instagram', medium: 'campaign', campaign: campaignSlug('Diwali dogs', doc.campaign_id) } });
    expect(launched.started_at).not.toBeNull();
    expect(posts[0].text).toBe(`One ${launched.links[0].short_url}`);
    expect(launched.links).toHaveLength(1);
  });

  it('schedules the ones without a time for the campaign’s, and the others for their own', async () => {
    const [campaignAt, ownAt] = [inHours(10), inHours(3)];
    const doc = await saveSocialCampaign(input({ posts: [{ text: 'One', media: [IMAGE] }, { text: 'Two', media: [PHOTO], scheduled_at: ownAt.toISOString() }] }), boss);
    await launchSocialCampaign(doc.campaign_id, campaignAt, boss);
    expect((await postsIn(doc.campaign_id)).map((post) => [post.status, post.scheduled_at])).toEqual([['SCHEDULED', campaignAt], ['SCHEDULED', ownAt]]);
    // It is for when its first post goes.
    expect(await stored(doc.campaign_id)).toMatchObject({ status: 'SCHEDULED', scheduled_at: ownAt, started_at: null, sent_at: null });
    expect(send).not.toHaveBeenCalled();
  });

  it('sends now what has no time, and leaves the rest for its own', async () => {
    const ownAt = inHours(3);
    const doc = await saveSocialCampaign(input({ posts: [{ text: 'One', media: [IMAGE] }, { text: 'Two', media: [PHOTO], scheduled_at: ownAt.toISOString() }] }), boss);
    await launchSocialCampaign(doc.campaign_id, null, boss);
    expect(send).toHaveBeenCalledTimes(1);
    expect(await stored(doc.campaign_id)).toMatchObject({ status: 'SENDING', scheduled_at: null });
    expect((await postsIn(doc.campaign_id))[1].scheduled_at).toEqual(ownAt);
  });

  it('can be launched again at another time while nothing of it is out', async () => {
    const [first, second] = [inHours(3), inHours(6)];
    const doc = await saveSocialCampaign(input(), boss);
    await launchSocialCampaign(doc.campaign_id, first, boss);
    await launchSocialCampaign(doc.campaign_id, second, boss);
    expect((await postsIn(doc.campaign_id)).map((post) => post.scheduled_at)).toEqual([second, second]);
    expect((await stored(doc.campaign_id)).scheduled_at).toEqual(second);
  });

  it('takes along a draft added from the calendar, and leaves one already in the queue', async () => {
    const doc = await saveSocialCampaign(input({ posts: [{ text: 'One', media: [IMAGE] }] }), boss);
    const target = { account_id: account, platform: 'INSTAGRAM' };
    const draft = await queued(doc.campaign_id, { text: 'Loose', media: [PHOTO], media_url: PHOTO.url });
    const waiting = await queued(doc.campaign_id, { text: 'Waiting', media: [POSTER], media_url: POSTER.url, status: 'SCHEDULED', scheduled_at: inHours(50), targets: [target] });
    const at = inHours(2);
    await launchSocialCampaign(doc.campaign_id, at, boss);
    const byId = new Map((await postsIn(doc.campaign_id)).map((post) => [String(post._id), post]));
    expect(byId.get(String(draft._id))).toMatchObject({ status: 'SCHEDULED', scheduled_at: at });
    expect(byId.get(String(waiting._id))?.scheduled_at).toEqual(waiting.scheduled_at);
  });

  it('passes over a post that was deleted from the calendar', async () => {
    const doc = await saveSocialCampaign(input(), boss);
    await socialPublishService.remove(doc.plan[0].post_id);
    await launchSocialCampaign(doc.campaign_id, inHours(2), boss);
    expect((await postsIn(doc.campaign_id)).map((post) => post.status)).toEqual(['SCHEDULED']);
  });

  it('waits for a reviewer when an editor launches it, even one a manager wrote', async () => {
    const doc = await saveSocialCampaign(input(), boss);
    await launchSocialCampaign(doc.campaign_id, null, editor());
    expect((await postsIn(doc.campaign_id)).map((post) => [post.status, post.needs_approval])).toEqual([['PENDING_APPROVAL', true], ['PENDING_APPROVAL', true]]);
    expect(await stored(doc.campaign_id)).toMatchObject({ status: 'SCHEDULED', hold_reason: 'APPROVAL', needs_approval: true, started_at: null });
    expect(await MarketingRunModel.countDocuments({ 'links.campaign_id': doc.campaign_id, status: 'AWAITING_APPROVAL' })).toBe(2);
    expect(send).not.toHaveBeenCalled();
  });

  it('puts no tag on when the settings leave tags out', async () => {
    await updateCampaignSettings({ utm_enabled: false });
    const doc = await saveSocialCampaign(input(), boss);
    await launchSocialCampaign(doc.campaign_id, inHours(1), boss);
    expect((await stored(doc.campaign_id)).utm).toBeNull();
  });

  it('checks every post before the first leaves', async () => {
    const doc = await saveSocialCampaign(input({ posts: [{ text: 'One', media: [IMAGE] }, { text: 'No picture' }] }), boss);
    const error = await refusal(launchSocialCampaign(doc.campaign_id, null, boss));
    expect(error.message).toContain('Instagram needs image or video media');
    expect(send).not.toHaveBeenCalled();
    expect((await postsIn(doc.campaign_id)).map((post) => post.status)).toEqual(['DRAFT', 'DRAFT']);
    expect((await stored(doc.campaign_id)).status).toBe('DRAFT');
  });

  it.each([
    ['without an account', { account_ids: [] }, 'Pick at least one account', 'account_ids'],
    ['without a post', { posts: [] }, 'Write at least one post', 'posts'],
    ['with a time that has passed', { posts: [{ text: 'One', media: [IMAGE] }, { text: 'Two', media: [PHOTO], scheduled_at: inHours(-1).toISOString() }] }, 'The time of post 2 has passed', 'posts'],
  ])('is refused %s', async (_what, over, message, field) => {
    const doc = await saveSocialCampaign(input(over), boss);
    const error = await refusal(launchSocialCampaign(doc.campaign_id, null, boss));
    expect(error.message).toContain(message);
    expect(error.extensions.field).toBe(field);
  });

  it('is refused once an account is disconnected, or has to be connected again', async () => {
    const doc = await saveSocialCampaign(input(), boss);
    await SocialAccountModel.updateOne({ _id: account }, { $set: { status: 'EXPIRED' } });
    expect((await refusal(launchSocialCampaign(doc.campaign_id, null, boss))).message).toContain('Reconnect Duncit INSTAGRAM');
    await SocialAccountModel.deleteMany({});
    expect((await refusal(launchSocialCampaign(doc.campaign_id, null, boss))).message).toBe('Pick connected Instagram accounts only');
  });

  it('is refused whole, before any post is queued, when two of its posts carry the same picture', async () => {
    const doc = await saveSocialCampaign(input({ posts: [{ text: 'One', media: [IMAGE] }, { text: 'Two', media: [IMAGE] }] }), boss);
    const before = (await stored(doc.campaign_id)).status;
    const error = await refusal(launchSocialCampaign(doc.campaign_id, inHours(2), boss));
    expect(error).toMatchObject({ message: expect.stringMatching(/^Duncit INSTAGRAM already gets the same picture or video on \d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC\.$/), extensions: { code: 'BAD_USER_INPUT' } });
    expect((await postsIn(doc.campaign_id)).map((post) => post.status)).toEqual(['DRAFT', 'DRAFT']);
    expect((await stored(doc.campaign_id)).status).toBe(before);
    expect(send).not.toHaveBeenCalled();
  });

  it('is refused when any of it is out, has started, or is launched by somebody else meanwhile', async () => {
    const doc = await saveSocialCampaign(input(), boss);
    await launchSocialCampaign(doc.campaign_id, inHours(1), boss);
    await publish(doc.plan[0].post_id);
    expect((await refusal(launchSocialCampaign(doc.campaign_id, null, boss))).message).toBe('Some of its posts are already out');

    await MarketingSocialCampaignModel.updateOne({ campaign_id: doc.campaign_id }, { $set: { status: 'SENT' } });
    expect((await refusal(launchSocialCampaign(doc.campaign_id, null, boss))).message).toBe('That campaign has already started');

    // Its own picture: the first campaign's are already queued for the account, and the guard would refuse them first.
    const raced = await saveSocialCampaign(input({ posts: [{ text: 'Three', media: [POSTER] }] }), boss);
    const spy = jest.spyOn(MarketingSocialCampaignModel, 'findOneAndUpdate').mockResolvedValueOnce(null as never);
    expect((await refusal(launchSocialCampaign(raced.campaign_id, null, boss))).message).toBe('That campaign has already started');
    spy.mockRestore();
    expect(send).not.toHaveBeenCalled();
    expect((await refusal(launchSocialCampaign('nobody', null, boss))).extensions.code).toBe('NOT_FOUND');
  });
});

describe('calling it off', () => {
  it('takes back what has not gone out, and it stays called off', async () => {
    const doc = await saveSocialCampaign(input(), boss);
    await launchSocialCampaign(doc.campaign_id, inHours(2), boss);
    await publish(doc.plan[0].post_id);
    await cancelSocialCampaign(doc.campaign_id, boss);
    const cancelled = await stored(doc.campaign_id);
    expect((await postsIn(doc.campaign_id)).map((post) => post.status)).toEqual(['PUBLISHED', 'DRAFT']);
    expect(cancelled).toMatchObject({ status: 'CANCELLED', sent_count: 1 });
    expect(cancelled.sent_at).not.toBeNull();
    expect((await refusal(cancelSocialCampaign(doc.campaign_id, boss))).message).toBe('Only a campaign that has not finished can be cancelled');
    expect((await refusal(cancelSocialCampaign('nobody', boss))).extensions.code).toBe('NOT_FOUND');
  });
});

describe('trying it again', () => {
  it('sends the accounts that failed again', async () => {
    const second = await connected('INSTAGRAM');
    const doc = await saveSocialCampaign(input({ account_ids: [account, second], posts: [{ text: 'One', media: [IMAGE] }] }), boss);
    await launchSocialCampaign(doc.campaign_id, inHours(1), boss);
    await publish(doc.plan[0].post_id, [second]);
    await MarketingSocialCampaignModel.updateOne({ campaign_id: doc.campaign_id }, { $set: { status: 'PARTIAL' } });
    await retrySocialCampaign(doc.campaign_id, boss);
    const [post] = await postsIn(doc.campaign_id);
    expect(post.targets.map((target) => target.status)).toEqual(['PUBLISHED', 'PENDING']);
    expect((await stored(doc.campaign_id)).status).toBe('SENDING');
    expect(send).toHaveBeenCalledWith(doc.plan[0].post_id, boss.id);
  });

  it('is refused when it did not fail, or nothing of it is left to try', async () => {
    const doc = await saveSocialCampaign(input(), boss);
    expect((await refusal(retrySocialCampaign(doc.campaign_id, boss))).message).toBe('Only a campaign that failed somewhere can be tried again');
    await MarketingSocialCampaignModel.updateOne({ campaign_id: doc.campaign_id }, { $set: { status: 'FAILED' } });
    expect((await refusal(retrySocialCampaign(doc.campaign_id, boss))).message).toBe('There is nothing left to try again');
  });
});

describe('deleting', () => {
  it('takes its posts with it', async () => {
    const doc = await saveSocialCampaign(input(), boss);
    await removeSocialCampaign(doc.campaign_id);
    expect(await MarketingSocialCampaignModel.countDocuments()).toBe(0);
    expect(await SocialScheduledPostModel.countDocuments()).toBe(0);
  });

  it('is refused once any of it went out, even from the calendar, and while it is on its way', async () => {
    const doc = await saveSocialCampaign(input(), boss);
    await publish(doc.plan[0].post_id);
    expect((await refusal(removeSocialCampaign(doc.campaign_id))).message).toContain('A campaign that went out is kept');
    expect(await stored(doc.campaign_id)).toMatchObject({ status: 'PARTIAL', sent_count: 1 });

    const cancelled = await campaignOf({ status: 'SCHEDULED', channel: 'INSTAGRAM' });
    await queued(cancelled.campaign_id, { status: 'SCHEDULED', scheduled_at: inHours(1), targets: [{ account_id: account, platform: 'INSTAGRAM' }] });
    expect((await refusal(removeSocialCampaign(cancelled.campaign_id))).message).toContain('A campaign that went out is kept');
  });

  it('knows a campaign that does not exist', async () => {
    await expect(socialCampaignById('nobody')).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });
});
