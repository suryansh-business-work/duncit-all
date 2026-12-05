jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(() => Promise.resolve('')) }));

import mongoose, { Types } from 'mongoose';
import { WaCampaignModel, type WaCampaignDoc } from '@modules/crm/marketing/waCampaign.model';
import { WaCampaignRecipientModel, type WaCampaignRecipientDoc } from '@modules/crm/marketing/waCampaignRecipient.model';
import { WaMessageLogModel, type IWaMessageLog } from '../../../waMessageLog.model';
import { applyReceipt } from '../../delivery.apply';
import { MAX_DELIVERY_EVENTS } from '../../delivery.fields';
import type { DeliveryReceipt } from '../../delivery.receipt';

/**
 * One receipt written onto the message it names: once, never backwards, and
 * onto whichever kind of send carries its id.
 */

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);

const MINUTE = 60_000;
const NOW = new Date('2026-12-05T12:00:00Z');
const at = (minutes: number) => new Date(NOW.getTime() + minutes * MINUTE);
const CAMPAIGN = 'wa-apply-1';

const receipt = (over: Partial<DeliveryReceipt> = {}): DeliveryReceipt => ({
  message_id: 'm1',
  wamid: '',
  state: 'DELIVERED',
  provider_status: 'delivered',
  at: at(-5),
  failure_code: '',
  failure_reason: '',
  event_id: '',
  ...over,
});

let seq = 0;
const message = (over: Partial<IWaMessageLog> = {}) => {
  seq += 1;
  return WaMessageLogModel.create({
    event_key: 'POD_REMINDER',
    entity_id: `pod-${seq}`,
    destination: `91980000${String(seq).padStart(4, '0')}`,
    status: 'SENT',
    submitted_message_id: 'm1',
    created_at: at(-30),
    ...over,
  });
};
const messageNow = async (id: Types.ObjectId) => (await WaMessageLogModel.findById(id).lean<IWaMessageLog>()) as IWaMessageLog;

const recipient = (over: Partial<WaCampaignRecipientDoc> = {}) => {
  seq += 1;
  const destination = `91970000${String(seq).padStart(4, '0')}`;
  return WaCampaignRecipientModel.create({
    campaign_id: CAMPAIGN,
    slot: destination,
    destination,
    name: 'Ana',
    person_type: 'USER',
    person_id: new Types.ObjectId(),
    status: 'SENT',
    sent_at: at(-30),
    submitted_message_id: 'r1',
    cost: 1,
    ...over,
  });
};
const recipientNow = async (id: unknown) => (await WaCampaignRecipientModel.findById(id).lean<WaCampaignRecipientDoc>()) as WaCampaignRecipientDoc;
const campaignDoc = () =>
  WaCampaignModel.create({
    campaign_id: CAMPAIGN,
    name: 'Diwali',
    wa_campaign_name: 'diwali_offer',
    aisensy_campaign_id: 'as1',
    audience: 'ALL_USERS',
    status: 'SENT',
    engine: 2,
    started_at: at(-60),
    sent_count: 1,
    msg_rate: 1,
  });

describe('applyReceipt onto a message log row', () => {
  it('stamps the state, keeps the provider’s facts and an event, and says what changed', async () => {
    const row = await message();
    const result = await applyReceipt(receipt({ wamid: 'wamid.A', provider_status: 'delivered' }), { source: 'WEBHOOK', webhook_id: 'w1', now: NOW });
    expect(result).toEqual({ matched: 'MESSAGE', id: String(row._id), changed: true, state: 'DELIVERED' });
    const saved = await messageNow(row._id);
    expect(saved.delivered_at).toEqual(at(-5));
    expect(saved.wamid).toBe('wamid.A');
    expect(saved.provider_status).toBe('delivered');
    expect(saved.delivery_events).toEqual([{ state: 'DELIVERED', at: at(-5), source: 'WEBHOOK', detail: 'delivered', webhook_id: 'w1' }]);
  });

  it('finds the row by Meta’s id when AiSensy’s id is not the one on it', async () => {
    const row = await message({ submitted_message_id: 'other', wamid: 'wamid.B' });
    const result = await applyReceipt(receipt({ message_id: 'unknown', wamid: 'wamid.B', state: 'SENT', provider_status: 'sent' }), { source: 'RECONCILE', now: NOW });
    expect(result).toMatchObject({ matched: 'MESSAGE', id: String(row._id), changed: true, state: 'SENT' });
    const saved = await messageNow(row._id);
    expect(saved.wa_sent_at).toEqual(at(-5));
    expect(saved.delivery_events[0]).toMatchObject({ source: 'RECONCILE', webhook_id: '' });
  });

  it('writes a read as delivered too, at the same moment, and uses now when the receipt has no time', async () => {
    const row = await message();
    await applyReceipt(receipt({ state: 'READ', provider_status: 'read', at: null }), { source: 'WEBHOOK', now: NOW });
    const saved = await messageNow(row._id);
    expect(saved.read_at).toEqual(NOW);
    expect(saved.delivered_at).toEqual(NOW);
  });

  it('keeps an earlier delivered time when a reply arrives after it', async () => {
    const row = await message({ delivered_at: at(-20) });
    await applyReceipt(receipt({ state: 'REPLIED', provider_status: 'replied' }), { source: 'WEBHOOK', now: NOW });
    const saved = await messageNow(row._id);
    expect(saved.replied_at).toEqual(at(-5));
    expect(saved.delivered_at).toEqual(at(-20));
  });

  it('records a failure with its code and the provider’s words, cut to their limits', async () => {
    const row = await message();
    const words = 'x'.repeat(1200);
    const result = await applyReceipt(receipt({ state: 'FAILED', provider_status: 'failed', failure_code: '131026', failure_reason: words }), { source: 'WEBHOOK', now: NOW });
    expect(result.state).toBe('FAILED');
    const saved = await messageNow(row._id);
    expect(saved.failed_at).toEqual(at(-5));
    expect(saved.failure_code).toBe('131026');
    expect(saved.failure_reason).toHaveLength(1000);
    expect(saved.delivery_events[0].detail).toHaveLength(300);
    expect(saved.delivery_events[0].detail.startsWith('failed · 131026 · x')).toBe(true);
  });

  it('changes nothing for a repeat or a step backwards, and says the state it is still in', async () => {
    const row = await message({ read_at: at(-10), delivered_at: at(-12) });
    expect(await applyReceipt(receipt({ state: 'DELIVERED' }), { source: 'WEBHOOK', now: NOW })).toEqual({ matched: 'MESSAGE', id: String(row._id), changed: false, state: 'READ' });
    expect(await applyReceipt(receipt({ state: 'READ' }), { source: 'REPLAY', now: NOW })).toMatchObject({ changed: false, state: 'READ' });
    expect((await messageNow(row._id)).delivery_events).toEqual([]);
  });

  it('still keeps Meta’s id the first time it is heard, even on a receipt that changes nothing', async () => {
    const row = await message({ read_at: at(-10) });
    await applyReceipt(receipt({ state: 'DELIVERED', wamid: 'wamid.C' }), { source: 'WEBHOOK', now: NOW });
    expect((await messageNow(row._id)).wamid).toBe('wamid.C');
    await applyReceipt(receipt({ state: 'DELIVERED', wamid: 'wamid.D' }), { source: 'WEBHOOK', now: NOW });
    expect((await messageNow(row._id)).wamid).toBe('wamid.C');
  });

  it('lets only one of two racing receipts for the same state win', async () => {
    const row = await message();
    const results = await Promise.all([
      applyReceipt(receipt({ at: at(-5) }), { source: 'WEBHOOK', now: NOW }),
      applyReceipt(receipt({ at: at(-4) }), { source: 'RECONCILE', now: NOW }),
    ]);
    expect(results.filter((result) => result.changed)).toHaveLength(1);
    expect((await messageNow(row._id)).delivery_events).toHaveLength(1);
  });

  it('never moves a message AiSensy refused', async () => {
    await message({ status: 'FAILED', submitted_message_id: 'm1' });
    expect(await applyReceipt(receipt(), { source: 'WEBHOOK', now: NOW })).toMatchObject({ changed: false, state: 'REJECTED' });
  });

  it('writes a state that has no stamp of its own as a fact and an event only', async () => {
    const row = await message({ status: 'SENDING' });
    const result = await applyReceipt(receipt({ state: 'SUBMITTED', provider_status: 'submitted' }), { source: 'SUBMIT', now: NOW });
    expect(result).toMatchObject({ changed: true, state: 'SUBMITTED' });
    const saved = await messageNow(row._id);
    expect(saved.provider_status).toBe('submitted');
    expect(saved.delivery_events).toHaveLength(1);
  });

  it('keeps only the newest events', async () => {
    const old = Array.from({ length: MAX_DELIVERY_EVENTS }, (_, index) => ({ state: 'SENT', at: at(-100 + index), source: 'WEBHOOK', detail: `e${index}`, webhook_id: '' }));
    const row = await message({ delivery_events: old as IWaMessageLog['delivery_events'], wa_sent_at: at(-100) });
    await applyReceipt(receipt(), { source: 'WEBHOOK', now: NOW });
    const events = (await messageNow(row._id)).delivery_events;
    expect(events).toHaveLength(MAX_DELIVERY_EVENTS);
    expect(events[0].detail).toBe('e1');
    expect(events.at(-1)?.state).toBe('DELIVERED');
  });
});

describe('applyReceipt onto a campaign recipient', () => {
  it('records the outcome through the campaign, keeps the facts and an event, and refreshes the counts', async () => {
    await campaignDoc();
    const row = await recipient();
    const result = await applyReceipt(receipt({ message_id: 'r1', wamid: 'wamid.R' }), { source: 'WEBHOOK', webhook_id: 'w9', now: NOW });
    expect(result).toEqual({ matched: 'RECIPIENT', id: String(row._id), changed: true, state: 'DELIVERED' });
    const saved = await recipientNow(row._id);
    expect(saved.delivered_at).toEqual(at(-5));
    expect(saved).toMatchObject({ wamid: 'wamid.R', provider_status: 'delivered' });
    expect(saved.delivery_events).toEqual([{ state: 'DELIVERED', at: at(-5), source: 'WEBHOOK', detail: 'delivered', webhook_id: 'w9' }]);
    const campaign = (await WaCampaignModel.findOne({ campaign_id: CAMPAIGN }).lean<WaCampaignDoc>()) as WaCampaignDoc;
    expect(campaign.delivered_count).toBe(1);
  });

  it('passes a failure’s code and words to the outcome recorder', async () => {
    const row = await recipient();
    const result = await applyReceipt(receipt({ message_id: 'r1', state: 'FAILED', provider_status: 'failed', failure_code: '131049', failure_reason: 'Ecosystem limit' }), {
      source: 'RECONCILE',
      now: NOW,
    });
    expect(result).toMatchObject({ changed: true, state: 'FAILED' });
    expect(await recipientNow(row._id)).toMatchObject({ status: 'FAILED', failure_code: '131049', failure_reason: 'Ecosystem limit', reason: 'Ecosystem limit' });
  });

  it('stamps WhatsApp’s own sent and an expiry on the row itself, once', async () => {
    const sent = await recipient({ submitted_message_id: 'r-sent' });
    expect(await applyReceipt(receipt({ message_id: 'r-sent', state: 'SENT', provider_status: 'sent' }), { source: 'WEBHOOK', now: NOW })).toMatchObject({ changed: true, state: 'SENT' });
    expect((await recipientNow(sent._id)).wa_sent_at).toEqual(at(-5));
    const expired = await recipient({ submitted_message_id: 'r-exp' });
    expect(await applyReceipt(receipt({ message_id: 'r-exp', state: 'EXPIRED', provider_status: 'expired' }), { source: 'WEBHOOK', now: NOW })).toMatchObject({ changed: true, state: 'EXPIRED' });
    expect((await recipientNow(expired._id)).expired_at).toEqual(at(-5));
  });

  it('says nothing changed when the stamp was already written by someone else', async () => {
    const row = await recipient({ submitted_message_id: 'r-race' });
    // The row read before the other writer stamped it, as two receipts racing would.
    const lean = (await WaCampaignRecipientModel.findById(row._id).lean<WaCampaignRecipientDoc>()) as WaCampaignRecipientDoc;
    await WaCampaignRecipientModel.updateOne({ _id: row._id }, { $set: { wa_sent_at: at(-6) } });
    jest.spyOn(WaCampaignRecipientModel, 'findOne').mockReturnValueOnce({ lean: () => Promise.resolve(lean) } as never);
    jest.spyOn(WaMessageLogModel, 'findOne').mockReturnValueOnce({ lean: () => Promise.resolve(null) } as never);
    const result = await applyReceipt(receipt({ message_id: 'r-race', state: 'SENT' }), { source: 'WEBHOOK', now: NOW });
    expect(result).toMatchObject({ matched: 'RECIPIENT', changed: false, state: 'SUBMITTED' });
    expect((await recipientNow(row._id)).delivery_events).toEqual([]);
    jest.restoreAllMocks();
  });

  it('changes nothing on a recipient that cannot move', async () => {
    const row = await recipient({ submitted_message_id: 'r-read', read_at: at(-9), delivered_at: at(-10) });
    expect(await applyReceipt(receipt({ message_id: 'r-read' }), { source: 'WEBHOOK', now: NOW })).toEqual({ matched: 'RECIPIENT', id: String(row._id), changed: false, state: 'READ' });
  });

  it('prefers a message log row when both carry the id', async () => {
    const row = await message({ submitted_message_id: 'shared' });
    await recipient({ submitted_message_id: 'shared' });
    expect((await applyReceipt(receipt({ message_id: 'shared' }), { source: 'WEBHOOK', now: NOW })).id).toBe(String(row._id));
  });
});

describe('applyReceipt with nothing to write to', () => {
  it('says NONE when no send of ours carries the id', async () => {
    expect(await applyReceipt(receipt({ message_id: 'nobody', wamid: 'wamid.nobody' }), { source: 'WEBHOOK' })).toEqual({ matched: 'NONE', id: '', changed: false, state: null });
  });
});
