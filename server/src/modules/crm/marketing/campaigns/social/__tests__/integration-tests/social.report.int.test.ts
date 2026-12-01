/** Everything known of a campaign of posts, put together: in all, by post, by day, by link and by account. */
import { Types } from 'mongoose';
import { SocialAccountSnapshotModel, SocialCommentModel, SocialPostModel } from '../../../../social/social.model';
import { forgetCampaignSettings, updateCampaignSettings } from '../../../campaignSettings.service';
import { figuresView, whyMissing } from '../../social.figures';
import { socialCampaignInsights } from '../../social.report';
import type { PublishedPost, SocialCampaignDoc } from '../../socialCampaign.model';
import { SocialPostInsightModel, type SocialPostInsight } from '../../socialPostInsight.model';
import { NOW, hoursAgo } from '../fakeNetwork';
import { campaignOf, click, connected, indexesBuilt, published, trackedLink } from '../fixtures';

beforeAll(indexesBuilt, 60_000);

const id = () => new Types.ObjectId().toHexString();

/** What a network said of a post on a day; of the account itself when it is not told which post. */
const said = (account_id: string, day: string, figures: SocialPostInsight['figures'], over: Partial<SocialPostInsight> = {}) =>
  SocialPostInsightModel.create({ account_id, platform: 'INSTAGRAM', external_id: '', campaign_id: '', day, figures, gaps: {}, read_at: NOW, ...over });

const read = (doc: SocialCampaignDoc, now = NOW) => socialCampaignInsights(doc.channel, doc.campaign_id, now);

/** NOW is the evening of 30 November in Kolkata; the campaign started two days before it. */
async function campaignOut(over: Partial<SocialCampaignDoc> = {}, posts?: PublishedPost[]) {
  const [kept, gone] = [await connected('INSTAGRAM', { name: 'Duncit', handle: 'duncit.in', avatar_url: 'https://cdn.duncit.test/a.png' }), id()];
  const doc = await campaignOf({
    status: 'SENT',
    account_ids: [kept, gone],
    accounts: [{ account_id: kept, name: 'Duncit as it was', followers: 1100 }, { account_id: gone, name: 'Duncit Pune', followers: 300 }],
    started_at: hoursAgo(48),
    published: posts ?? [
      published({ account_id: kept, external_id: '11', published_at: hoursAgo(48), figures: { views: 150, reach: 100, engagement: 10 }, gaps: { saves: 'MISSING_PERMISSION' }, read_at: hoursAgo(1) }),
      published({ account_id: gone, external_id: '22', published_at: hoursAgo(47), gaps: { views: 'DISCONNECTED' } }),
    ],
    figures: { views: 150, reach: 100, engagement: 10 },
    gaps: { saves: 'MISSING_PERMISSION' },
    figures_at: hoursAgo(1),
    ...over,
  });
  return { doc, kept, gone };
}

beforeEach(forgetCampaignSettings);

describe('the figures of a campaign', () => {
  it('are each there, with a value or with why there is none', async () => {
    const { doc } = await campaignOut();
    const insights = await read(doc);
    expect(insights).toMatchObject({ id: doc.campaign_id, channel: 'INSTAGRAM', read_at: hoursAgo(1).toISOString(), reading: false, engagement_rate: 10 });
    expect(insights.figures).toHaveLength(14);
    expect(insights.figures).toEqual(expect.arrayContaining([
      { metric: 'VIEWS', value: 150, gap: null, why: '', posts: 1 },
      { metric: 'SAVES', value: null, gap: 'MISSING_PERMISSION', why: whyMissing('INSTAGRAM', 'MISSING_PERMISSION'), posts: 0 },
      { metric: 'LIKES', value: null, gap: 'NOT_YET', why: whyMissing('INSTAGRAM', 'NOT_YET'), posts: 0 },
      { metric: 'POST_CLICKS', value: null, gap: 'NOT_SUPPORTED', why: whyMissing('INSTAGRAM', 'NOT_SUPPORTED'), posts: 0 },
    ]));
  });

  it('are told of each post on each account, under the name the account has now or had', async () => {
    const { doc, kept, gone } = await campaignOut();
    const [one, two] = (await read(doc)).posts;
    expect(one).toEqual({
      post_id: doc.published[0].post_id,
      account_id: kept,
      account_name: 'Duncit',
      text: 'Pets of Pune',
      media_url: doc.published[0].media_url,
      permalink: 'https://instagram.com/p/1',
      published_at: hoursAgo(48).toISOString(),
      read_at: hoursAgo(1).toISOString(),
      last_seen_at: null,
      deleted_at: null,
      deletion_acknowledged_at: null,
      engagement_rate: 10,
      figures: figuresView('INSTAGRAM', 'post', doc.published[0], [doc.published[0]]),
    });
    expect(two).toMatchObject({ account_id: gone, account_name: 'Duncit Pune', read_at: null, engagement_rate: null });
    expect(two.figures.find((figure) => figure.metric === 'VIEWS')).toMatchObject({ gap: 'DISCONNECTED', posts: 0 });
  });

  it('say when a post was last there, when it was found deleted, and whether somebody saw that', async () => {
    const { doc } = await campaignOut({}, [
      published({ external_id: '11', seen_at: hoursAgo(3), gone_at: hoursAgo(2), acknowledged_at: hoursAgo(1), acknowledged_by: id() }),
      published({ external_id: '22', seen_at: hoursAgo(1) }),
    ]);
    expect((await read(doc)).posts).toMatchObject([
      { last_seen_at: hoursAgo(3).toISOString(), deleted_at: hoursAgo(2).toISOString(), deletion_acknowledged_at: hoursAgo(1).toISOString() },
      { last_seen_at: hoursAgo(1).toISOString(), deleted_at: null, deletion_acknowledged_at: null },
    ]);
  });

  it('name no account for a post moved to one that is not the campaign’s', async () => {
    const { doc } = await campaignOut({}, [published({ account_id: id() })]);
    expect((await read(doc)).posts[0].account_name).toBe('');
  });

  it('are being read while somebody reads them', async () => {
    const { doc } = await campaignOut({ reading_at: NOW });
    expect((await read(doc)).reading).toBe(true);
  });
});

describe('when they are read next', () => {
  it('is hours after the last time, and at once the first time', async () => {
    await updateCampaignSettings({ social_sync_hours: 4 });
    expect((await read((await campaignOut()).doc)).next_read_at).toBe(hoursAgo(-3).toISOString());
    expect((await read((await campaignOut({ figures_at: null })).doc)).next_read_at).toBe(NOW.toISOString());
  });

  it('is never, once its posts are too old to ask about or before any is out', async () => {
    await updateCampaignSettings({ social_insight_days: 2 });
    expect((await read((await campaignOut({}, [published({ published_at: hoursAgo(49) })])).doc)).next_read_at).toBeNull();
    expect((await read((await campaignOut({}, [published({ published_at: hoursAgo(49) }), published({ published_at: hoursAgo(48) })])).doc)).next_read_at).not.toBeNull();
    expect((await read(await campaignOf())).next_read_at).toBeNull();
  });
});

describe('day by day', () => {
  it('is what each day added, from the first post to the last day anything was heard', async () => {
    const link = trackedLink();
    const { doc, kept, gone } = await campaignOut({ links: [link] });
    const of = { campaign_id: doc.campaign_id };
    await said(kept, '2026-11-28', { views: 40, likes: 3 }, { ...of, external_id: '11' });
    await said(gone, '2026-11-28', { views: 10 }, { ...of, external_id: '22' });
    // Likes were not told that day, and a like was taken back by the next.
    await said(kept, '2026-11-29', { views: 100 }, { ...of, external_id: '11' });
    await said(kept, '2026-11-30', { views: 150, likes: 2 }, { ...of, external_id: '11' });
    await said(kept, '2026-11-30', { views: 999 }, { campaign_id: 'another', external_id: '33' });
    await click(link.short_link_id, { ip_hash: 'asha', clicked_at: hoursAgo(24) });
    await click(link.short_link_id, { ip_hash: 'asha', clicked_at: hoursAgo(23) });
    await SocialAccountSnapshotModel.create([{ account_id: kept, day: '2026-11-27', followers: 1100 }, { account_id: kept, day: '2026-11-29', followers: 1190 }]);
    const nothing = { reach: null, engagement: null, comments: null, shares: null, saves: null, link_clicks: null };
    expect((await read(doc)).trend).toEqual([
      { day: '2026-11-28', ...nothing, views: 50, likes: 3, clicks: 0, visitors: 0, followers: 1100 },
      { day: '2026-11-29', ...nothing, views: 60, likes: null, clicks: 2, visitors: 1, followers: 1190 },
      { day: '2026-11-30', ...nothing, views: 50, likes: -1, clicks: 0, visitors: 0, followers: 1190 },
    ]);
  });

  it('goes on to a click after the last reading, with nothing heard on the days between', async () => {
    const link = trackedLink();
    const { doc } = await campaignOut({ links: [link] }, [published({ published_at: hoursAgo(48) })]);
    await click(link.short_link_id, { clicked_at: hoursAgo(2) });
    expect((await read(doc)).trend.map(({ day, views, clicks, followers }) => [day, views, clicks, followers])).toEqual([
      ['2026-11-28', null, 0, null],
      ['2026-11-29', null, 0, null],
      ['2026-11-30', null, 1, null],
    ]);
  });

  it('is the first day alone when nothing was heard since, and no day before anything is out', async () => {
    expect((await read((await campaignOut()).doc)).trend.map((point) => point.day)).toEqual(['2026-11-28']);
    expect((await read(await campaignOf())).trend).toEqual([]);
  });

  it('ends somewhere, however long the campaign', async () => {
    const { doc, kept } = await campaignOut({}, [published({ published_at: new Date('2025-01-01T12:00:00Z') })]);
    await said(kept, '2026-11-30', { views: 1 }, { campaign_id: doc.campaign_id, external_id: '111' });
    const { trend } = await read(doc);
    expect([trend.length, trend[0].day, trend[399].day]).toEqual([400, '2025-01-01', '2026-02-04']);
  });
});

describe('its links', () => {
  it('are listed with what each brought, and together', async () => {
    const [followed, fresh] = [trackedLink({ clicks: 9, people: 7, signups: 1, revenue: 499.5, last_at: hoursAgo(3) }), trackedLink({ url: 'https://duncit.com/clubs' })];
    const { doc } = await campaignOut({ links: [followed, fresh], click_count: 9, unique_click_count: 7, conversions: 2, revenue: 499.5, conversions_at: hoursAgo(1) });
    const { links, link_totals } = await read(doc);
    expect(links).toEqual([{ ...followed, last_at: hoursAgo(3).toISOString() }, fresh]);
    expect(link_totals).toEqual({ clicks: 9, people: 7, conversions: 2, revenue: 499.5, read_at: hoursAgo(1).toISOString() });
    expect((await read(await campaignOf())).link_totals).toEqual({ clicks: 0, people: 0, conversions: 0, revenue: 0, read_at: null });
  });
});

describe('its accounts', () => {
  it('are told as they are now and as they were at launch, with what they did since', async () => {
    const { doc, kept, gone } = await campaignOut();
    await said(kept, '2026-11-27', { views: 7000 });
    await said(kept, '2026-11-28', { views: 500, reach: 200, follows: 3 });
    await said(kept, '2026-11-29', { views: 100, profile_visits: 4 });
    const [one, two] = (await read(doc)).accounts;
    expect(one).toEqual({
      account_id: kept,
      name: 'Duncit',
      handle: 'duncit.in',
      avatar_url: 'https://cdn.duncit.test/a.png',
      status: 'CONNECTED',
      followers: 1200,
      followers_at_launch: 1100,
      followers_gained: 100,
      figures: figuresView('INSTAGRAM', 'account', { figures: { views: 600, reach: 200, follows: 3, profile_visits: 4 }, gaps: {} }, [
        { figures: { views: 500, reach: 200, follows: 3 }, gaps: {} },
        { figures: { views: 100, profile_visits: 4 }, gaps: {} },
      ]).map((figure) => (figure.value === null ? expect.objectContaining({ metric: figure.metric, value: null }) : figure)),
      days: [
        { day: '2026-11-28', views: 500, reach: 200, engagement: null, profile_visits: null, link_clicks: null, follows: 3 },
        { day: '2026-11-29', views: 100, reach: null, engagement: null, profile_visits: 4, link_clicks: null, follows: null },
      ],
    });
    // Disconnected since: its name and how many followed it then are all that is left.
    expect(two).toMatchObject({ account_id: gone, name: 'Duncit Pune', handle: '', avatar_url: '', status: null, followers: null, followers_at_launch: 300, followers_gained: null, days: [] });
    expect(two.figures.map((figure) => figure.gap)).toEqual(['NOT_YET', 'NOT_YET', 'NOT_YET', 'NOT_SUPPORTED', 'NOT_YET', 'NOT_SUPPORTED']);
  });

  it('are told of a campaign that was never launched too', async () => {
    const account = await connected('INSTAGRAM');
    const accounts = (await read(await campaignOf({ account_ids: [account, id()] }))).accounts;
    expect(accounts).toMatchObject([{ name: 'Duncit INSTAGRAM', followers: 1200, followers_at_launch: null, followers_gained: null }, { name: '', status: null, followers: null }]);
  });
});

describe('the comments on its posts', () => {
  it('are counted by how they read, once a sync has brought them in', async () => {
    const { doc, kept } = await campaignOut();
    const post = (external_id: string) => SocialPostModel.create({ account_id: kept, platform: 'INSTAGRAM', external_id, published_at: hoursAgo(48) });
    const [own, other] = [await post('11'), await post('99')];
    const comment = (post_id: unknown, over: Record<string, unknown>) =>
      SocialCommentModel.create({ account_id: kept, platform: 'INSTAGRAM', post_id: String(post_id), external_id: id(), text: 'Nice', published_at: hoursAgo(3), ...over });
    await comment(own._id, { ai_sentiment: 'POSITIVE', ai_status: 'CLEAN' });
    await comment(own._id, { ai_sentiment: 'NEGATIVE', ai_status: 'FLAGGED' });
    await comment(own._id, {});
    await comment(other._id, { ai_sentiment: 'POSITIVE', ai_status: 'CLEAN' });
    expect((await read(doc)).sentiment).toEqual({ positive: 1, neutral: 0, negative: 1, flagged: 1, pending: 1 });
  });

  it('are none before the network has named a post', async () => {
    const { doc } = await campaignOut({}, [published({ external_id: '' })]);
    expect((await read(doc)).sentiment).toEqual({ positive: 0, neutral: 0, negative: 0, flagged: 0, pending: 0 });
  });
});

describe('a campaign that is not there', () => {
  it('is not found, and neither is one asked for on another network', async () => {
    const { doc } = await campaignOut();
    await expect(socialCampaignInsights('FACEBOOK', doc.campaign_id)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(socialCampaignInsights('INSTAGRAM', 'nobody')).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });
});
