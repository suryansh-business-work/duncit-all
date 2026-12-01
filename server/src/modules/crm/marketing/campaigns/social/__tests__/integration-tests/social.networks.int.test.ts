/** Each network as the campaign pages know it: what can go out, what can be read, and what to put right. */
import { Types } from 'mongoose';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { YOUTUBE_ANALYTICS_SCOPE, YOUTUBE_SCOPES } from '../../../../social/providers/youtube';
import { SocialAccountModel } from '../../../../social/social.model';
import { SOCIAL_CHANNELS, type SocialChannel } from '../../../campaign.types';
import { INSIGHTS } from '../../insights';
import { ACCOUNT_METRICS, SOCIAL_METRICS, type Gaps } from '../../insights/insight.types';
import { NETWORK, whyMissing } from '../../social.figures';
import { socialCampaignNetworks } from '../../social.networks';
import { SocialPostInsightModel } from '../../socialPostInsight.model';
import { NOW } from '../fakeNetwork';
import { connected, indexesBuilt } from '../fixtures';

beforeAll(indexesBuilt, 60_000);

const CONFIGURED: Record<string, string> = { app_id: 'id', app_secret: 'shh', client_id: 'id', client_secret: 'shh' };
const app = (category: string, config = CONFIGURED) => EnvEntryModel.create({ name: category, category, is_default: true, config });

const network = async (channel: SocialChannel) => {
  const found = (await socialCampaignNetworks()).find((one) => one.channel === channel);
  if (!found) throw new Error(`${channel} is not listed`);
  return found;
};

type Network = Awaited<ReturnType<typeof network>>;
const gapsOf = (figures: Network['figures']) => Object.fromEntries(figures.map(({ metric, gap }) => [metric, gap]));
const available = (figures: Network['figures']) => figures.filter((one) => one.available).map((one) => one.metric);

/** What an account's network last said of it. */
const day = (account_id: string, key: string, gaps: Gaps) => SocialPostInsightModel.create({ account_id, platform: 'YOUTUBE', external_id: '', campaign_id: '', day: key, figures: {}, gaps, read_at: NOW });

const channelOnYouTube = (over: Record<string, unknown> = {}) => connected('YOUTUBE', { scopes: [...YOUTUBE_SCOPES], ...over });

describe('a network', () => {
  it('is one of six, each of which posts can go out on', async () => {
    const networks = await socialCampaignNetworks();
    expect(networks.map(({ channel, can_publish, category }) => [channel, can_publish, category]).sort()).toEqual(SOCIAL_CHANNELS.map((channel) => [channel, true, `SOCIAL_${channel}`]).sort());
    for (const { figures, account_figures } of networks) {
      expect(figures.map((one) => one.metric)).toEqual(SOCIAL_METRICS.map((metric) => metric.toUpperCase()));
      expect(account_figures.map((one) => one.metric)).toEqual(ACCOUNT_METRICS.map((metric) => metric.toUpperCase()));
    }
  });

  it.each(SOCIAL_CHANNELS)('%s is to be set up first, then connected', async (channel) => {
    const bare = await network(channel);
    expect(bare).toMatchObject({ configured: false, accounts: 0, expired: 0, missing: [{ gap: 'NOT_CONFIGURED', why: whyMissing(channel, 'NOT_CONFIGURED'), accounts: [] }] });
    await app(`SOCIAL_${channel}`);
    const ready = await network(channel);
    expect(ready).toMatchObject({ configured: true, accounts: 0, missing: [{ gap: 'NO_ACCOUNT', why: whyMissing(channel, 'NO_ACCOUNT'), accounts: [] }] });
    expect(ready.missing[0].why).toContain(NETWORK[channel]);
    // What it never counts is no more there for connecting it.
    for (const metric of SOCIAL_METRICS) expect(gapsOf(ready.figures)[metric.toUpperCase()]).toBe(INSIGHTS[channel].post[metric] ? 'NO_ACCOUNT' : 'NOT_SUPPORTED');
  });

  it.each(SOCIAL_CHANNELS)('%s gives all it has to an account that granted everything', async (channel) => {
    await app(`SOCIAL_${channel}`);
    const { post, account } = INSIGHTS[channel];
    const scopes = [...Object.values(post), ...Object.values(account)].flat();
    await connected(channel, { scopes: [...new Set(scopes)] });
    const found = await network(channel);
    expect(found).toMatchObject({ accounts: 1, expired: 0, missing: [] });
    expect(available(found.figures)).toEqual(SOCIAL_METRICS.filter((metric) => post[metric]).map((metric) => metric.toUpperCase()));
    expect(available(found.account_figures)).toEqual(ACCOUNT_METRICS.filter((metric) => account[metric]).map((metric) => metric.toUpperCase()));
    for (const one of found.figures) expect(one.why).toBe(one.available ? '' : whyMissing(channel, 'NOT_SUPPORTED'));
  });
});

describe('a permission', () => {
  beforeEach(() => app('SOCIAL_YOUTUBE'));

  it('that was not given hides what needs it, and nothing else, with how to give it', async () => {
    await channelOnYouTube({ scopes: YOUTUBE_SCOPES.filter((scope) => scope !== YOUTUBE_ANALYTICS_SCOPE) });
    const found = await network('YOUTUBE');
    expect(gapsOf(found.figures)).toMatchObject({ VIEWS: null, LIKES: null, SHARES: 'MISSING_PERMISSION', WATCH_TIME_S: 'MISSING_PERMISSION', REACH: 'NOT_SUPPORTED' });
    expect(found.account_figures.find((one) => one.metric === 'VIEWS')).toMatchObject({ available: false, gap: 'MISSING_PERMISSION' });
    expect(found.missing).toEqual([{ gap: 'MISSING_PERMISSION', why: expect.stringContaining('yt-analytics.readonly'), accounts: [] }]);
  });

  it('one account gave is enough', async () => {
    await channelOnYouTube({ scopes: ['https://www.googleapis.com/auth/youtube.readonly'] });
    await channelOnYouTube();
    expect(await network('YOUTUBE')).toMatchObject({ accounts: 2, missing: [] });
  });

  it('of an account that never wrote down what it was given is tried', async () => {
    const account = await channelOnYouTube();
    await SocialAccountModel.collection.updateOne({ _id: new Types.ObjectId(account) }, { $unset: { scopes: '' } });
    expect((await network('YOUTUBE')).missing).toEqual([]);
  });
});

describe('an account that has to be connected again', () => {
  beforeEach(() => app('SOCIAL_YOUTUBE'));

  it('hides everything when it is the only one', async () => {
    await channelOnYouTube({ status: 'EXPIRED', name: 'Duncit Films' });
    const found = await network('YOUTUBE');
    expect(found).toMatchObject({ accounts: 0, expired: 1, missing: [{ gap: 'RECONNECT', accounts: ['Duncit Films'] }] });
    expect(gapsOf(found.figures)).toMatchObject({ VIEWS: 'RECONNECT', SHARES: 'RECONNECT', REACH: 'NOT_SUPPORTED' });
  });

  it('is named beside the ones that work, which give what they give', async () => {
    await channelOnYouTube({ status: 'EXPIRED', name: 'Duncit Films' });
    await channelOnYouTube({ status: 'ERROR' });
    const found = await network('YOUTUBE');
    expect(found).toMatchObject({ accounts: 1, expired: 1, missing: [{ gap: 'RECONNECT', accounts: ['Duncit Films'] }] });
    expect(gapsOf(found.figures)).toMatchObject({ VIEWS: null, SHARES: null });
  });
});

describe('what only the network knows', () => {
  beforeEach(() => app('SOCIAL_YOUTUBE'));

  it('is told as it was last heard: an API that is switched off hides what comes from it', async () => {
    const account = await channelOnYouTube();
    await day(account, '2026-11-28', {});
    await day(account, '2026-11-29', { views: 'API_NOT_ENABLED', reach: 'NOT_SUPPORTED' });
    const found = await network('YOUTUBE');
    expect(gapsOf(found.figures)).toMatchObject({ VIEWS: null, SHARES: 'API_NOT_ENABLED', FOLLOWS: 'API_NOT_ENABLED' });
    expect(found.missing).toEqual([{ gap: 'API_NOT_ENABLED', why: expect.stringContaining('YouTube Analytics API'), accounts: [] }]);
  });

  it('is forgotten once it is put right, and a day that is only not there yet is nothing to put right', async () => {
    const account = await channelOnYouTube();
    await day(account, '2026-11-28', { views: 'API_NOT_ENABLED' });
    await day(account, '2026-11-29', { views: 'NOT_YET', engagement: 'NOT_YET' });
    expect((await network('YOUTUBE')).missing).toEqual([]);
  });

  it('is told of what can be done first, when accounts are refused for different reasons', async () => {
    await day(await channelOnYouTube(), '2026-11-29', { views: 'API_NOT_ENABLED' });
    await channelOnYouTube({ scopes: ['https://www.googleapis.com/auth/youtube.readonly'] });
    expect((await network('YOUTUBE')).missing.map((one) => one.gap)).toEqual(['MISSING_PERMISSION']);
  });
});
