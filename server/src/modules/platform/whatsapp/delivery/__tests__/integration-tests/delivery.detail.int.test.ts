jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(() => Promise.resolve('')) }));
jest.mock('@modules/crm/marketing/userNames', () => ({ ownerNamesOf: jest.fn() }));
jest.mock('../../delivery.catalogue', () => ({
  ...jest.requireActual('../../delivery.catalogue'),
  catalogue: jest.fn(),
}));

import mongoose, { Types } from 'mongoose';
import { ownerNamesOf } from '@modules/crm/marketing/userNames';
import { WaCampaignModel } from '@modules/crm/marketing/waCampaign.model';
import { WaCampaignRecipientModel } from '@modules/crm/marketing/waCampaignRecipient.model';
import { AisensyApiLogModel, AisensyWebhookLogModel } from '@modules/platform/aisensy/aisensy.logs.model';
import type { AisensyTemplate } from '@modules/platform/aisensy/aisensy.project';
import { WaCommunicationModel } from '../../../waCommunication.model';
import { WaMessageLogModel } from '../../../waMessageLog.model';
import { catalogue, type Catalogue } from '../../delivery.catalogue';
import { deliveryByMessageId, deliveryDetail, verificationOf } from '../../delivery.detail';
import { EMPTY_TRAIL, providerTrail } from '../../delivery.trail';

/**
 * One message in full, whichever record holds it: its state and how sure that
 * is, the message as WhatsApp drew it, its life, what AiSensy said about it,
 * and whether it can be refreshed or sent again — with nothing filled in that
 * the provider never reported.
 */

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);

const T0 = new Date('2026-12-05T10:00:00Z');
const at = (minutes: number) => new Date(T0.getTime() + minutes * 60_000);

const template = (name: string): AisensyTemplate => ({
  id: `${name}-en`,
  name,
  status: 'APPROVED',
  category: 'UTILITY',
  language: 'en',
  body: 'Hi {{1}}',
  param_count: 1,
  header: '',
  header_format: '',
  needs_media: false,
  footer: '',
  buttons: ['Open'],
  cta_buttons: [{ type: 'URL', text: 'Open', url: 'https://duncit.com/{{1}}', url_param: 1 }],
  rejected_reason: '',
  quality: '',
});
const CATALOGUE: Catalogue = {
  campaigns: [
    { id: 'c1', name: 'welcome_v2', status: 'LIVE', template_name: 'welcome_tpl', type: 'API', media_url: '', media_filename: '' },
    { id: 'c2', name: 'diwali_offer', status: 'LIVE', template_name: 'diwali_tpl', type: 'API', media_url: '', media_filename: '' },
  ],
  templates: [template('welcome_tpl'), template('diwali_tpl')],
  truncated: false,
  fetched_at: new Date(),
  error: '',
};

beforeEach(() => {
  jest.mocked(catalogue).mockReset().mockResolvedValue(CATALOGUE);
  jest.mocked(ownerNamesOf).mockReset().mockResolvedValue(new Map());
});

describe('verificationOf', () => {
  it('says what WhatsApp confirmed, what only AiSensy accepted, and what never left', () => {
    for (const state of ['SENT', 'DELIVERED', 'READ', 'REPLIED', 'FAILED', 'EXPIRED'] as const) expect(verificationOf(state)).toBe('PROVIDER_CONFIRMED');
    expect(verificationOf('SUBMITTED')).toBe('SUBMITTED_ONLY');
    expect(verificationOf('UNKNOWN')).toBe('SUBMITTED_ONLY');
    for (const state of ['CREATED', 'QUEUED', 'REJECTED', 'SKIPPED'] as const) expect(verificationOf(state)).toBe('NOT_SENT');
  });
});

describe('providerTrail', () => {
  it('is empty without an id to look for', async () => {
    expect(await providerTrail(' ', null)).toBe(EMPTY_TRAIL);
    expect(await providerTrail(undefined, undefined)).toBe(EMPTY_TRAIL);
  });

  it('lists the posts and calls that named the message, oldest first, and AiSensy’s answer to the send', async () => {
    const hook = await AisensyWebhookLogModel.create({ at: at(2), event: 'receipt.delivered', result: 'ACCEPTED', wamid: 'wamid.A', processing_status: 'PROCESSED', delivery_state: 'DELIVERED', receipt_status: 'delivered' });
    await AisensyWebhookLogModel.create({ at: at(1), event: 'receipt.sent', result: 'ACCEPTED', message_id: 'm1' });
    await AisensyWebhookLogModel.create({ at: at(1), event: 'receipt.sent', result: 'ACCEPTED', message_id: 'someone-else' });
    const call = await AisensyApiLogModel.create({ at: at(0), operation: 'campaign.send', ok: true, status_code: 200, duration_ms: 40, message_id: 'm1', response_body: '{"submitted_message_id":"m1"}' });
    await AisensyApiLogModel.create({ at: at(5), operation: 'campaign.report', ok: false, error: 'timeout', message_id: 'm1' });
    const trail = await providerTrail('m1', 'wamid.A');
    expect(trail.webhook_events.map((event) => event.event)).toEqual(['receipt.sent', 'receipt.delivered']);
    expect(trail.webhook_events[1]).toEqual({
      id: String(hook._id),
      at: at(2).toISOString(),
      event: 'receipt.delivered',
      result: 'ACCEPTED',
      processing_status: 'PROCESSED',
      delivery_state: 'DELIVERED',
      receipt_status: 'delivered',
      failure_code: '',
      failure_reason: '',
      error: '',
      replay_count: 0,
    });
    expect(trail.api_calls).toEqual([
      { id: String(call._id), at: at(0).toISOString(), operation: 'campaign.send', status_code: 200, ok: true, error: '', duration_ms: 40 },
      expect.objectContaining({ operation: 'campaign.report', ok: false, error: 'timeout', status_code: null }),
    ]);
    expect(trail.provider_response).toBe('{"submitted_message_id":"m1"}');
  });

  it('has no provider answer when the send itself was never logged, and fills fields old rows lack', async () => {
    await AisensyApiLogModel.collection.insertOne({ at: at(0), operation: 'campaign.report', ok: true, message_id: 'm2' });
    await AisensyWebhookLogModel.collection.insertOne({ at: at(0), event: 'old', result: 'ACCEPTED', message_id: 'm2' });
    const trail = await providerTrail('m2', '');
    expect(trail.provider_response).toBe('');
    expect(trail.api_calls[0]).toMatchObject({ error: '', duration_ms: 0, status_code: null });
    expect(trail.webhook_events[0]).toMatchObject({ processing_status: '', delivery_state: '', receipt_status: '', failure_code: '', failure_reason: '', error: '', replay_count: 0 });
  });
});

describe('deliveryDetail of a message log row', () => {
  it('shows a delivered message in full, with its preview, life, trail and refresh', async () => {
    const row = await WaMessageLogModel.create({
      event_key: 'USER_WELCOME',
      campaign: 'welcome_v2',
      entity_id: 'a',
      destination: '919800000001',
      user_name: 'Asha',
      template_category: 'UTILITY',
      status: 'SENT',
      params: ['Asha'],
      button_values: [{ index: 0, value: 'p-1' }],
      submitted_message_id: 'm1',
      wamid: 'wamid.A',
      msg_rate: 0.12,
      created_at: at(0),
      delivered_at: at(3),
      delivery_events: [{ state: 'DELIVERED', at: at(3), source: 'WEBHOOK', detail: 'delivered', webhook_id: 'w1' }],
      initiated_by_id: 'u1',
      initiated_by_name: 'Asha Rao',
      last_checked_at: at(4),
      check_error: '',
    });
    await AisensyApiLogModel.create({ at: at(0), operation: 'campaign.send', ok: true, message_id: 'm1', response_body: 'ok' });
    const detail = await deliveryDetail('MESSAGE', String(row._id));
    expect(detail).toMatchObject({
      id: String(row._id),
      kind: 'MESSAGE',
      provider: 'AISENSY',
      created_at: at(0).toISOString(),
      recipient_name: 'Asha',
      phone: '919800000001',
      campaign: 'welcome_v2',
      template_name: 'welcome_tpl',
      template_status: 'APPROVED',
      template_language: 'en',
      category: 'UTILITY',
      source: 'AUTOMATIC',
      event_key: 'USER_WELCOME',
      message_status: 'SENT',
      delivery_status: 'DELIVERED',
      verification: 'PROVIDER_CONFIRMED',
      message_id: 'm1',
      wamid: 'wamid.A',
      params: ['Asha'],
      preview_unavailable: '',
      submitted_at: at(0).toISOString(),
      delivered_at: at(3).toISOString(),
      sent_at: null,
      failure_reason: '',
      resolved_failure_code: '',
      cost: 0.12,
      actual_cost: null,
      retry_count: 0,
      retry_of: '',
      retries: [],
      initiated_by_id: 'u1',
      initiated_by_name: 'Asha Rao',
      last_checked_at: at(4).toISOString(),
      can_refresh: true,
      retry_block: 'NOT_FAILED',
      provider_response: 'ok',
    });
    expect(detail?.preview).toMatchObject({ body: 'Hi Asha', buttons: [{ final_url: 'https://duncit.com/p-1', value_known: true }] });
    expect(detail?.timeline).toEqual([
      { state: 'CREATED', at: at(0).toISOString(), source: 'RECORD', detail: '' },
      { state: 'SUBMITTED', at: at(0).toISOString(), source: 'SUBMIT', detail: '' },
      { state: 'DELIVERED', at: at(3).toISOString(), source: 'WEBHOOK', detail: 'delivered' },
    ]);
    expect(detail?.api_calls).toHaveLength(1);
  });

  it('shows a refused message with its refusal, the retries made of it, and that it can be sent again', async () => {
    const row = await WaMessageLogModel.create({ event_key: 'MANUAL_TEST_SEND', campaign: 'gone_campaign', entity_id: 'b', destination: '9198', status: 'FAILED', reason: 'Rate limit hit', msg_rate: 0.12, holds_slot: false, created_at: at(0) });
    const retry = await WaMessageLogModel.create({ event_key: 'MANUAL_TEST_SEND', entity_id: 'b', destination: '9198', status: 'SENT', retry_of: row._id, holds_slot: false, created_at: at(10), read_at: at(12) });
    await WaMessageLogModel.updateOne({ _id: row._id }, { $set: { retry_count: 1 } });
    const detail = await deliveryDetail('MESSAGE', String(row._id));
    expect(detail).toMatchObject({
      source: 'TEST',
      delivery_status: 'REJECTED',
      verification: 'NOT_SENT',
      template_name: '',
      preview: null,
      preview_unavailable: 'TEMPLATE_NOT_FOUND',
      submitted_at: null,
      failure_reason: 'Rate limit hit',
      resolved_failure_code: '130429',
      cost: 0,
      retry_count: 1,
      retries: [{ id: String(retry._id), created_at: at(10).toISOString(), delivery_status: 'READ' }],
      can_refresh: false,
      retry_block: '',
      webhook_events: [],
      api_calls: [],
      provider_response: '',
    });
    expect(detail?.timeline).toEqual([
      { state: 'CREATED', at: at(0).toISOString(), source: 'RECORD', detail: '' },
      { state: 'REJECTED', at: at(0).toISOString(), source: 'SUBMIT', detail: 'Rate limit hit' },
    ]);
    expect(await deliveryDetail('MESSAGE', String(retry._id))).toMatchObject({ source: 'RETRY', retry_of: String(row._id) });
  });

  it('never offers to send a one-time code again, and says why the preview is missing when AiSensy could not be read', async () => {
    jest.mocked(catalogue).mockResolvedValue({ ...CATALOGUE, campaigns: [], error: 'AiSensy down' });
    const row = await WaMessageLogModel.create({ event_key: 'AUTH_ONE_TIME_CODE', entity_id: 'c', destination: '9197', status: 'SENT', failed_at: at(1), failure_reason: 'Not on WhatsApp', failure_code: '131026', actual_cost: 0.3, msg_rate: 0.1 });
    expect(await deliveryDetail('MESSAGE', String(row._id))).toMatchObject({
      source: 'OTP',
      delivery_status: 'FAILED',
      preview_unavailable: 'AiSensy down',
      resolved_failure_code: '131026',
      cost: 0.3,
      actual_cost: 0.3,
      retry_block: 'ONE_TIME_CODE',
      can_refresh: false,
    });
  });

  it('fills what a row written before delivery tracking never had', async () => {
    const { insertedId } = await WaMessageLogModel.collection.insertOne({ event_key: 'OLD', status: 'SENT', destination: '9196', campaign: 'welcome_v2', created_at: at(0), updated_at: at(0) });
    expect(await deliveryDetail('MESSAGE', String(insertedId))).toMatchObject({
      recipient_name: '',
      category: '',
      message_id: '',
      wamid: '',
      params: [],
      media_url: '',
      failure_code: '',
      msg_rate: 0,
      cost: 0,
      retry_count: 0,
      initiated_by_id: '',
      initiated_by_name: '',
      check_error: '',
      can_refresh: false,
    });
  });
});

describe('deliveryDetail of a campaign recipient', () => {
  it('shows the campaign’s template, values and creator, and the campaign’s retry rule', async () => {
    const creator = new Types.ObjectId();
    jest.mocked(ownerNamesOf).mockResolvedValue(new Map([[String(creator), 'Meera Iyer']]));
    await WaCampaignModel.create({
      campaign_id: 'wc1',
      name: 'Diwali',
      wa_campaign_name: 'diwali_offer',
      template_name: 'diwali_tpl',
      template_category: 'MARKETING',
      audience: 'ALL_USERS',
      status: 'SENT',
      engine: 2,
      msg_rate: 0.8,
      media: { url: 'https://cdn/d.jpg', filename: 'd.jpg' },
      buttons: [{ index: 0, value: 'diwali', url: '' }],
      created_by: creator,
    });
    const row = await WaCampaignRecipientModel.create({
      campaign_id: 'wc1',
      slot: 'r1',
      destination: '919800000004',
      name: '',
      record_name: 'Ravi',
      person_type: 'USER',
      person_id: new Types.ObjectId(),
      status: 'SENT',
      sent_at: at(0),
      template_params: ['Ravi'],
      submitted_message_id: 'r-1',
      failed_at: at(2),
      failure_reason: 'User has opted out of marketing messages',
      attempts: 2,
      cost: 0.8,
    });
    const detail = await deliveryDetail('RECIPIENT', String(row._id));
    expect(detail).toMatchObject({
      kind: 'RECIPIENT',
      recipient_name: 'Ravi',
      campaign: 'diwali_offer',
      template_name: 'diwali_tpl',
      template_status: 'APPROVED',
      category: 'MARKETING',
      source: 'CAMPAIGN',
      event_key: 'wc1',
      delivery_status: 'FAILED',
      verification: 'PROVIDER_CONFIRMED',
      params: ['Ravi'],
      media_url: 'https://cdn/d.jpg',
      submitted_at: at(0).toISOString(),
      failed_at: at(2).toISOString(),
      resolved_failure_code: '131050',
      msg_rate: 0.8,
      cost: 0.8,
      retry_count: 1,
      initiated_by_id: String(creator),
      initiated_by_name: 'Meera Iyer',
      can_refresh: false,
      retry_block: 'CAMPAIGN_RECIPIENT',
    });
    expect(detail?.preview).toMatchObject({ body: 'Hi Ravi', media_url: 'https://cdn/d.jpg', buttons: [{ final_url: 'https://duncit.com/diwali' }] });
  });

  it('shows a recipient whose campaign is gone, with what the row alone knows', async () => {
    const row = await WaCampaignRecipientModel.create({
      campaign_id: 'missing',
      slot: 'r2',
      destination: '919800000005',
      name: 'Kabir',
      person_type: 'USER',
      person_id: new Types.ObjectId(),
      status: 'FAILED',
      reason: 'Number invalid',
    });
    expect(await deliveryDetail('RECIPIENT', String(row._id))).toMatchObject({
      recipient_name: 'Kabir',
      campaign: '',
      template_name: '',
      category: '',
      media_url: '',
      delivery_status: 'REJECTED',
      failure_reason: 'Number invalid',
      msg_rate: 0,
      initiated_by_id: '',
      initiated_by_name: '',
      retry_count: 0,
      preview_unavailable: 'TEMPLATE_NOT_FOUND',
      retry_block: 'CAMPAIGN_RECIPIENT',
    });
    expect(ownerNamesOf).toHaveBeenCalledWith([{ owner_user_id: undefined }]);
  });

  it('can be refreshed while waiting, and cannot be sent again from here', async () => {
    const row = await WaCampaignRecipientModel.create({ campaign_id: 'x', slot: 'r3', destination: '9195', name: 'Z', person_type: 'USER', person_id: new Types.ObjectId(), status: 'SENT', sent_at: new Date() });
    expect(await deliveryDetail('RECIPIENT', String(row._id))).toMatchObject({ delivery_status: 'SUBMITTED', can_refresh: true, retry_block: 'NOT_FAILED' });
  });

  it('fills what a recipient written before delivery tracking never had', async () => {
    const { insertedId } = await WaCampaignRecipientModel.collection.insertOne({ campaign_id: 'gone', slot: 'old', destination: '9189', name: 'Old', status: 'SENT', sent_at: at(0), created_at: at(0), updated_at: at(0) });
    expect(await deliveryDetail('RECIPIENT', String(insertedId))).toMatchObject({
      message_id: '',
      wamid: '',
      params: [],
      failure_code: '',
      cost: 0,
      retry_count: 0,
      timeline: [expect.objectContaining({ state: 'CREATED' }), expect.objectContaining({ state: 'SUBMITTED' })],
    });
  });
});

describe('deliveryDetail of a communication', () => {
  it('shows an OpenWA message as free text with its attempts, and only the provider’s own failure', async () => {
    const row = await WaCommunicationModel.create({
      provider: 'OPENWA',
      recipient_kind: 'INDIVIDUAL',
      destination: '919800000006',
      destination_name: 'Kabir',
      campaign_name: 'club_hello',
      template_name: '',
      source: 'MANUAL',
      trigger: 'manual.send',
      text: 'Hello Kabir',
      status: 'FAILED',
      error: 'Rate limit hit',
      provider_message_id: 'ow-1',
      estimated_cost: 0.05,
      sent_at: at(1),
      initiated_by_id: 'u1',
      initiated_by_name: 'Asha',
      attempts: [
        { at: at(0), status: 'SENDING', error: '' },
        { at: at(1), status: 'FAILED', error: 'Rate limit hit' },
      ],
    });
    expect(await deliveryDetail('COMMUNICATION', String(row._id))).toMatchObject({
      kind: 'COMMUNICATION',
      provider: 'OPENWA',
      recipient_name: 'Kabir',
      campaign: 'club_hello',
      source: 'MANUAL',
      event_key: 'manual.send',
      delivery_status: 'FAILED',
      text: 'Hello Kabir',
      preview: null,
      preview_unavailable: 'FREE_TEXT',
      timeline: [
        { state: 'QUEUED', at: at(0).toISOString(), source: 'RECORD', detail: '' },
        { state: 'FAILED', at: at(1).toISOString(), source: 'RECORD', detail: 'Rate limit hit' },
      ],
      sent_at: at(1).toISOString(),
      failure_reason: 'Rate limit hit',
      resolved_failure_code: '130429',
      msg_rate: 0.05,
      cost: 0.05,
      actual_cost: null,
      retry_count: 1,
      initiated_by_name: 'Asha',
      can_refresh: false,
      retry_block: 'OTHER_PROVIDER',
      webhook_events: [],
    });
  });

  it('reads the AiSensy trail for an AiSensy communication, and its reported cost', async () => {
    await AisensyApiLogModel.create({ operation: 'campaign.send', ok: true, message_id: 'as-9', response_body: 'accepted' });
    const row = await WaCommunicationModel.create({ provider: 'AISENSY', recipient_kind: 'INDIVIDUAL', destination: '9194', source: 'AUTOMATION', status: 'DELIVERED', provider_message_id: 'as-9', actual_cost: 0.4 });
    expect(await deliveryDetail('COMMUNICATION', String(row._id))).toMatchObject({ provider_response: 'accepted', cost: 0.4, actual_cost: 0.4, msg_rate: 0, retry_count: 0, retry_block: 'NOT_FAILED', timeline: [] });
  });

  it('reads a communication written before attempts were kept as one with no attempts', async () => {
    const { insertedId } = await WaCommunicationModel.collection.insertOne({ provider: 'OPENWA', recipient_kind: 'INDIVIDUAL', destination: '9188', source: 'BOT', status: 'SENT', created_at: at(0), updated_at: at(0) });
    expect(await deliveryDetail('COMMUNICATION', String(insertedId))).toMatchObject({ timeline: [], retry_count: 0, delivery_status: 'SENT', recipient_name: '', campaign: '', template_name: '', event_key: '', message_id: '', media_url: '', text: '', failure_reason: '', initiated_by_id: '', initiated_by_name: '' });
  });
});

describe('deliveryDetail and deliveryByMessageId find nothing', () => {
  it('for an id that is not one, or a row that is gone, of any kind', async () => {
    expect(await deliveryDetail('MESSAGE', 'nope')).toBeNull();
    const gone = await Promise.all((['MESSAGE', 'RECIPIENT', 'COMMUNICATION'] as const).map((kind) => deliveryDetail(kind, String(new Types.ObjectId()))));
    expect(gone).toEqual([null, null, null]);
    expect(await deliveryByMessageId('  ')).toBeNull();
    expect(await deliveryByMessageId('nobody')).toBeNull();
  });
});

describe('deliveryByMessageId', () => {
  it('finds a message by AiSensy’s id or Meta’s, wherever it is kept', async () => {
    const message = await WaMessageLogModel.create({ event_key: 'E', entity_id: '1', destination: '9193', status: 'SENT', submitted_message_id: 'm-x', wamid: 'wamid.X' });
    const recipient = await WaCampaignRecipientModel.create({ campaign_id: 'x', slot: 's', destination: '9192', name: 'R', person_type: 'USER', person_id: new Types.ObjectId(), status: 'SENT', wamid: 'wamid.R' });
    const communication = await WaCommunicationModel.create({ provider: 'OPENWA', recipient_kind: 'INDIVIDUAL', destination: '9191', source: 'BOT', status: 'SENT', provider_message_id: 'ow-x' });
    expect((await deliveryByMessageId(' m-x '))?.id).toBe(String(message._id));
    expect((await deliveryByMessageId('wamid.X'))?.id).toBe(String(message._id));
    expect((await deliveryByMessageId('wamid.R'))?.id).toBe(String(recipient._id));
    expect((await deliveryByMessageId('ow-x'))?.id).toBe(String(communication._id));
  });
});
