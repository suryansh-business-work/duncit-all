/**
 * A post that belongs to a social campaign, through the composer's service: it
 * keeps its campaign, its links are the campaign's before anything checks it,
 * and it can be checked, listed and taken back as one of the campaign's.
 */
jest.mock('@modules/crm/marketing/social/social.publisher', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.publisher'),
  publishNow: jest.fn(),
}));
jest.mock('@modules/crm/marketing/social/social.media.check', () => ({ mediaReachProblems: jest.fn(async () => []) }));

import { Types } from 'mongoose';
import { MarketingRunModel } from '../../../runs/marketingRun.model';
import { ShortLinkModel } from '../../../shortLink.model';
import { MarketingSocialCampaignModel } from '../../../campaigns/social/socialCampaign.model';
import { SocialAccountModel } from '../../social.model';
import { publishDue } from '../../social.publisher';
import { SocialScheduledPostModel } from '../../social.publish.model';
import { socialPublishService as svc, type ScheduledPostInput } from '../../social.publish.service';

const USER = new Types.ObjectId().toHexString();
const LINK = 'https://duncit.com/pods/dog-park';

let campaign = '';
let account = '';

const input = (over: Partial<ScheduledPostInput> = {}): ScheduledPostInput => ({ text: `Book: ${LINK}`, account_ids: [account], mode: 'SCHEDULE', scheduled_at: new Date(Date.now() + 3_600_000).toISOString(), ...over });
const stored = (id: string) => SocialScheduledPostModel.findById(id).lean();

beforeEach(async () => {
  await Promise.all([
    MarketingSocialCampaignModel.deleteMany({}),
    SocialScheduledPostModel.deleteMany({}),
    SocialAccountModel.deleteMany({}),
    ShortLinkModel.deleteMany({}),
    MarketingRunModel.deleteMany({}),
  ]);
  campaign = new Types.ObjectId().toHexString();
  await MarketingSocialCampaignModel.create({ campaign_id: campaign, channel: 'FACEBOOK', name: 'Diwali dogs' });
  account = String((await SocialAccountModel.create({ provider: 'FACEBOOK', platform: 'FACEBOOK', external_id: 'page-1', name: 'Duncit' }))._id);
});

describe('the campaign a post belongs to', () => {
  it('is kept with it, and an edit that does not mention it keeps it', async () => {
    const made = await svc.create(input({ campaign_id: campaign }), USER);
    expect(made.campaign_id).toBe(campaign);
    const edited = await svc.update(made.id, input({ text: 'Another text' }), USER);
    expect(edited.campaign_id).toBe(campaign);
    expect((await svc.update(made.id, input({ campaign_id: '' }), USER)).campaign_id).toBe('');
  });

  it('is none for any other post, and must be a campaign', async () => {
    expect((await svc.create(input(), USER)).campaign_id).toBe('');
    await expect(svc.create(input({ campaign_id: 'nobody' }), USER)).rejects.toMatchObject({ message: 'That campaign link is not valid.', extensions: { code: 'BAD_USER_INPUT' } });
    const made = await svc.create(input({ campaign_id: campaign }), USER);
    await expect(svc.update(made.id, input({ campaign_id: 'nobody' }), USER)).rejects.toThrow('That campaign link is not valid.');
  });

  it('is named wherever the post is shown', async () => {
    const made = await svc.create(input({ campaign_id: campaign }), USER);
    const named = { id: campaign, channel: 'FACEBOOK', name: 'Diwali dogs' };
    expect(made.campaign).toEqual(named);
    expect((await svc.get(made.id)).campaign).toEqual(named);
    await svc.create(input({ text: 'Of no campaign' }), USER);
    expect((await svc.list('QUEUE')).map((post) => post.campaign)).toEqual(expect.arrayContaining([named, null]));
    await MarketingSocialCampaignModel.deleteMany({});
    expect((await svc.get(made.id)).campaign).toBeNull();
  });

  it('is none for a post stored before there were campaigns', async () => {
    const { insertedId } = await SocialScheduledPostModel.collection.insertOne({ text: 'An old draft', status: 'DRAFT', updated_at: new Date() } as never);
    expect(await svc.list('DRAFTS')).toEqual([expect.objectContaining({ id: String(insertedId), text: 'An old draft', campaign_id: '', campaign: null })]);
    expect(await svc.update(String(insertedId), input({ mode: 'DRAFT' }), USER)).toMatchObject({ text: `Book: ${LINK}`, campaign_id: '' });
  });

  it('is named on the run that waits for its approval and on the run that publishes it', async () => {
    const waiting = await svc.create(input({ campaign_id: campaign, needs_approval: true }), USER);
    const approval = await MarketingRunModel.findById(waiting.approval_run_id).lean();
    expect(approval?.links).toMatchObject({ post_id: waiting.id, campaign_id: campaign });
    const due = await svc.create(input({ campaign_id: campaign }), USER);
    await SocialScheduledPostModel.updateOne({ _id: due.id }, { $set: { scheduled_at: new Date(0) } });
    await publishDue();
    const published = await MarketingRunModel.findOne({ 'links.post_id': due.id }).lean();
    expect(published?.links?.campaign_id).toBe(campaign);
    const plain = await svc.create(input({ needs_approval: true }), USER);
    expect((await MarketingRunModel.findById(plain.approval_run_id).lean())?.links?.campaign_id).toBe('');
  });
});

describe('its links', () => {
  it('are the campaign’s own before the post is stored, and a draft keeps what was typed', async () => {
    const draft = await svc.create(input({ campaign_id: campaign, mode: 'DRAFT', scheduled_at: null }), USER);
    expect(draft.text).toBe(`Book: ${LINK}`);
    expect(await ShortLinkModel.countDocuments()).toBe(0);
    const launched = await svc.update(draft.id, input(), USER);
    const [link] = await ShortLinkModel.find().lean();
    expect(link).toMatchObject({ destination_url: LINK, campaign_id: campaign, source: 'FACEBOOK' });
    expect(launched.text).toMatch(new RegExp(`^Book: https?://.+/${link.code}$`));
    expect((await svc.create(input(), USER)).text).toBe(`Book: ${LINK}`);
  });

  it('are what the network’s limit is checked against', async () => {
    await MarketingSocialCampaignModel.create({ campaign_id: 'x-campaign', channel: 'X', name: 'On X' });
    const x = String((await SocialAccountModel.create({ provider: 'X', platform: 'X', external_id: 'x-1', name: 'Duncit on X' }))._id);
    const long = `${'d'.repeat(230)} ${LINK}?utm_content=${'p'.repeat(60)}`;
    await expect(svc.create(input({ account_ids: [x], text: long }), USER)).rejects.toThrow('X allows 280 characters');
    const made = await svc.create(input({ account_ids: [x], text: long, campaign_id: 'x-campaign' }), USER);
    expect([...made.text].length).toBeLessThanOrEqual(280);
  });
});

describe('check', () => {
  it('passes what could be saved, saves nothing, and answers the post as the Publishing Guard saw it', async () => {
    const at = input().scheduled_at ?? '';
    const [checked, ...more] = await svc.check(input({ campaign_id: campaign, scheduled_at: at }), USER);
    expect(more).toEqual([]);
    expect(checked).toMatchObject({ account_ids: [account], at: new Date(at), now: false, pod_id: '', media: [], post_type: 'FEED' });
    expect(checked.text).toMatch(/^Book: https:\/\//);
    expect(await SocialScheduledPostModel.countDocuments()).toBe(0);
  });

  it('answers nothing for a draft, which the guard never holds up', async () => {
    await expect(svc.check(input({ mode: 'DRAFT' }), USER)).resolves.toEqual([]);
  });

  it.each([
    [{ account_ids: [] }, 'Pick at least one account to post to.'],
    [{ scheduled_at: new Date(0).toISOString() }, 'Pick a time in the future to schedule this post.'],
    [{ reel_project_id: 'nope' }, 'That reel link is not valid.'],
    [{ pod_id: 'nope' }, 'That pod link is not valid.'],
    [{ campaign_id: 'nobody' }, 'That campaign link is not valid.'],
    [{ text: 'x'.repeat(63_207) }, 'Facebook allows 63206 characters.'],
  ])('refuses %j', async (over, message) => {
    await expect(svc.check(input(over), USER)).rejects.toThrow(message);
  });
});

describe('ofCampaign', () => {
  it('lists a campaign’s posts and no others, in the order they were written', async () => {
    const first = await svc.create(input({ campaign_id: campaign, text: 'One' }), USER);
    await svc.create(input({ text: 'Not its own' }), USER);
    const second = await svc.create(input({ campaign_id: campaign, text: 'Two' }), USER);
    expect((await svc.ofCampaign(campaign)).map((post) => [post.id, post.text])).toEqual([[first.id, 'One'], [second.id, 'Two']]);
  });
});

describe('withdraw', () => {
  it('makes a scheduled post a draft again', async () => {
    const { id } = await svc.create(input({ campaign_id: campaign }), USER);
    expect(await svc.withdraw(id, USER)).toBe(true);
    expect(await stored(id)).toMatchObject({ status: 'DRAFT', scheduled_at: null, campaign_id: campaign });
  });

  it('closes the approval of one that was waiting for it', async () => {
    const { id, approval_run_id } = await svc.create(input({ needs_approval: true }), USER);
    expect(await svc.withdraw(id, USER)).toBe(true);
    expect(await stored(id)).toMatchObject({ status: 'DRAFT', approval_run_id: '' });
    expect((await MarketingRunModel.findById(approval_run_id).lean())?.status).toBe('CANCELLED');
  });

  it('ends one that is out somewhere as it is, without losing where it is out', async () => {
    const other = String((await SocialAccountModel.create({ provider: 'FACEBOOK', platform: 'FACEBOOK', external_id: 'page-2', name: 'Two' }))._id);
    const { id } = await svc.create(input({ account_ids: [account, other] }), USER);
    await SocialScheduledPostModel.updateOne({ _id: id, 'targets.account_id': account }, { $set: { 'targets.$.status': 'PUBLISHED', 'targets.$.external_id': 'fb-1' } });
    expect(await svc.withdraw(id, USER)).toBe(true);
    const post = await stored(id);
    expect(post?.status).toBe('PARTIAL');
    expect(post?.targets.find((target) => target.account_id === account)).toMatchObject({ status: 'PUBLISHED', external_id: 'fb-1' });
    expect(post?.targets.find((target) => target.account_id === other)).toMatchObject({ status: 'FAILED', error: 'Called off before it was tried again.' });
  });

  it.each(['DRAFT', 'PUBLISHING', 'PUBLISHED'])('leaves one that is %s alone', async (status) => {
    const { id } = await svc.create(input(), USER);
    await SocialScheduledPostModel.updateOne({ _id: id }, { $set: { status } });
    expect(await svc.withdraw(id, USER)).toBe(false);
    expect((await stored(id))?.status).toBe(status);
  });

  it('leaves one the publisher claims while it is being taken back', async () => {
    const { id } = await svc.create(input(), USER);
    const spy = jest.spyOn(SocialScheduledPostModel, 'updateOne').mockImplementationOnce((() => Promise.resolve({ modifiedCount: 0 })) as never);
    expect(await svc.withdraw(id, USER)).toBe(false);
    spy.mockRestore();
    expect((await stored(id))?.status).toBe('SCHEDULED');
  });
});
