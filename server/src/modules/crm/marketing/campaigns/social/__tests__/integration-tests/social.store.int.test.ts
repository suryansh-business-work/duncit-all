/** Campaigns of posts as campaigns: the row every table lists, and a campaign's own page. */
import { formatInTimeZone } from 'date-fns-tz';
import { getAppTimeZone } from '@utils/app-time';
import { MarketingCampaignModel } from '../../../../marketing.model';
import { member } from '../../../__tests__/helpers';
import { CAMPAIGN_CHANNELS } from '../../../campaign.types';
import { campaign, campaignDetail, campaignsTable, recipientsTable } from '../../../campaignService';
import { storeOf } from '../../../campaignStores';
import { socialStore } from '../../social.store';
import { MarketingSocialCampaignModel } from '../../socialCampaign.model';
import { SocialPostInsightModel } from '../../socialPostInsight.model';
import { NOW } from '../fakeNetwork';
import { campaignOf, click, connected, indexesBuilt, inHours, published, queued, trackedLink } from '../fixtures';

beforeAll(indexesBuilt, 60_000);

const DAYS = 24;
const inZone = (at: Date, format: string) => formatInTimeZone(at, getAppTimeZone(), format);

describe('a campaign of posts as a row', () => {
  it('counts the posts that were taken down on the network, whoever has seen it', async () => {
    const none = await campaignOf({ published: [published()] });
    const two = await campaignOf({ published: [published({ gone_at: NOW }), published(), published({ gone_at: NOW, acknowledged_at: NOW })] });
    // Kept before posts were looked for.
    const older = await campaignOf({ published: [published()] });
    await MarketingSocialCampaignModel.collection.updateOne({ _id: older._id }, { $unset: { 'published.0.gone_at': '' } });
    expect((await campaign('INSTAGRAM', none.campaign_id)).deleted_posts).toBe(0);
    expect((await campaign('INSTAGRAM', two.campaign_id)).deleted_posts).toBe(2);
    expect((await campaign('INSTAGRAM', older.campaign_id)).deleted_posts).toBe(0);
  });

  it('says who it was for, what went out, and what came of it', async () => {
    const asha = await member({ first_name: 'Asha', last_name: 'Rao' });
    const doc = await campaignOf({
      channel: 'FACEBOOK',
      description: 'Two posts',
      status: 'PARTIAL',
      audience_name: 'Duncit, Duncit Pune',
      accounts: [{ account_id: 'a', name: 'Duncit', followers: 1100 }, { account_id: 'b', name: 'Duncit Pune', followers: 300 }],
      scheduled_at: inHours(-6),
      started_at: inHours(-5),
      sent_at: inHours(-4),
      sent_count: 3,
      failed_count: 1,
      figures: { views: 900, reach: 600, comments: 12 },
      click_count: 40,
      unique_click_count: 30,
      conversions: 3,
      revenue: 999.5,
      error: 'The network refused it',
      created_by: String(asha._id),
    });
    expect(await campaign('FACEBOOK', doc.campaign_id)).toMatchObject({
      id: doc.campaign_id,
      channel: 'FACEBOOK',
      name: 'Diwali dogs',
      description: 'Two posts',
      state: 'PARTIAL',
      audience: { kind: 'FOLLOWERS', list_id: null, name: 'Duncit, Duncit Pune', list_kind: null, list_mode: null },
      scheduled_at: doc.scheduled_at?.toISOString(),
      started_at: doc.started_at?.toISOString(),
      sent_at: doc.sent_at?.toISOString(),
      ends_at: null,
      created_by: 'Asha Rao',
      error: 'The network refused it',
      hold_until: null,
      hold_reason: '',
      stats: {
        total: 1400,
        reachable: 1400,
        sent: 3,
        delivered: 3,
        opened: 600,
        clicked: 30,
        replied: 12,
        dismissed: 0,
        unsubscribed: 0,
        skipped: 0,
        failed: 1,
        opens: 900,
        clicks: 40,
        machine_opens: 0,
        conversions: 3,
        revenue: 999.5,
        cost: 0,
      },
      actions: ['RETRY', 'DUPLICATE'],
    });
  });

  it('was seen as often as it was viewed where the network gives no reach, and by nobody before any figure', async () => {
    const onX = await campaignOf({ channel: 'X', status: 'SENT', figures: { views: 900 } });
    expect((await campaign('X', onX.campaign_id)).stats).toMatchObject({ opened: 900, opens: 900, replied: 0 });
    const fresh = await campaignOf({ channel: 'X' });
    expect((await campaign('X', fresh.campaign_id)).stats).toMatchObject({ total: 0, opened: 0, opens: 0, sent: 0 });
  });

  it('is listed with its own network alone, and beside every other campaign', async () => {
    const instagram = await campaignOf({ figures: { reach: 10 } });
    const second = await campaignOf({ name: 'Holi dogs', figures: { reach: 90 }, status: 'SENT' });
    const facebook = await campaignOf({ channel: 'FACEBOOK', name: 'On Facebook' });
    await MarketingCampaignModel.create({ campaign_id: 'mail', name: 'By email', audience: 'ALL_USERS', subject: 'Hi', mjml: 'x' });
    const ids = async (...args: Parameters<typeof campaignsTable>) => (await campaignsTable(...args)).rows.map((row) => row.id);
    expect((await ids(['INSTAGRAM'])).sort()).toEqual([instagram.campaign_id, second.campaign_id].sort());
    expect(await ids(['INSTAGRAM'], { sort_by: 'opened', sort_dir: 'desc' })).toEqual([second.campaign_id, instagram.campaign_id]);
    expect(await ids(['INSTAGRAM'], { search: 'holi' })).toEqual([second.campaign_id]);
    expect((await ids(CAMPAIGN_CHANNELS)).sort()).toEqual([instagram.campaign_id, second.campaign_id, facebook.campaign_id, 'mail'].sort());
  });

  it('is not found on another network', async () => {
    const doc = await campaignOf();
    await expect(campaign('FACEBOOK', doc.campaign_id)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });
});

describe('a campaign of posts on its own page', () => {
  it('has its posts in order with their times, and tells a young one by the hour its links were followed', async () => {
    const account = await connected('INSTAGRAM');
    const [at, readAt, clickedAt] = [inHours(8), inHours(-1), inHours(-2)];
    const followed = trackedLink({ clicks: 2, people: 1, last_at: clickedAt });
    const doc = await campaignOf({ status: 'SENDING', goal: '50 bookings', account_ids: [account], needs_approval: true, started_at: inHours(-5), links: [followed], figures_at: readAt });
    const [one, two] = [await queued(doc.campaign_id, { text: 'One' }), await queued(doc.campaign_id, { text: 'Two' })];
    await MarketingSocialCampaignModel.updateOne({ _id: doc._id }, { $set: { plan: [{ post_id: String(two._id), at }, { post_id: String(one._id), at: null }] } });
    await click(followed.short_link_id, { clicked_at: clickedAt });
    const detail = await campaignDetail('INSTAGRAM', doc.campaign_id);
    expect(detail).toMatchObject({
      campaign: { id: doc.campaign_id, state: 'SENDING', actions: ['CANCEL', 'DUPLICATE'] },
      audience: null,
      skips: [],
      links: [{ index: 0, url: followed.url, kind: 'TEXT', clicks: 2, people: 1, last_at: clickedAt.toISOString() }],
      timeline_unit: 'HOUR',
      timeline: [{ at: inZone(clickedAt, "yyyy-MM-dd'T'HH:00"), clicked: 1, opened: 0, delivered: 0 }],
      where: { devices: [{ label: 'MOBILE', count: 1 }], cities: [{ label: 'Pune', count: 1 }] },
      heatmap: [{ hour: Number(inZone(clickedAt, 'H')), count: 1 }],
      social: {
        goal: '50 bookings',
        account_ids: [account],
        needs_approval: true,
        plan: [{ post_id: String(two._id), scheduled_at: at.toISOString() }, { post_id: String(one._id), scheduled_at: null }],
        posts: [{ id: String(one._id), text: 'One', status: 'DRAFT', campaign_id: doc.campaign_id }, { id: String(two._id), text: 'Two' }],
        insights_at: readAt.toISOString(),
      },
    });
  });

  it('tells an older one by the day: the views each brought, and never fewer than none', async () => {
    const link = trackedLink();
    const posted = inHours(-6 * DAYS);
    const doc = await campaignOf({ status: 'SENT', account_ids: [await connected('INSTAGRAM')], started_at: posted, published: [published({ published_at: posted })], links: [link] });
    const clickedAt = new Date(posted.getTime() + DAYS * 3_600_000);
    const [first, second] = [inZone(posted, 'yyyy-MM-dd'), inZone(clickedAt, 'yyyy-MM-dd')];
    const said = (day: string, views: number) => SocialPostInsightModel.create({ account_id: 'a', platform: 'INSTAGRAM', external_id: '111', campaign_id: doc.campaign_id, day, figures: { views }, gaps: {}, read_at: NOW });
    await said(first, 40);
    await said(second, 30);
    await click(link.short_link_id, { clicked_at: clickedAt });
    expect(await campaignDetail('INSTAGRAM', doc.campaign_id)).toMatchObject({
      timeline_unit: 'DAY',
      timeline: [{ at: first, opened: 40, clicked: 0, delivered: 0 }, { at: second, opened: 0, clicked: 1, delivered: 0 }],
      social: { insights_at: null },
    });
  });

  it('has nothing to tell of one that has not started', async () => {
    const doc = await campaignOf();
    expect(await campaignDetail('INSTAGRAM', doc.campaign_id)).toMatchObject({
      timeline_unit: 'HOUR',
      timeline: [],
      heatmap: [],
      links: [],
      where: { devices: [], platforms: [] },
      social: { goal: '', account_ids: [], needs_approval: false, plan: [], posts: [], insights_at: null },
    });
  });

  it('has a day with no views heard as none', async () => {
    const link = trackedLink();
    const posted = inHours(-6 * DAYS);
    const doc = await campaignOf({ status: 'SENT', started_at: posted, published: [published({ published_at: posted })], links: [link] });
    await click(link.short_link_id, { clicked_at: posted });
    expect((await campaignDetail('INSTAGRAM', doc.campaign_id)).timeline).toEqual([{ at: inZone(posted, 'yyyy-MM-dd'), opened: 0, clicked: 1, delivered: 0 }]);
  });
});

describe('who it was for', () => {
  it('is nobody by name, and no list is behind it', async () => {
    const doc = await campaignOf();
    await expect(recipientsTable('INSTAGRAM', doc.campaign_id, 'ALL', null, false)).rejects.toThrow('A social post has no list of recipients');
    expect(await socialStore.listIds(doc.campaign_id)).toEqual([]);
  });

  it('is one store for the six networks', () => {
    for (const channel of socialStore.channels) expect(storeOf(channel)).toBe(socialStore);
    expect(socialStore.channels).toHaveLength(6);
  });
});
