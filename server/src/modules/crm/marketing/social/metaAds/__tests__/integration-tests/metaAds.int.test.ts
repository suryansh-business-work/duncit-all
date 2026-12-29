import { makeContext } from '@test/harness';
import { outboundFetch } from '@utils/outboundFetch';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { metaAdsResolvers } from '../../metaAds.resolver';
import { MetaAdCampaignModel, MetaAdSyncModel } from '../../metaAds.model';
import { syncMetaAds } from '../../metaAds.sync';
import { adAccount, saveAdsApp } from '../seed';
import { answerAsMeta } from '../fakeMeta';

jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));

const fetch = outboundFetch as jest.MockedFunction<typeof outboundFetch>;
const { Query, Mutation } = metaAdsResolvers;
const marketer = () => makeContext({ roles: ['MARKETING_MANAGER'] });
const NOW = new Date('2026-12-29T06:00:00Z');

beforeEach(() => answerAsMeta(fetch));

it('copies the ad account’s history, and reading it again doubles nothing', async () => {
  await saveAdsApp(adAccount);
  await syncMetaAds(NOW);
  await syncMetaAds(NOW);
  expect(await MetaAdCampaignModel.countDocuments()).toBe(3);
  await expect(MetaAdSyncModel.findOne({ ad_account_id: '42' }).lean()).resolves.toMatchObject({
    name: 'Duncit Ads',
    currency: 'INR',
    running: false,
    campaigns: 3,
    error: '',
    last_synced_at: NOW,
  });
});

it('keeps what was stored about a campaign that has since been deleted on Meta', async () => {
  await saveAdsApp(adAccount);
  await syncMetaAds(NOW);
  // Gone from every list; its figures are all Meta still gives.
  answerAsMeta(fetch, (url) => (/\/(campaigns|adsets|ads)$/.test(url.pathname) ? { body: { data: [] } } : undefined));
  await syncMetaAds(new Date('2026-12-29T12:00:00Z'));
  await expect(MetaAdCampaignModel.findOne({ campaign_id: 'c1' }).lean()).resolves.toMatchObject({
    status: 'DELETED',
    name: 'Box Cricket RNE - WhatsApp group join',
    spend: 120.5,
    daily_budget: 200,
    created_time: new Date('2026-12-26T23:30:00Z'),
    ads: [expect.objectContaining({ ad_id: 'a1', link_urls: ['https://chat.whatsapp.com/RajNagarExtInvite'] })],
  });
});

it('keeps the last copy and records why when Meta refuses', async () => {
  await saveAdsApp(adAccount);
  await syncMetaAds(NOW);
  answerAsMeta(fetch, () => ({ status: 401, body: { error: { message: 'Session has expired', code: 190 } } }));
  await syncMetaAds(new Date('2026-12-29T12:00:00Z'));
  expect(await MetaAdCampaignModel.countDocuments()).toBe(3);
  await expect(MetaAdSyncModel.findOne().lean()).resolves.toMatchObject({
    running: false,
    error: 'Facebook: Session has expired',
    last_synced_at: NOW,
  });
});

it('records a failure that is not an Error, and an account with no campaigns', async () => {
  await saveAdsApp(adAccount);
  fetch.mockRejectedValue('socket closed');
  await syncMetaAds(NOW);
  await expect(MetaAdSyncModel.findOne().lean()).resolves.toMatchObject({ error: 'socket closed' });

  answerAsMeta(fetch, (url) => (/\/(campaigns|insights)$/.test(url.pathname) ? { body: { data: [] } } : undefined));
  await syncMetaAds(NOW);
  await expect(MetaAdSyncModel.findOne().lean()).resolves.toMatchObject({ error: '', campaigns: 0 });
  expect(await MetaAdCampaignModel.countDocuments()).toBe(0);
});

it('does not start a second read while one is running, and takes over one that was cut off', async () => {
  await saveAdsApp(adAccount);
  await MetaAdSyncModel.create({ ad_account_id: '42', running: true, started_at: new Date(NOW.getTime() - 60_000) });
  await syncMetaAds(NOW);
  expect(fetch).not.toHaveBeenCalled();

  await syncMetaAds(new Date(NOW.getTime() + 20 * 60_000));
  expect(await MetaAdCampaignModel.countDocuments()).toBe(3);
});

it('does not swallow a database failure while claiming the read', async () => {
  await saveAdsApp(adAccount);
  const update = jest.spyOn(MetaAdSyncModel, 'updateOne').mockRejectedValueOnce(new Error('mongo is down'));
  await expect(syncMetaAds(NOW)).rejects.toThrow('mongo is down');
  update.mockRestore();
});

it('tells which Facebook app holds the settings, never their values', async () => {
  await saveAdsApp(adAccount);
  await saveAdsApp({ ads_account_id: 'act_77' }, { name: 'Second app', is_default: false });
  const before = await Query.metaAdsStatus(null, null, marketer());
  expect(before).toEqual({
    configured: true,
    accounts: [{ ad_account_id: '42', name: '', currency: '', configured: true, syncing: false, last_synced_at: null, campaigns: 0, error: '' }],
    apps: [
      { name: 'Main app', is_default: true, has_ad_account_id: true, has_ads_token: true },
      { name: 'Second app', is_default: false, has_ad_account_id: true, has_ads_token: false },
    ],
  });
  expect(JSON.stringify(before)).not.toContain('tok-42');

  const after = await Mutation.syncMetaAds(null, null, marketer());
  expect(after.accounts[0]).toMatchObject({ name: 'Duncit Ads', currency: 'INR', campaigns: 3 });
  expect(after.accounts[0].last_synced_at).toEqual(expect.any(String));
});

it('keeps an account’s history listed after its settings are removed', async () => {
  await saveAdsApp(adAccount);
  await syncMetaAds(NOW);
  await EnvEntryModel.deleteMany({});
  await expect(Query.metaAdsStatus(null, null, marketer())).resolves.toMatchObject({
    configured: false,
    accounts: [{ ad_account_id: '42', configured: false, campaigns: 3 }],
    apps: [],
  });
});

it('pages the stored campaigns, newest first, with their own fields', async () => {
  await saveAdsApp(adAccount);
  await syncMetaAds(NOW);
  const page = await Query.metaAdCampaignsTable(null, { query: { page: 1, page_size: 2 } }, marketer());
  expect(page).toMatchObject({ total: 3, page: 1, page_size: 2 });
  expect(page.rows).toHaveLength(2);
  expect(page.rows[0]).toMatchObject({
    campaign_id: 'c1',
    name: 'Box Cricket RNE - WhatsApp group join',
    spend: 120.5,
    daily_budget: 200,
    created_time: '2026-12-26T23:30:00.000Z',
    stop_time: null,
    synced_at: NOW.toISOString(),
  });
  expect(page.rows[0].id).toMatch(/^[a-f\d]{24}$/);
  const searched = await Query.metaAdCampaignsTable(null, { query: { search: 'badminton' } }, marketer());
  expect(searched.rows.map((row) => row.campaign_id)).toEqual(['c3']);
});

it('is closed to anyone who may not spend the ad account’s money', () => {
  const editor = makeContext({ roles: ['CITY_ADMIN'] });
  expect(() => Query.metaAdsStatus(null, null, editor)).toThrow('Access Denied');
  expect(() => Query.metaAdCampaignsTable(null, {}, editor)).toThrow('Access Denied');
  expect(() => Query.adAcquisitionReport(null, { keyword: 'cricket' }, editor)).toThrow('Access Denied');
  expect(() => Query.metaAdsStatus(null, null, makeContext(null))).toThrow();
  return expect(Mutation.syncMetaAds(null, null, editor)).rejects.toThrow('Access Denied');
});
