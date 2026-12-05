jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(() => Promise.resolve('')) }));
jest.mock('@modules/crm/marketing/campaigns/whatsapp/whatsapp.wallet', () => ({ walletView: jest.fn() }));
jest.mock('../../delivery.catalogue', () => ({
  ...jest.requireActual('../../delivery.catalogue'),
  catalogue: jest.fn(),
}));

import mongoose, { Types } from 'mongoose';
import { walletView } from '@modules/crm/marketing/campaigns/whatsapp/whatsapp.wallet';
import { WaCampaignModel } from '@modules/crm/marketing/waCampaign.model';
import { WaCampaignRecipientModel } from '@modules/crm/marketing/waCampaignRecipient.model';
import { getAppTimeZone } from '@utils/app-time';
import { WaCommunicationModel } from '../../../waCommunication.model';
import { WaMessageLogModel } from '../../../waMessageLog.model';
import { catalogue, type Catalogue } from '../../delivery.catalogue';
import { deliveryStats, statsWindow } from '../../delivery.stats';
import { deliveryTable } from '../../delivery.table';

/**
 * Every WhatsApp message in one log — the automatic/test/OTP log, campaign
 * recipients and the communication log — with one state each, and the
 * dashboard's figures worked out from those same rows.
 */

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);

const HOUR = 60 * 60 * 1000;
const ago = (hours: number) => new Date(Date.now() - hours * HOUR);
const WALLET = { configured: true, balance: 120 };

const CATALOGUE: Catalogue = {
  campaigns: [{ id: 'c1', name: 'welcome_v2', status: 'LIVE', template_name: 'welcome_tpl', type: 'API', media_url: '', media_filename: '' }],
  templates: [],
  truncated: false,
  fetched_at: new Date(),
  error: '',
};

beforeEach(() => {
  jest.mocked(catalogue).mockReset().mockResolvedValue(CATALOGUE);
  jest.mocked(walletView).mockReset().mockResolvedValue(WALLET as never);
});

/** One send of each kind, in each of the states the dashboard counts. */
async function seed() {
  const delivered = await WaMessageLogModel.create({
    event_key: 'USER_WELCOME',
    campaign: 'welcome_v2',
    entity_id: 'a',
    destination: '919800000001',
    user_name: 'Asha',
    template_category: 'UTILITY',
    status: 'SENT',
    submitted_message_id: 'm-a',
    msg_rate: 0.12,
    delivered_at: ago(1),
    read_at: ago(1),
    created_at: ago(2),
  });
  const rejected = await WaMessageLogModel.create({
    event_key: 'MANUAL_TEST_SEND',
    campaign: 'orphan_campaign',
    entity_id: 'b',
    destination: '919800000002',
    status: 'FAILED',
    reason: 'Invalid template',
    msg_rate: 0.12,
    holds_slot: false,
    actual_cost: 0.5,
    created_at: ago(3),
  });
  const billed = await WaMessageLogModel.create({
    event_key: 'AUTOMATION',
    campaign: 'welcome_v2',
    entity_id: 'c',
    destination: '919800000003',
    status: 'SENT',
    submitted_message_id: 'm-c',
    msg_rate: 0.12,
    actual_cost: 0.2,
    failed_at: ago(1),
    failure_reason: 'Not on WhatsApp',
    failure_code: '131026',
    reason: 'ignored because the provider said more',
    created_at: ago(4),
  });
  await WaCampaignModel.create({
    campaign_id: 'wc1',
    name: 'Diwali',
    wa_campaign_name: 'diwali_offer',
    template_name: 'diwali_tpl',
    template_category: 'MARKETING',
    audience: 'ALL_USERS',
    status: 'SENT',
    engine: 2,
  });
  const recipient = await WaCampaignRecipientModel.create({
    campaign_id: 'wc1',
    slot: 'r1',
    destination: '919800000004',
    name: '',
    record_name: 'Ravi (lead)',
    person_type: 'USER',
    person_id: new Types.ObjectId(),
    status: 'FAILED',
    reason: 'Number invalid',
    cost: 0,
    created_at: ago(5),
  });
  const pending = await WaCampaignRecipientModel.create({
    campaign_id: 'wc1',
    slot: 'r2',
    destination: '919800000005',
    name: 'Meera',
    person_type: 'USER',
    person_id: new Types.ObjectId(),
    status: 'PENDING',
    cost: 0.8,
    created_at: ago(6),
  });
  const openwa = await WaCommunicationModel.create({
    provider: 'OPENWA',
    recipient_kind: 'INDIVIDUAL',
    destination: '919800000006',
    destination_name: 'Kabir',
    campaign_name: 'club_hello',
    template_name: '',
    source: 'MANUAL',
    status: 'DELIVERED',
    provider_message_id: 'ow-1',
    estimated_cost: 0.05,
    created_at: ago(7),
  });
  const old = await WaMessageLogModel.create({ event_key: 'USER_WELCOME', entity_id: 'old', destination: '919800000007', status: 'SENT', created_at: ago(30 * 24) });
  return { delivered, rejected, billed, recipient, pending, openwa, old };
}

describe('deliveryTable', () => {
  it('projects every kind of send onto one row shape with its state, newest first', async () => {
    const rows = await seed();
    const page = await deliveryTable();
    expect(page).toMatchObject({ total: 7, page: 1, page_size: 25 });
    expect(page.rows.map((row) => row.id)).toEqual([rows.delivered, rows.rejected, rows.billed, rows.recipient, rows.pending, rows.openwa, rows.old].map((row) => String(row._id)));
    const [delivered, rejected, billed, recipient, pending, openwa] = page.rows;
    expect(delivered).toEqual({
      id: String(rows.delivered._id),
      kind: 'MESSAGE',
      provider: 'AISENSY',
      created_at: rows.delivered.created_at.toISOString(),
      updated_at: expect.any(String),
      recipient_name: 'Asha',
      phone: '919800000001',
      campaign: 'welcome_v2',
      template: 'welcome_tpl',
      category: 'UTILITY',
      source: 'AUTOMATIC',
      message_status: 'SENT',
      delivery_status: 'READ',
      failure_reason: '',
      failure_code: '',
      cost: 0.12,
      message_id: 'm-a',
    });
    // AiSensy never took it: no template bound to an unknown campaign, its own reason, and no cost.
    expect(rejected).toMatchObject({ template: '', source: 'TEST', delivery_status: 'REJECTED', failure_reason: 'Invalid template', cost: 0 });
    // The provider's words win over the row's reason, and a reported cost over the rate.
    expect(billed).toMatchObject({ source: 'AUTOMATION', delivery_status: 'FAILED', failure_reason: 'Not on WhatsApp', failure_code: '131026', cost: 0.2 });
    expect(recipient).toMatchObject({
      kind: 'RECIPIENT',
      recipient_name: 'Ravi (lead)',
      campaign: 'diwali_offer',
      template: 'diwali_tpl',
      category: 'MARKETING',
      source: 'CAMPAIGN',
      delivery_status: 'REJECTED',
      failure_reason: 'Number invalid',
    });
    expect(pending).toMatchObject({ recipient_name: 'Meera', delivery_status: 'QUEUED', cost: 0.8 });
    expect(openwa).toMatchObject({
      kind: 'COMMUNICATION',
      provider: 'OPENWA',
      recipient_name: 'Kabir',
      campaign: 'club_hello',
      category: '',
      source: 'MANUAL',
      delivery_status: 'DELIVERED',
      cost: 0.05,
      message_id: 'ow-1',
    });
  });

  it('filters by date inside every collection and by anything else on the projected rows', async () => {
    const rows = await seed();
    const recent = await deliveryTable({ filters: [{ field: 'created_at', op: 'gte', value: ago(24).toISOString() }] });
    expect(recent.total).toBe(6);
    expect(recent.rows.map((row) => row.id)).not.toContain(String(rows.old._id));
    const failed = await deliveryTable({ filters: [{ field: 'delivery_status', op: 'in', values: ['FAILED', 'REJECTED'] }] });
    expect(failed.rows.map((row) => row.id).sort()).toEqual([rows.rejected, rows.billed, rows.recipient].map((row) => String(row._id)).sort());
    const openwa = await deliveryTable({ filters: [{ field: 'provider', op: 'eq', value: 'OPENWA' }] });
    expect(openwa.rows.map((row) => row.id)).toEqual([String(rows.openwa._id)]);
    expect((await deliveryTable({ search: 'Ravi' })).rows.map((row) => row.id)).toEqual([String(rows.recipient._id)]);
  });

  it('sorts by an allowed field either way, falls back to newest for any other, and pages within limits', async () => {
    await seed();
    const byName = await deliveryTable({ sort_by: 'recipient_name', sort_dir: 'asc', filters: [{ field: 'recipient_name', op: 'contains', value: 'a' }] });
    expect(byName.rows.map((row) => row.recipient_name)).toEqual(['Asha', 'Kabir', 'Meera', 'Ravi (lead)']);
    const byCost = await deliveryTable({ sort_by: 'cost' });
    expect(byCost.rows[0].cost).toBe(0.8);
    const fallback = await deliveryTable({ sort_by: '$where', sort_dir: 'asc' });
    expect(fallback.rows.at(-1)?.recipient_name).toBe('Asha');
    const second = await deliveryTable({ page: 2, page_size: 3 });
    expect(second).toMatchObject({ total: 7, page: 2, page_size: 3 });
    expect(second.rows).toHaveLength(3);
    expect(await deliveryTable({ page: 0, page_size: 500 })).toMatchObject({ page: 1, page_size: 100 });
    expect((await deliveryTable({ page_size: 0 })).page_size).toBe(1);
  });

  it('is an empty page when there is nothing to show', async () => {
    expect(await deliveryTable(null)).toEqual({ rows: [], total: 0, page: 1, page_size: 25 });
  });

  it('gives a row with no dates null ones instead of failing', async () => {
    await WaMessageLogModel.collection.insertOne({ event_key: 'X', status: 'SENT', destination: '1' });
    const [row] = (await deliveryTable()).rows;
    expect(row).toMatchObject({ created_at: null, updated_at: null, recipient_name: '', campaign: '', cost: 0, source: 'AUTOMATIC' });
  });
});

describe('statsWindow', () => {
  const NOW = new Date('2026-12-05T12:00:00Z');

  it('is the last seven days by default', () => {
    expect(statsWindow(null, null, NOW)).toEqual({ from: new Date('2026-11-28T12:00:00Z'), to: NOW });
  });

  it('takes the dates it is given, ignoring ones that are not dates', () => {
    expect(statsWindow('2026-12-01T00:00:00Z', '2026-12-03T00:00:00Z', NOW)).toEqual({ from: new Date('2026-12-01T00:00:00Z'), to: new Date('2026-12-03T00:00:00Z') });
    expect(statsWindow('soon', 'later', NOW)).toEqual({ from: new Date('2026-11-28T12:00:00Z'), to: NOW });
  });

  it('never reaches back more than 92 days', () => {
    expect(statsWindow('2020-01-01T00:00:00Z', null, NOW).from).toEqual(new Date(NOW.getTime() - 92 * 86_400_000));
  });
});

describe('deliveryStats', () => {
  it('counts the window’s messages by state, with rates over what could be delivered, and the wallet', async () => {
    await seed();
    const stats = await deliveryStats();
    expect(stats.time_zone).toBe(getAppTimeZone());
    expect(new Date(stats.to).getTime() - new Date(stats.from).getTime()).toBe(7 * 86_400_000);
    expect(stats.total).toEqual({
      provider: 'ALL',
      attempts: 6,
      accepted: 3,
      pending: 1,
      not_sent: 2,
      sent: 2,
      delivered: 2,
      read: 1,
      replied: 0,
      failed: 1,
      expired: 0,
      unknown: 0,
      estimated_cost: 0.37,
      delivery_rate: 66.67,
      read_rate: 50,
      reply_rate: 0,
      failure_rate: 50,
    });
    expect(stats.providers.map((row) => [row.provider, row.attempts])).toEqual([
      ['AISENSY', 5],
      ['OPENWA', 1],
    ]);
    expect(stats.daily.reduce((sum, row) => sum + row.attempts, 0)).toBe(6);
    expect(stats.daily[0]).toEqual(expect.objectContaining({ day: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }));
    expect(stats.failure_reasons).toEqual(
      expect.arrayContaining([
        { reason: 'Invalid template', code: '', count: 1 },
        { reason: 'Not on WhatsApp', code: '131026', count: 1 },
        { reason: 'Number invalid', code: '', count: 1 },
      ])
    );
    expect(stats.campaigns.find((row) => row.campaign === 'welcome_v2')).toMatchObject({ provider: 'AISENSY', template: 'welcome_tpl', attempts: 2, delivered: 1 });
    // Only what AiSensy reported, never the estimate.
    expect(stats.actual_cost).toBe(0.7);
    expect(stats.wallet).toBe(WALLET);
  });

  it('counts one provider only, and leaves the AiSensy wallet out for OpenWA', async () => {
    await seed();
    const stats = await deliveryStats({ provider: 'OPENWA' });
    expect(stats.total.attempts).toBe(1);
    expect(stats.wallet).toBeNull();
    expect(walletView).not.toHaveBeenCalled();
    expect((await deliveryStats({ provider: 'AISENSY' })).wallet).toBe(WALLET);
  });

  it('is zeros, no rates and no reported cost for an empty window', async () => {
    const stats = await deliveryStats({ from: '2026-01-01T00:00:00Z', to: '2026-01-02T00:00:00Z' });
    expect(stats.total).toMatchObject({ attempts: 0, delivery_rate: 0, failure_rate: 0, estimated_cost: 0 });
    expect(stats).toMatchObject({ providers: [], daily: [], failure_reasons: [], campaigns: [], actual_cost: null });
  });
});
