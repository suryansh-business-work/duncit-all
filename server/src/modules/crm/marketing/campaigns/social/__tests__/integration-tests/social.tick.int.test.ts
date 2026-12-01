/** The clock behind campaigns of posts: what each run looks at, how much of it, and one that fails never in another's way. */
const mockStart = jest.fn(() => () => undefined);
jest.mock('@utils/clusterJob', () => ({ startClusterJob: (job: unknown) => (mockStart as jest.Mock)(job) }));
jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));

import { Types } from 'mongoose';
import { logs } from '@observability/log';
import type { ClusterJob } from '@utils/clusterJob';
import { shortLinkPolicyService, __resetShortLinkPolicyCache } from '../../../../shortLinkPolicy.service';
import { SocialScheduledPostModel } from '../../../../social/social.publish.model';
import { forgetCampaignSettings, updateCampaignSettings } from '../../../campaignSettings.service';
import { startCampaignJobs } from '../../../campaignTick';
import * as presence from '../../social.presence';
import * as reader from '../../social.reader';
import * as refresh from '../../social.refresh';
import { SOCIAL_TICK_MS, refreshSocialCampaign, runSocialTick } from '../../social.tick';
import { MarketingSocialCampaignModel } from '../../socialCampaign.model';
import { SocialPostInsightModel } from '../../socialPostInsight.model';
import { NOW, hoursAgo, network } from '../fakeNetwork';
import { campaignOf, click, connected, indexesBuilt, inHours, publish, published, queued, stored, trackedLink } from '../fixtures';

beforeAll(indexesBuilt, 60_000);

const DAYS = 24;

/** A campaign whose only post is out everywhere, though it has not been looked at since. */
async function justOut(status: 'DRAFT' | 'SCHEDULED' | 'SENDING') {
  const account_id = await connected('INSTAGRAM');
  const doc = await campaignOf({ status });
  const post = await queued(doc.campaign_id, { status: 'SCHEDULED', scheduled_at: inHours(1), targets: [{ account_id, platform: 'INSTAGRAM' }] });
  await publish(post._id);
  return doc;
}

const statusOf = async (campaignId: string) => (await stored(campaignId)).status;

/** Whatever went wrong in one part of a run. */
const failures = (spy: jest.SpyInstance) => spy.mock.calls.filter(([area]) => area === 'campaigns').map(([, what, detail]) => [what, (detail as { id: string }).id]);

beforeEach(() => {
  network.mockReset();
  forgetCampaignSettings();
  __resetShortLinkPolicyCache();
});
afterEach(() => jest.restoreAllMocks());

describe('the clock', () => {
  it('is one of the cluster’s jobs, and brings campaigns up to date', async () => {
    mockStart.mockReturnValue(() => undefined);
    startCampaignJobs();
    const jobs = (mockStart as jest.Mock).mock.calls.map(([job]) => job as ClusterJob).filter((job) => job.operation === 'social');
    expect(jobs).toEqual([expect.objectContaining({ component: 'campaigns', intervalMs: SOCIAL_TICK_MS })]);
    const doc = await justOut('SENDING');
    await jobs[0].run();
    expect(await statusOf(doc.campaign_id)).toBe('SENT');
  });
});

describe('where campaigns are', () => {
  it('is followed while they are on their way, and when somebody has just changed a post of one', async () => {
    const [waiting, sending, fromCalendar, untouched] = [await justOut('SCHEDULED'), await justOut('SENDING'), await justOut('DRAFT'), await justOut('DRAFT')];
    await SocialScheduledPostModel.collection.updateMany({ campaign_id: untouched.campaign_id }, { $set: { updated_at: hoursAgo(1) } });
    await SocialScheduledPostModel.create({ text: 'Of no campaign' });
    await runSocialTick(NOW);
    for (const doc of [waiting, sending, fromCalendar]) expect(await statusOf(doc.campaign_id)).toBe('SENT');
    expect(await statusOf(untouched.campaign_id)).toBe('DRAFT');
  });

  it('of one that fails does not stop the next', async () => {
    const [one, two] = [await justOut('SENDING'), await justOut('SENDING')];
    const error = jest.spyOn(logs.server, 'error').mockReturnValue(undefined as never);
    jest.spyOn(MarketingSocialCampaignModel, 'bulkWrite').mockRejectedValueOnce(new Error('the database went away'));
    await runSocialTick(NOW);
    expect(await statusOf(one.campaign_id)).toBe('SENDING');
    expect(await statusOf(two.campaign_id)).toBe('SENT');
    expect(failures(error)).toEqual([['social-follow', one.campaign_id]]);
  });
});

describe('what their links brought', () => {
  it('is read a quarter of an hour after the last time, of campaigns that went out lately', async () => {
    const link = trackedLink();
    await click(link.short_link_id);
    const out = { status: 'SENT' as const, links: [link], started_at: hoursAgo(5) };
    const [never, stale] = [await campaignOf(out), await campaignOf({ ...out, conversions_at: hoursAgo(0.3) })];
    const left = [
      await campaignOf({ ...out, conversions_at: hoursAgo(0.2) }),
      await campaignOf({ ...out, started_at: hoursAgo(61 * DAYS) }),
      await campaignOf({ ...out, started_at: null, status: 'SCHEDULED' }),
      await campaignOf({ ...out, links: [] }),
    ];
    await runSocialTick(NOW);
    for (const doc of [never, stale]) expect(await stored(doc.campaign_id)).toMatchObject({ click_count: 1, conversions_at: NOW });
    for (const doc of left) expect((await stored(doc.campaign_id)).conversions_at).toEqual(doc.conversions_at);
  });

  it('is not counted again once its first clicks may have been deleted', async () => {
    await shortLinkPolicyService.update({ retention_days: 30 });
    const out = { status: 'SENT' as const, links: [trackedLink()], click_count: 40 };
    const [kept, deleted] = [await campaignOf({ ...out, started_at: hoursAgo(29 * DAYS) }), await campaignOf({ ...out, started_at: hoursAgo(31 * DAYS) })];
    await runSocialTick(NOW);
    expect(await stored(kept.campaign_id)).toMatchObject({ click_count: 0, conversions_at: NOW });
    expect(await stored(deleted.campaign_id)).toMatchObject({ click_count: 40, conversions_at: null });
  });

  it('of one that fails does not stop the next', async () => {
    const out = { status: 'SENT' as const, links: [trackedLink()], started_at: hoursAgo(5) };
    const [one, two] = [await campaignOf({ ...out, conversions_at: hoursAgo(9) }), await campaignOf({ ...out, conversions_at: hoursAgo(8) })];
    const error = jest.spyOn(logs.server, 'error').mockReturnValue(undefined as never);
    jest.spyOn(refresh, 'readLinks').mockRejectedValueOnce(new Error('the database went away'));
    await runSocialTick(NOW);
    expect(failures(error)).toEqual([['social-links', one.campaign_id]]);
    expect((await stored(two.campaign_id)).conversions_at).toEqual(NOW);
  });
});

describe('what the networks say', () => {
  /** The account is gone, so nothing is asked of a network: that it was looked at shows all the same. */
  const out = (over: Record<string, unknown> = {}) => campaignOf({ status: 'SENT', published: [published()], started_at: hoursAgo(5), ...over });

  it('is read every few hours, as long as a post is young enough', async () => {
    await updateCampaignSettings({ social_sync_hours: 6, social_insight_days: 10 });
    const due = [await out(), await out({ figures_at: hoursAgo(7) }), await out({ published: [published({ published_at: hoursAgo(11 * DAYS) }), published({ published_at: hoursAgo(9 * DAYS) })] })];
    const left = [await out({ figures_at: hoursAgo(5) }), await out({ published: [published({ published_at: hoursAgo(11 * DAYS) })] }), await campaignOf({ status: 'SENDING', started_at: hoursAgo(5) })];
    await runSocialTick(NOW);
    for (const doc of due) expect(await stored(doc.campaign_id)).toMatchObject({ figures_at: NOW, gaps: { views: 'DISCONNECTED' } });
    for (const doc of left) expect((await stored(doc.campaign_id)).figures_at).toEqual(doc.figures_at);
  });

  it('is read of a few at a time, the longest unread first', async () => {
    const docs = [];
    for (let hours = 10; hours < 17; hours += 1) docs.push(await out({ figures_at: hoursAgo(hours) }));
    await runSocialTick(NOW);
    const read = await Promise.all(docs.map(async (doc) => (await stored(doc.campaign_id)).figures_at?.getTime() === NOW.getTime()));
    expect(read).toEqual([false, false, true, true, true, true, true]);
    await runSocialTick(NOW);
    expect((await stored(docs[0].campaign_id)).figures_at).toEqual(NOW);
  });

  it('of one that fails does not stop the next', async () => {
    const [one, two] = [await out({ figures_at: hoursAgo(9) }), await out({ figures_at: hoursAgo(8) })];
    const error = jest.spyOn(logs.server, 'error').mockReturnValue(undefined as never);
    jest.spyOn(reader, 'readFigures').mockRejectedValueOnce(new Error('the database went away'));
    await runSocialTick(NOW);
    expect(failures(error)).toEqual([['social-figures', one.campaign_id]]);
    expect((await stored(two.campaign_id)).figures_at).toEqual(NOW);
  });
});

describe('whether the networks still have the posts', () => {
  const out = (over: Record<string, unknown> = {}) => campaignOf({ status: 'SENT', published: [published({ published_at: hoursAgo(30) })], figures_at: NOW, ...over });
  const fresh = { published: [published({ published_at: hoursAgo(2) })] };
  const minutes = (count: number) => hoursAgo(count / 60);

  it('is asked every five minutes on a post’s first day, by the hour after it, and not once it is old', async () => {
    const due = [await out(), await out({ checked_at: minutes(61) }), await out({ ...fresh, checked_at: minutes(6) })];
    const left = [await out({ checked_at: minutes(59) }), await out({ ...fresh, checked_at: minutes(4) }), await out({ published: [published({ published_at: hoursAgo(61 * DAYS) })] }), await campaignOf({ status: 'SENDING' })];
    await runSocialTick(NOW);
    const checked = (docs: typeof due) => Promise.all(docs.map(async (doc) => (await stored(doc.campaign_id)).checked_at));
    expect(await checked(due)).toEqual([NOW, NOW, NOW]);
    expect(await checked(left)).toEqual(left.map((doc) => doc.checked_at));
  });

  it.each(['X', 'LINKEDIN'] as const)('is asked of %s only as often as its figures are', async (channel) => {
    await updateCampaignSettings({ social_sync_hours: 6 });
    const [due, left] = [await out({ ...fresh, channel, checked_at: hoursAgo(7) }), await out({ ...fresh, channel, checked_at: hoursAgo(5) })];
    await runSocialTick(NOW);
    expect((await stored(due.campaign_id)).checked_at).toEqual(NOW);
    expect((await stored(left.campaign_id)).checked_at).toEqual(hoursAgo(5));
  });

  it('is asked of a few campaigns at a time, the longest unasked first', async () => {
    const docs = await Promise.all(Array.from({ length: 12 }, (_one, index) => out({ checked_at: hoursAgo(index + 2) })));
    await runSocialTick(NOW);
    const asked = await Promise.all(docs.map(async (doc) => (await stored(doc.campaign_id)).checked_at?.getTime() === NOW.getTime()));
    expect(asked).toEqual([false, false, ...Array.from({ length: 10 }, () => true)]);
  });

  it('of one that fails does not stop the next', async () => {
    const [one, two] = [await out({ checked_at: hoursAgo(9) }), await out({ checked_at: hoursAgo(8) })];
    const error = jest.spyOn(logs.server, 'error').mockReturnValue(undefined as never);
    jest.spyOn(presence, 'checkPosts').mockRejectedValueOnce(new Error('the database went away'));
    await runSocialTick(NOW);
    expect(failures(error)).toEqual([['social-presence', one.campaign_id]]);
    expect((await stored(two.campaign_id)).checked_at).toEqual(NOW);
  });
});

describe('what the accounts did', () => {
  const ofAccounts = (account_ids: string[], over: Record<string, unknown> = {}) =>
    campaignOf({ status: 'SENT', channel: 'X', account_ids, published: [published()], figures_at: NOW, ...over });
  const id = () => new Types.ObjectId().toHexString();
  const daysOf = (account_id: string) => SocialPostInsightModel.countDocuments({ account_id, external_id: '' });

  it('is read once a day, of every account behind a young post', async () => {
    const [both, one, old] = [id(), id(), id()];
    await ofAccounts([both, one]);
    await ofAccounts([both], { channel: 'X' });
    await ofAccounts([old], { published: [published({ published_at: hoursAgo(61 * DAYS) })] });
    const read = jest.spyOn(reader, 'readAccount');
    await runSocialTick(NOW);
    expect(read.mock.calls).toEqual([both, one].sort().map((account) => ['X', account, NOW]));
    expect([await daysOf(both), await daysOf(one), await daysOf(old)]).toEqual([3, 3, 0]);
    await runSocialTick(new Date(NOW.getTime() + 3_600_000));
    expect(read).toHaveBeenCalledTimes(2);
    await runSocialTick(new Date(NOW.getTime() + 24 * 3_600_000));
    expect(read).toHaveBeenCalledTimes(4);
  });

  it('is read of a few accounts at a time', async () => {
    const accounts = Array.from({ length: 12 }, id);
    await ofAccounts(accounts);
    const read = jest.spyOn(reader, 'readAccount');
    await runSocialTick(NOW);
    expect(read).toHaveBeenCalledTimes(10);
    await runSocialTick(NOW);
    expect(read.mock.calls.map(([, account]) => account).sort()).toEqual([...accounts].sort());
  });

  it('of one that fails does not stop the next', async () => {
    const accounts = [id(), id()].sort();
    await ofAccounts(accounts);
    const error = jest.spyOn(logs.server, 'error').mockReturnValue(undefined as never);
    jest.spyOn(SocialPostInsightModel, 'bulkWrite').mockRejectedValueOnce(new Error('the database went away'));
    await runSocialTick(NOW);
    expect(failures(error)).toEqual([['social-accounts', accounts[0]]]);
    expect(await daysOf(accounts[1])).toBe(3);
  });
});

describe('somebody looking at a campaign now', () => {
  it('has its posts, its links and its figures brought up to date', async () => {
    const doc = await justOut('SENDING');
    const link = trackedLink();
    await MarketingSocialCampaignModel.updateOne({ _id: doc._id }, { $set: { links: [link] } });
    await click(link.short_link_id);
    expect(await refreshSocialCampaign(doc.campaign_id)).toMatchObject({ campaign_id: doc.campaign_id, channel: 'INSTAGRAM', status: 'SENT' });
    const after = await stored(doc.campaign_id);
    // Its network's app is not set up here, and that is what it says.
    expect(after).toMatchObject({ status: 'SENT', click_count: 1, gaps: { views: 'NOT_CONFIGURED' } });
    expect(after.figures_at).not.toBeNull();
  });

  it('asks the network once a minute at most', async () => {
    const asked = jest.spyOn(reader, 'readFigures');
    const fresh = await campaignOf({ status: 'SENT', published: [published()], figures_at: hoursAgo(59 / 3_600) });
    await refreshSocialCampaign(fresh.campaign_id, NOW);
    expect(asked).not.toHaveBeenCalled();
    const stale = await campaignOf({ status: 'SENT', published: [published()], figures_at: hoursAgo(61 / 3_600) });
    await refreshSocialCampaign(stale.campaign_id, NOW);
    expect(asked).toHaveBeenCalledWith(stale.campaign_id, NOW);
  });

  it('is told first whether the posts are still there, once a minute at most', async () => {
    const order: string[] = [];
    jest.spyOn(presence, 'checkPosts').mockImplementation(() => {
      order.push('there?');
      return Promise.resolve();
    });
    jest.spyOn(reader, 'readFigures').mockImplementation(() => Promise.resolve(order.push('figures') > 0));
    const out = { status: 'SENT' as const, published: [published()] };
    await refreshSocialCampaign((await campaignOf({ ...out, checked_at: hoursAgo(61 / 3_600) })).campaign_id, NOW);
    expect(order).toEqual(['there?', 'figures']);
    await refreshSocialCampaign((await campaignOf({ ...out, checked_at: hoursAgo(59 / 3_600) })).campaign_id, NOW);
    expect(order).toEqual(['there?', 'figures', 'figures']);
    await refreshSocialCampaign((await campaignOf()).campaign_id, NOW);
    expect(order).toHaveLength(3);
  });

  it('does not count the links of an old one again, whose first clicks may have been deleted', async () => {
    const old = await campaignOf({ status: 'SENT', links: [trackedLink({ clicks: 40 })], click_count: 40, started_at: hoursAgo(396 * DAYS) });
    await refreshSocialCampaign(old.campaign_id, NOW);
    expect(await stored(old.campaign_id)).toMatchObject({ click_count: 40, links: [{ clicks: 40 }] });
    const younger = await campaignOf({ status: 'SENT', links: [trackedLink()], click_count: 40, started_at: hoursAgo(394 * DAYS) });
    await refreshSocialCampaign(younger.campaign_id, NOW);
    expect((await stored(younger.campaign_id)).click_count).toBe(0);
  });

  it('counts the links of one that is not out yet', async () => {
    const link = trackedLink();
    await click(link.short_link_id);
    const doc = await campaignOf({ links: [link] });
    await refreshSocialCampaign(doc.campaign_id, NOW);
    expect((await stored(doc.campaign_id)).click_count).toBe(1);
  });

  it('reads nothing of one that has no links and is not out', async () => {
    const [figures, links] = [jest.spyOn(reader, 'readFigures'), jest.spyOn(refresh, 'readLinks')];
    const doc = await campaignOf();
    await refreshSocialCampaign(doc.campaign_id, NOW);
    expect(figures).not.toHaveBeenCalled();
    expect(links).not.toHaveBeenCalled();
  });

  it('is told when there is no such campaign', async () => {
    await expect(refreshSocialCampaign('nobody', NOW)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });
});
