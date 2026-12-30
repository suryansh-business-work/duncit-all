import { Types } from 'mongoose';
import { ClubModel } from '@modules/clubs/club/club.model';
import { LocationModel } from '@modules/platform/location/location.model';
import { outboundFetch } from '@utils/outboundFetch';
import { ShortLinkModel } from '../../../../shortLink.model';
import { WaCampaignModel } from '../../../../waCampaign.model';
import { makeContext } from '@test/harness';
import { adAcquisitionReport } from '../../acquisition.report';
import { metaAdsResolvers } from '../../metaAds.resolver';
import { MetaAdCampaignModel, MetaAdSyncModel } from '../../metaAds.model';
import { syncMetaAds } from '../../metaAds.sync';
import { adAccount, saveAdsApp } from '../seed';
import { GROUP_INVITE, answerAsMeta } from '../fakeMeta';

jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));

const fetch = outboundFetch as jest.MockedFunction<typeof outboundFetch>;
const NOW = new Date('2026-12-29T06:00:00Z');
const CITY = new Types.ObjectId();
const INDIRAPURAM_GROUP = 'https://chat.whatsapp.com/IndirapuramInvite';

async function seedPlaces() {
  await LocationModel.collection.insertOne({ _id: CITY, city: 'Ghaziabad', location_name: 'Ghaziabad', location_id: 'ghaziabad' });
  const club = (club_id: string, club_name: string, locality: string, group: string) => ({
    club_id,
    club_name,
    locality,
    location_id: CITY,
    club_whats_app_group_link: group,
  });
  await ClubModel.collection.insertMany([
    club('cricket-champs-rne', 'Cricket Champs RNE', 'Raj Nagar Extension', GROUP_INVITE),
    club('cricket-champs-indirapuram', 'Cricket Champs Indirapuram', 'Indirapuram', INDIRAPURAM_GROUP),
    club('cricket-champs-vasundhara', 'Cricket Champs Vasundhara', 'Vasundhara', ''),
  ]);
  await ShortLinkModel.collection.insertMany([
    { code: 'JWM09bXS', label: 'Cricket RNE WhatsApp group', destination_url: GROUP_INVITE, source: 'INSTAGRAM', medium: 'PAID_SOCIAL', click_count: 160 },
    { code: 'Zz11aaBB', label: 'Badminton WhatsApp group', destination_url: 'https://duncit.com/club/badminton', source: 'WHATSAPP', medium: 'SOCIAL', click_count: 1 },
  ]);
}

const waCampaign = (over: Record<string, unknown>) => ({
  campaign_id: 'wa1',
  name: 'Cricket Club Indirapuram follow-up',
  wa_campaign_name: 'cricket_followup',
  template_name: 'cricket_optin',
  template_params: ['Asha', INDIRAPURAM_GROUP],
  buttons: [],
  tracked_links: [{ url: INDIRAPURAM_GROUP, click_count: 13 }],
  msg_rate: 1.09,
  billed_cost: 78.48,
  sent_count: 72,
  delivered_count: 72,
  ...over,
});

const seedWhatsapp = () =>
  WaCampaignModel.collection.insertMany([
    waCampaign({}),
    waCampaign({ campaign_id: 'wa2', name: 'Cricket consent review', billed_cost: null, msg_rate: 1.329, sent_count: 20, delivered_count: 20, tracked_links: [] }),
    waCampaign({ campaign_id: 'wa3', name: 'App download', wa_campaign_name: 'app', template_name: 'app', template_params: [], tracked_links: [] }),
    waCampaign({ campaign_id: 'wa4', sent_count: 0 }),
  ]);

const synced = async () => {
  await saveAdsApp(adAccount);
  await syncMetaAds(NOW);
};

beforeEach(async () => {
  answerAsMeta(fetch);
  await seedPlaces();
});

it('adds actual Instagram spend and WhatsApp charges place by place', async () => {
  await seedWhatsapp();
  await synced();
  const report = await adAcquisitionReport(' Cricket ');

  expect(report).toMatchObject({ keyword: 'cricket', currency: 'INR', meta_available: true, meta_synced_at: NOW.toISOString(), meta_error: '', group_joins: null });
  expect(report.locations).toEqual([
    expect.objectContaining({ location: 'Indirapuram, Ghaziabad', instagram_spend: 0, whatsapp_spend: 105.06, total_spend: 105.06, whatsapp_campaigns: 2, meta_campaigns: 0 }),
    expect.objectContaining({ location: 'Raj Nagar Extension, Ghaziabad', instagram_spend: 100.5, other_meta_spend: 20, whatsapp_spend: 0, total_spend: 120.5, meta_link_clicks: 40 }),
  ]);
  expect(report.totals).toMatchObject({
    instagram_spend: 100.5,
    other_meta_spend: 20,
    whatsapp_spend: 105.06,
    total_spend: 225.56,
    whatsapp_link_clicks: 13,
    whatsapp_messages_delivered: 92,
  });
  // The budget (200 a day) appears nowhere in the money.
  expect(report.campaigns.map((row) => [row.source, row.id, row.cost_is_estimate])).toEqual([
    ['META', 'c1', false],
    ['WHATSAPP', 'wa1', false],
    ['WHATSAPP', 'wa2', true],
  ]);
  // About cricket, but it sends people to a pod page: not group acquisition and in no total.
  // Its deleted ad has no creative left to read a place from, so that money is not guessed at.
  expect(report.other_campaigns).toEqual([
    expect.objectContaining({ id: 'c2', location: 'Vasundhara, Ghaziabad', instagram_spend: 30, other_meta_spend: 0 }),
    expect.objectContaining({ id: 'c2', location: 'Unattributed', instagram_spend: 0, other_meta_spend: 20 }),
  ]);
  expect(report.tracking_links).toEqual([
    { code: 'JWM09bXS', label: 'Cricket RNE WhatsApp group', source: 'INSTAGRAM', medium: 'PAID_SOCIAL', link_clicks: 160, destination_url: GROUP_INVITE, location: 'Raj Nagar Extension, Ghaziabad' },
  ]);
  expect(report.unreconciled_campaigns).toEqual([]);
});

it('says Meta spend is unknown, not zero, until Meta has been read', async () => {
  await seedWhatsapp();
  await MetaAdSyncModel.create({ ad_account_id: '42', error: 'Facebook: Session has expired' });
  const report = await adAcquisitionReport('cricket');
  expect(report).toMatchObject({ meta_available: false, meta_synced_at: null, meta_error: 'Facebook: Session has expired' });
  expect(report.totals).toMatchObject({ instagram_spend: null, other_meta_spend: null, total_spend: null, whatsapp_spend: 105.06 });
});

it('leaves money in another currency out of the rupee total, and names it', async () => {
  await synced();
  await MetaAdCampaignModel.updateMany({}, { $set: { currency: 'USD' } });
  const report = await adAcquisitionReport('cricket');
  expect(report.totals).toMatchObject({ instagram_spend: 0, total_spend: 0, meta_link_clicks: 40, meta_campaigns: 1 });
  expect(report.other_currency_campaigns).toEqual(['Box Cricket RNE - WhatsApp group join']);
});

it('flags a campaign whose total is more than its ads add up to', async () => {
  await synced();
  await MetaAdCampaignModel.updateOne({ campaign_id: 'c1' }, { $set: { spend: 500 } });
  await expect(adAcquisitionReport('cricket')).resolves.toMatchObject({ unreconciled_campaigns: ['Box Cricket RNE - WhatsApp group join'] });
});

it('reads old campaigns and clubs that lack some fields', async () => {
  await LocationModel.collection.insertOne({ location_name: 'Lucknow', location_id: 'lucknow' });
  const lucknow = await LocationModel.findOne({ location_id: 'lucknow' }).lean();
  await ClubModel.collection.insertMany([
    { club_id: 'lko-cricket', club_name: 'Cricket Lucknow', location_id: lucknow!._id },
    { club_id: 'nowhere-cricket', club_name: 'Cricket Nowhere' },
  ]);
  await WaCampaignModel.collection.insertMany([
    // No parameters, buttons, links, bill or delivery count at all.
    { campaign_id: 'old', name: 'Cricket Lucknow old blast', sent_count: 3, msg_rate: 1 },
    waCampaign({
      campaign_id: 'btn',
      name: 'Cricket button',
      template_params: [],
      tracked_links: [],
      buttons: [{ index: 0, value: 'https://duncit.com/Zz11aaBB' }, { index: 1, url: 'https://duncit.com/club' }],
    }),
  ]);
  const report = await adAcquisitionReport('cricket');
  expect(report.other_campaigns).toEqual([
    expect.objectContaining({ id: 'old', location: 'Lucknow', location_basis: 'NAME', whatsapp_spend: 3, cost_is_estimate: true }),
  ]);
  expect(report.campaigns).toEqual([expect.objectContaining({ id: 'btn', tracking_links: ['Zz11aaBB'], group_acquisition: true })]);
});

it('counts no delivery for a campaign that never recorded one', async () => {
  await WaCampaignModel.collection.insertOne({
    campaign_id: 'legacy',
    name: 'Cricket WhatsApp group push',
    sent_count: 2,
    billed_cost: 4,
  });
  const report = await adAcquisitionReport('cricket');
  expect(report.totals).toMatchObject({ whatsapp_spend: 4, whatsapp_messages_delivered: 0, whatsapp_link_clicks: 0, whatsapp_campaigns: 1 });
});

it('answers the marketing team through the API', async () => {
  await seedWhatsapp();
  const marketer = makeContext({ roles: ['MARKETING_MANAGER'] });
  await expect(metaAdsResolvers.Query.adAcquisitionReport(null, { keyword: 'cricket' }, marketer)).resolves.toMatchObject({
    totals: { whatsapp_spend: 105.06 },
  });
});

it('refuses a topic too short to mean anything', async () => {
  await expect(adAcquisitionReport(' c ')).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
});
