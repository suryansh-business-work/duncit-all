/** A campaign brought up to date with its posts and its links. None of it counts as a change somebody made. */
import { Types } from 'mongoose';
import { SocialScheduledPostModel } from '../../../../social/social.publish.model';
import { forgetCampaignSettings, updateCampaignSettings } from '../../../campaignSettings.service';
import { followPosts, postsOf, readLinks } from '../../social.refresh';
import { MarketingSocialCampaignModel } from '../../socialCampaign.model';
import { NOW, hoursAgo } from '../fakeNetwork';
import { IMAGE, campaignOf, click, connected, indexesBuilt, inHours, publish, published, queued, stored, trackedLink } from '../fixtures';

beforeAll(indexesBuilt, 60_000);

const waiting = (accounts: readonly string[], over: Record<string, unknown> = {}) => ({
  status: 'SCHEDULED',
  scheduled_at: inHours(1),
  targets: accounts.map((account_id) => ({ account_id, platform: 'INSTAGRAM' })),
  ...over,
});

beforeEach(forgetCampaignSettings);

describe('a campaign and its posts', () => {
  it('waits while they wait, and is out once they are', async () => {
    const account = await connected('INSTAGRAM');
    const doc = await campaignOf({ status: 'DRAFT', account_ids: [account] });
    const post = await queued(doc.campaign_id, waiting([account]));
    await followPosts(doc);
    const waits = await stored(doc.campaign_id);
    expect(waits).toMatchObject({ status: 'SCHEDULED', sent_count: 0, started_at: null, sent_at: null, published: [] });

    await publish(post._id);
    await followPosts(waits, NOW);
    const out = await stored(doc.campaign_id);
    expect(out).toMatchObject({ status: 'SENT', sent_count: 1, failed_count: 0, started_at: NOW, sent_at: NOW, error: null });
    expect(out.published).toEqual([
      {
        post_id: String(post._id),
        account_id: account,
        external_id: `net-${account}`,
        permalink: 'https://net.work/p',
        text: 'Pets of Pune',
        media_url: IMAGE.url,
        media_type: 'IMAGE',
        post_type: 'FEED',
        published_at: NOW,
        figures: {},
        gaps: {},
        read_at: null,
        seen_at: null,
        gone_at: null,
        acknowledged_at: null,
        acknowledged_by: null,
      },
    ]);
    expect(out.updated_at).toEqual(doc.updated_at);
  });

  it('counts a post once for each account, whoever looks at the same moment', async () => {
    const accounts = [await connected('INSTAGRAM'), await connected('INSTAGRAM')];
    const doc = await campaignOf({ status: 'SENDING' });
    await publish((await queued(doc.campaign_id, waiting(accounts)))._id);
    await Promise.all([followPosts(doc, NOW), followPosts(doc, NOW)]);
    const { published: out, sent_count } = await stored(doc.campaign_id);
    expect(out.map((one) => one.account_id).sort()).toEqual([...accounts].sort());
    expect(sent_count).toBe(2);
  });

  it('says what a network refused it for', async () => {
    const [good, bad] = [await connected('INSTAGRAM'), await connected('INSTAGRAM')];
    const doc = await campaignOf({ status: 'SENDING' });
    await publish((await queued(doc.campaign_id, waiting([good, bad])))._id, [bad]);
    await followPosts(doc, NOW);
    expect(await stored(doc.campaign_id)).toMatchObject({ status: 'PARTIAL', sent_count: 1, failed_count: 1, error: 'The network refused it' });
  });

  it('waits for whoever has to say yes, and says so', async () => {
    const doc = await campaignOf({ status: 'SCHEDULED', scheduled_at: inHours(1) });
    await queued(doc.campaign_id, waiting([await connected('INSTAGRAM')], { status: 'PENDING_APPROVAL', needs_approval: true }));
    await followPosts(doc, NOW);
    expect(await stored(doc.campaign_id)).toMatchObject({ status: 'SCHEDULED', hold_reason: 'APPROVAL' });
  });

  it('is a draft again, with no time, when every one of them was sent back or deleted', async () => {
    const sentBack = await campaignOf({ status: 'SCHEDULED', scheduled_at: inHours(1), hold_reason: 'APPROVAL' });
    await queued(sentBack.campaign_id, { review_note: 'Say where it is' });
    await followPosts(sentBack, NOW);
    expect(await stored(sentBack.campaign_id)).toMatchObject({ status: 'DRAFT', scheduled_at: null, hold_reason: '', error: 'Sent back by the reviewer: Say where it is' });

    const emptied = await campaignOf({ status: 'SCHEDULED', scheduled_at: inHours(1) });
    await followPosts(emptied, NOW);
    expect(await stored(emptied.campaign_id)).toMatchObject({ status: 'DRAFT', scheduled_at: null });
  });

  it('keeps what went out, although the post was deleted since', async () => {
    const out = published();
    const doc = await campaignOf({ status: 'SENT', started_at: hoursAgo(5), sent_at: hoursAgo(5), sent_count: 1, published: [out] });
    await followPosts(doc, NOW);
    expect(await stored(doc.campaign_id)).toMatchObject({ status: 'SENT', sent_count: 1, sent_at: hoursAgo(5), published: [out] });
  });

  it('stays called off when that happens while it is being looked at, and what went out is kept', async () => {
    const account = await connected('INSTAGRAM');
    const doc = await campaignOf({ status: 'SCHEDULED' });
    await publish((await queued(doc.campaign_id, waiting([account])))._id);
    await MarketingSocialCampaignModel.updateOne({ _id: doc._id }, { $set: { status: 'CANCELLED', sent_at: hoursAgo(1) } });
    await followPosts(doc, NOW);
    expect(await stored(doc.campaign_id)).toMatchObject({ status: 'CANCELLED', sent_at: hoursAgo(1), published: [{ account_id: account }] });
  });

  it('is of its own posts alone, in the order they were written', async () => {
    const doc = await campaignOf();
    const [one, two] = [await queued(doc.campaign_id, { text: 'One' }), await queued(doc.campaign_id, { text: 'Two' })];
    await queued('another');
    await SocialScheduledPostModel.create({ text: 'Of no campaign' });
    expect((await postsOf(doc.campaign_id)).map((post) => [String(post._id), post.text])).toEqual([[String(one._id), 'One'], [String(two._id), 'Two']]);
  });
});

describe('a campaign and its links', () => {
  it('keeps what each brought and what they brought together', async () => {
    const [pods, clubs] = [trackedLink(), trackedLink({ url: 'https://duncit.com/clubs' })];
    const doc = await campaignOf({ links: [pods, clubs] });
    const payment = { payment_id: new Types.ObjectId(), amount: 250, at: hoursAgo(1) };
    await click(pods.short_link_id, { ip_hash: 'asha', clicked_at: hoursAgo(2), journey: [{ step: 'SIGNED_UP', at: hoursAgo(2) }], conversions: [payment] });
    await click(pods.short_link_id, { ip_hash: 'ravi', clicked_at: hoursAgo(3) });
    await readLinks(doc, NOW);
    const after = await stored(doc.campaign_id);
    expect(after.links).toEqual([{ ...pods, clicks: 2, people: 2, signups: 1, payments: 1, revenue: 250, last_at: hoursAgo(2) }, clubs]);
    expect(after).toMatchObject({ click_count: 2, unique_click_count: 2, conversions: 1, revenue: 250, conversions_at: NOW });
    expect(after.updated_at).toEqual(doc.updated_at);
  });

  it('counts a booking for as long as the settings say', async () => {
    const own = trackedLink();
    const doc = await campaignOf({ links: [own] });
    await click(own.short_link_id, { user_id: new Types.ObjectId() });
    const seen = jest.spyOn(await import('../../social.clicks'), 'linkTotals');
    await updateCampaignSettings({ attribution_days: 3 });
    await readLinks(doc, NOW);
    expect(seen).toHaveBeenCalledWith([own.short_link_id], 3);
    seen.mockRestore();
  });

  it('is nothing before anybody follows one', async () => {
    const own = trackedLink();
    const doc = await campaignOf({ links: [own] });
    await readLinks(doc, NOW);
    expect(await stored(doc.campaign_id)).toMatchObject({ links: [own], click_count: 0, unique_click_count: 0, conversions: 0, revenue: 0, conversions_at: NOW });
  });
});
