/**
 * Whether the networks still have a campaign's posts: one that was taken down is
 * noticed once, one that cannot be asked about is never called deleted, and one
 * that is brought back is there again.
 */
jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));

import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { sealToken } from '../../../../social/social.tokens';
import { acknowledgeChannelDeleted, acknowledgeDeleted, checkPosts, deletedPostCounts } from '../../social.presence';
import { MarketingSocialCampaignModel, type PublishedPost } from '../../socialCampaign.model';
import { NOW, answer, hoursAgo, metaError, network, paths, refuse, silence } from '../fakeNetwork';
import { campaignOf, connected, indexesBuilt, published, stored } from '../fixtures';

beforeAll(indexesBuilt, 60_000);

const LATER = new Date(NOW.getTime() + 3_600_000);
const NOT_FOUND = metaError(100, 'Unsupported get request. Object with ID does not exist', { error_subcode: 33 });

let account = '';

const onInstagram = (over: Record<string, unknown> = {}) => connected('INSTAGRAM', { external_id: '9001', access_token: sealToken('ig-access'), ...over });

const campaignWith = (...posts: Partial<PublishedPost>[]) =>
  campaignOf({ status: 'SENT', account_ids: [account], published: posts.map((post) => published({ account_id: account, ...post })) });

const check = async (campaignId: string, now = NOW) => checkPosts(await stored(campaignId), now);

/** The account's own posts, as Instagram lists them. */
const lists = (...ids: string[]) => answer({ data: ids.map((id) => ({ id, timestamp: '2026-11-30T10:00:00+0000' })) });

const onlyPost = async (campaignId: string) => (await stored(campaignId)).published[0];

beforeEach(async () => {
  network.mockReset();
  await EnvEntryModel.create({ name: 'Instagram', category: 'SOCIAL_INSTAGRAM', is_default: true, config: { app_id: 'id', app_secret: 'shh' } });
  account = await onInstagram();
});
afterEach(() => jest.restoreAllMocks());

describe('a post that is up', () => {
  it('is there as of now, and the account is not listed', async () => {
    const doc = await campaignWith({ external_id: '111' });
    answer({ id: '111' });
    await check(doc.campaign_id);
    expect(paths()).toHaveLength(1);
    expect(await stored(doc.campaign_id)).toMatchObject({ checked_at: NOW, published: [{ seen_at: NOW, gone_at: null }] });
    // Nobody changed the campaign.
    expect((await stored(doc.campaign_id)).updated_at).toEqual(doc.updated_at);
  });
});

describe('a post that was taken down', () => {
  it('is gone when Instagram has no such post and does not list it among the account’s own', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockReturnValue(undefined as never);
    const doc = await campaignWith({ external_id: '111', seen_at: hoursAgo(1) }, { external_id: '222' });
    refuse(400, NOT_FOUND);
    answer({ id: '222' });
    lists('222', '333');
    await check(doc.campaign_id);
    expect(paths().map((path) => path.split('/').slice(2).join('/'))).toEqual(['111', '222', '9001/media']);
    expect((await stored(doc.campaign_id)).published).toMatchObject([
      { external_id: '111', seen_at: hoursAgo(1), gone_at: NOW },
      { external_id: '222', seen_at: NOW, gone_at: null },
    ]);
    expect(warn.mock.calls).toEqual([['campaigns', 'social-post-gone', expect.objectContaining({ campaign_id: doc.campaign_id, post_id: doc.published[0].post_id, channel: 'INSTAGRAM' })]]);
  });

  it('keeps when it was first noticed, and is news once', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockReturnValue(undefined as never);
    const doc = await campaignWith({ external_id: '111' });
    await inSequence([NOW, LATER], async (now) => {
      refuse(400, NOT_FOUND);
      lists();
      await check(doc.campaign_id, now);
    });
    expect((await onlyPost(doc.campaign_id)).gone_at).toEqual(NOW);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('is noticed of a campaign kept before posts were looked for', async () => {
    const doc = await campaignWith({ external_id: '111' });
    const unset = { 'published.0.gone_at': '', 'published.0.seen_at': '', 'published.0.acknowledged_at': '', checked_at: '' };
    await MarketingSocialCampaignModel.collection.updateOne({ _id: doc._id }, { $unset: unset });
    refuse(400, NOT_FOUND);
    lists();
    await check(doc.campaign_id);
    expect((await onlyPost(doc.campaign_id)).gone_at).toEqual(NOW);
    expect(await deletedPostCounts()).toEqual([{ channel: 'INSTAGRAM', count: 1 }]);
  });

  it('is there again once it is brought back, and is news again if it goes again', async () => {
    const doc = await campaignWith({ external_id: '111', gone_at: hoursAgo(2), acknowledged_at: hoursAgo(1), acknowledged_by: 'asha' });
    answer({ id: '111' });
    await check(doc.campaign_id);
    expect(await onlyPost(doc.campaign_id)).toMatchObject({ seen_at: NOW, gone_at: null, acknowledged_at: null, acknowledged_by: null });
    refuse(400, NOT_FOUND);
    lists();
    await check(doc.campaign_id, LATER);
    expect((await onlyPost(doc.campaign_id)).gone_at).toEqual(LATER);
    expect(await deletedPostCounts()).toEqual([{ channel: 'INSTAGRAM', count: 1 }]);
  });
});

describe('a post is never called deleted', () => {
  const stillUp = async (campaignId: string) => {
    expect((await onlyPost(campaignId)).gone_at).toBeNull();
    expect((await stored(campaignId)).checked_at).toEqual(NOW);
  };

  it('when Instagram lists it all the same', async () => {
    const doc = await campaignWith({ external_id: '111' });
    refuse(400, NOT_FOUND);
    lists('111');
    await check(doc.campaign_id);
    await stillUp(doc.campaign_id);
    expect(network).toHaveBeenCalledTimes(2);
  });

  it('when the account’s posts cannot be read either, and that is written down', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockReturnValue(undefined as never);
    const doc = await campaignWith({ external_id: '111' });
    refuse(400, NOT_FOUND);
    refuse(400, metaError(10, 'Application does not have permission for this action'));
    await check(doc.campaign_id);
    await stillUp(doc.campaign_id);
    expect(warn.mock.calls.map(([, what]) => what)).toEqual(['social-presence']);
  });

  it('when it went out a moment ago', async () => {
    const doc = await campaignWith({ external_id: '111', published_at: new Date(NOW.getTime() - 12_000) });
    refuse(400, NOT_FOUND);
    await check(doc.campaign_id);
    await stillUp(doc.campaign_id);
    expect(network).toHaveBeenCalledTimes(1);
  });

  it.each<[string, () => unknown]>([
    ['does not answer', silence],
    ['is asked too often', () => refuse(400, metaError(4))],
    ['has a bad moment', () => refuse(500, metaError(2))],
    ['says the access is over', () => refuse(401, metaError(190))],
  ])('when Instagram %s', async (_what, say) => {
    const doc = await campaignWith({ external_id: '111' });
    say();
    await check(doc.campaign_id);
    await stillUp(doc.campaign_id);
    expect(network).toHaveBeenCalledTimes(1);
  });

  it.each<[string, () => Promise<string>]>([
    ['has to be connected again', () => onInstagram({ external_id: '9002', status: 'EXPIRED' })],
    ['is no longer connected', () => Promise.resolve('6b0bd2a3b4d683873ae56ad9')],
  ])('when its account %s', async (_what, make) => {
    account = await make();
    const doc = await campaignWith({ external_id: '111' });
    await check(doc.campaign_id);
    await stillUp(doc.campaign_id);
    expect(network).not.toHaveBeenCalled();
  });

  it('when it is a story whose day is over, or a post the network never named', async () => {
    const doc = await campaignWith({ external_id: '111', post_type: 'STORY', published_at: hoursAgo(23.5) }, { external_id: '' });
    await check(doc.campaign_id);
    await stillUp(doc.campaign_id);
    expect(network).not.toHaveBeenCalled();

    const young = await campaignWith({ external_id: '111', post_type: 'STORY', published_at: hoursAgo(22) });
    answer({ id: '111' });
    await check(young.campaign_id);
    expect((await onlyPost(young.campaign_id)).seen_at).toEqual(NOW);
  });
});

describe('what is news', () => {
  it('is every deleted post nobody has acknowledged, by network', async () => {
    const doc = await campaignWith({ external_id: '1', gone_at: NOW }, { external_id: '2', gone_at: NOW }, { external_id: '3' });
    await campaignOf({ channel: 'YOUTUBE', published: [published({ gone_at: NOW, acknowledged_at: NOW }), published()] });
    expect(await deletedPostCounts()).toEqual([{ channel: 'INSTAGRAM', count: 2 }]);
    await acknowledgeDeleted(doc.campaign_id, 'asha', LATER);
    expect(await deletedPostCounts()).toEqual([]);
    const after = await stored(doc.campaign_id);
    expect(after.published.map((post) => [post.gone_at, post.acknowledged_at, post.acknowledged_by])).toEqual([[NOW, LATER, 'asha'], [NOW, LATER, 'asha'], [null, null, null]]);
    expect(after.updated_at).toEqual(doc.updated_at);
  });

  it('is not acknowledged twice: the first who did stands', async () => {
    const doc = await campaignWith({ external_id: '1', gone_at: NOW, acknowledged_at: NOW, acknowledged_by: 'asha' });
    await acknowledgeDeleted(doc.campaign_id, 'ravi', LATER);
    expect(await onlyPost(doc.campaign_id)).toMatchObject({ acknowledged_at: NOW, acknowledged_by: 'asha' });
  });
});

describe('everything on one network seen at once, from the sidebar', () => {
  it('acknowledges every campaign of that network, counts what was news, and leaves the other networks counted', async () => {
    const first = await campaignWith({ external_id: '1', gone_at: NOW }, { external_id: '2' });
    const second = await campaignWith({ external_id: '3', gone_at: NOW }, { external_id: '4', gone_at: NOW, acknowledged_at: NOW, acknowledged_by: 'asha' });
    await campaignOf({ channel: 'YOUTUBE', published: [published({ gone_at: NOW })] });

    expect(await acknowledgeChannelDeleted('INSTAGRAM', 'ravi', LATER)).toBe(2);

    expect(await deletedPostCounts()).toEqual([{ channel: 'YOUTUBE', count: 1 }]);
    expect((await stored(first.campaign_id)).published.map((post) => [post.acknowledged_at, post.acknowledged_by])).toEqual([[LATER, 'ravi'], [null, null]]);
    expect((await stored(second.campaign_id)).published.map((post) => [post.acknowledged_at, post.acknowledged_by])).toEqual([[LATER, 'ravi'], [NOW, 'asha']]);
    expect((await stored(first.campaign_id)).updated_at).toEqual(first.updated_at);
  });

  it('changes nothing, and says so, when that network has no news', async () => {
    const doc = await campaignWith({ external_id: '1', gone_at: NOW, acknowledged_at: NOW, acknowledged_by: 'asha' });
    expect(await acknowledgeChannelDeleted('INSTAGRAM', 'ravi', LATER)).toBe(0);
    expect(await onlyPost(doc.campaign_id)).toMatchObject({ acknowledged_at: NOW, acknowledged_by: 'asha' });
  });
});
