jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));
jest.mock('@modules/platform/aisensy/aisensy.project', () => ({
  ...jest.requireActual('@modules/platform/aisensy/aisensy.project'),
  isProjectApiConfigured: jest.fn(),
  listCampaigns: jest.fn(),
  listTemplates: jest.fn(),
}));
jest.mock('@modules/platform/aisensy/aisensy.insights', () => ({
  ...jest.requireActual('@modules/platform/aisensy/aisensy.insights'),
  campaignOutcome: jest.fn(),
  campaignBill: jest.fn(),
}));

import mongoose, { Types } from 'mongoose';
import express from 'express';
import request from 'supertest';
import { campaignBill, campaignOutcome, type AisensyContactOutcome, type AisensyOutcome } from '@modules/platform/aisensy/aisensy.insights';
import { isProjectApiConfigured, listCampaigns, listTemplates } from '@modules/platform/aisensy/aisensy.project';
import { WaPreferenceEventModel } from '@modules/platform/whatsapp/waPreference.model';
import { WaCampaignModel, type WaCampaignDoc } from '../../../waCampaign.model';
import { WaCampaignRecipientModel, type WaCampaignRecipientDoc } from '../../../waCampaignRecipient.model';
import { buildCampaignTrackingRouter } from '../../../tracking.router';
import { UNDELIVERED, parseReceipt, recordOutcome, refreshOutcomes, syncCampaign, syncOutcomes, takeReceipt } from '../../whatsapp/whatsapp.outcomes';
import { LinkCodeModel, codeFor } from '../../whatsapp/whatsapp.links';
import { CRAWLER, PHONE, ago, events } from '../helpers';
import { aisensyCampaign, aisensyTemplate, bill } from '../whatsappHelpers';

/**
 * What happened to a WhatsApp message after AiSensy took it, whichever way it
 * was heard: asked of AiSensy, posted by it, or the person's own address
 * followed. A thing is only ever recorded once.
 */

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);
beforeEach(() => {
  jest.mocked(isProjectApiConfigured).mockResolvedValue(true);
  jest.mocked(campaignOutcome).mockReset().mockResolvedValue([]);
  jest.mocked(campaignBill).mockReset().mockResolvedValue(bill());
  jest.mocked(listCampaigns).mockReset().mockResolvedValue([aisensyCampaign()]);
  jest.mocked(listTemplates).mockReset().mockResolvedValue([aisensyTemplate()]);
});

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const CAMPAIGN = 'wa-campaign-1';

const campaignDoc = (over: Record<string, unknown> = {}) =>
  WaCampaignModel.create({
    campaign_id: CAMPAIGN,
    name: 'Diwali',
    wa_campaign_name: 'diwali_offer',
    aisensy_campaign_id: 'as1',
    audience: 'ALL_USERS',
    status: 'SENT',
    engine: 2,
    started_at: ago(30 * MINUTE),
    sent_count: 1,
    template_category: 'MARKETING',
    msg_rate: 1,
    tracked_links: [{ url: 'https://duncit.com/diwali', kind: 'TEXT' }],
    utm: { source: 'whatsapp', medium: 'campaign', campaign: 'diwali-x' },
    ...over,
  });

let seq = 0;
const recipient = (over: Partial<WaCampaignRecipientDoc> = {}) => {
  seq += 1;
  const destination = `9198765${String(seq).padStart(5, '0')}`;
  return WaCampaignRecipientModel.create({
    campaign_id: CAMPAIGN,
    slot: destination,
    destination,
    name: 'Ana',
    person_type: 'USER',
    person_id: new Types.ObjectId(),
    status: 'SENT',
    sent_at: ago(20 * MINUTE),
    submitted_message_id: `msg-${seq}`,
    cost: 1,
    ...over,
  });
};

const rowNow = async (row: { _id: Types.ObjectId }) => (await WaCampaignRecipientModel.findById(row._id).lean<WaCampaignRecipientDoc>()) as WaCampaignRecipientDoc;
const now = async () => (await WaCampaignModel.findOne({ campaign_id: CAMPAIGN }).lean<WaCampaignDoc>()) as WaCampaignDoc;
const heard = (by: Partial<Record<AisensyOutcome, Partial<AisensyContactOutcome>[]>>) =>
  jest.mocked(campaignOutcome).mockImplementation((_id, outcome) => Promise.resolve((by[outcome] ?? []).map((one) => ({ number: '', sent_at: null, delivered_at: null, read_at: null, failed_at: null, failure_code: '', failure_reason: '', ...one }))));

describe('asked of AiSensy', () => {
  it('who it was delivered to, read by, answered by and followed by, with the times AiSensy has', async () => {
    const doc = await campaignDoc();
    const [a, b, c] = [await recipient(), await recipient(), await recipient()];
    const delivered_at = ago(18 * MINUTE);
    const read_at = ago(10 * MINUTE);
    heard({
      DELIVERED: [{ number: a.destination, delivered_at }, { number: '910000000000' }],
      READ: [{ number: b.destination, read_at }],
      REPLIED: [{ number: a.destination }],
      CLICKED: [{ number: c.destination }],
    });
    const at = new Date();
    await syncCampaign(doc, at);
    expect(await rowNow(a)).toMatchObject({ delivered_at, replied_at: at, read_at: null });
    // Read, so it was delivered, whether or not that was heard.
    expect(await rowNow(b)).toMatchObject({ delivered_at: read_at, read_at });
    expect(await rowNow(c)).toMatchObject({ delivered_at: at, clicked_at: at });
    expect(await now()).toMatchObject({ delivered_count: 3, read_count: 1, replied_count: 1, unique_click_count: 1, sent_count: 3, synced_at: at, sync_error: '' });
    expect((await events(CAMPAIGN)).map((event) => [event.kind, event.source, event.channel]).sort()).toEqual([
      ['CLICKED', 'AISENSY', 'WHATSAPP'],
      ['DELIVERED', 'AISENSY', 'WHATSAPP'],
      ['OPENED', 'AISENSY', 'WHATSAPP'],
      ['REPLIED', 'AISENSY', 'WHATSAPP'],
    ]);
    // Asked again, nothing is recorded twice.
    await syncCampaign(doc);
    expect(await events(CAMPAIGN)).toHaveLength(4);
  });

  it('delivered or read with no time of its own is now', async () => {
    const doc = await campaignDoc();
    const row = await recipient();
    heard({ DELIVERED: [{ number: row.destination }], READ: [{ number: row.destination }] });
    const at = new Date();
    await syncCampaign(doc, at);
    expect(await rowNow(row)).toMatchObject({ delivered_at: at, read_at: at });
  });

  it('one WhatsApp could not deliver is failed and costs nothing; one it did is never failed', async () => {
    const doc = await campaignDoc();
    const [lost, got] = [await recipient(), await recipient({ delivered_at: ago(MINUTE) })];
    heard({ FAILED: [{ number: lost.destination }, { number: got.destination }] });
    await syncCampaign(doc);
    expect(await rowNow(lost)).toMatchObject({ status: 'FAILED', reason: UNDELIVERED, cost: 0, failed_at: expect.any(Date), failure_code: '', failure_reason: '' });
    expect(await rowNow(got)).toMatchObject({ status: 'SENT', cost: 1, failed_at: null });
    expect(await now()).toMatchObject({ sent_count: 1, failed_count: 1 });
  });

  it('a failure AiSensy explains keeps AiSensy’s own words, never a sentence made up here', async () => {
    const doc = await campaignDoc();
    const row = await recipient();
    heard({ FAILED: [{ number: row.destination, failure_reason: 'Message undeliverable' }] });
    const at = new Date();
    await syncCampaign(doc, at);
    expect(await rowNow(row)).toMatchObject({ status: 'FAILED', reason: 'Message undeliverable', failure_reason: 'Message undeliverable', failed_at: at, cost: 0 });
  });

  it('a failure carries the provider’s code, and a long reason is cut to fit each field', async () => {
    await campaignDoc();
    const row = await recipient();
    const reason = 'x'.repeat(1_200);
    const at = new Date();
    expect(await recordOutcome(row.toObject() as WaCampaignRecipientDoc, 'FAILED', at, { code: '131026', reason })).toBe(true);
    const stored = await rowNow(row);
    expect(stored).toMatchObject({ status: 'FAILED', failure_code: '131026', failed_at: at });
    expect(stored.reason).toHaveLength(500);
    expect(stored.failure_reason).toHaveLength(1_000);
    // Heard again, it changes nothing: the row is no longer SENT.
    expect(await recordOutcome(row.toObject() as WaCampaignRecipientDoc, 'FAILED', new Date(), { code: '1', reason: 'other' })).toBe(false);
  });

  it('a failure is kept with WhatsApp’s code, its words and when it was, and one recorded without a reason takes it once', async () => {
    const doc = await campaignDoc();
    const failed_at = ago(19 * MINUTE);
    const reason = 'Not delivered to maintain healthy ecosystem engagement';
    const fresh = await recipient();
    const blank = await recipient({ status: 'FAILED', reason: UNDELIVERED, failed_at: ago(MINUTE) });
    const told = await recipient({ status: 'FAILED', reason: 'Not on WhatsApp', failed_at: ago(MINUTE) });
    const quiet = await recipient({ status: 'FAILED', reason: UNDELIVERED, failed_at: ago(MINUTE) });
    heard({
      FAILED: [...[fresh, blank, told].map(({ destination }) => ({ number: destination, failed_at, failure_code: '131049', failure_reason: reason })), { number: quiet.destination }],
      // Refused by WhatsApp: nothing else heard of its number is about this message.
      READ: [{ number: blank.destination }],
    });
    await syncCampaign(doc);
    const explained = { status: 'FAILED', reason, failure_reason: reason, failure_code: '131049', failed_at, cost: 0 };
    expect(await rowNow(fresh)).toMatchObject(explained);
    expect(await rowNow(blank)).toMatchObject({ ...explained, read_at: null });
    expect(await rowNow(told)).toMatchObject({ reason: 'Not on WhatsApp', failure_code: '' });
    expect(await rowNow(quiet)).toMatchObject({ reason: UNDELIVERED, failure_code: '' });
  });

  it('a failure from before this message left was another message’s', async () => {
    const doc = await campaignDoc();
    const [row, same] = [await recipient(), await recipient()];
    heard({ FAILED: [{ number: row.destination, failed_at: ago(26 * MINUTE), failure_reason: 'x' }, { number: same.destination, failed_at: ago(24 * MINUTE), failure_reason: 'x' }] });
    await syncCampaign(doc);
    expect((await rowNow(row)).status).toBe('SENT');
    expect((await rowNow(same)).status).toBe('FAILED');
  });

  it('a figure belongs to the message sent nearest to when AiSensy says it was', async () => {
    const doc = await campaignDoc();
    const row = await recipient();
    const other = await recipient({ sent_at: null });
    heard({ READ: [{ number: row.destination, sent_at: ago(5 * 60 * MINUTE) }, { number: other.destination, sent_at: ago(5 * 60 * MINUTE) }] });
    await syncCampaign(doc);
    expect((await rowNow(row)).read_at).toBeNull();
    expect((await rowNow(other)).read_at).not.toBeNull();
    heard({ READ: [{ number: row.destination, sent_at: ago(21 * MINUTE) }] });
    await syncCampaign(doc);
    expect((await rowNow(row)).read_at).not.toBeNull();
  });

  it('an answer it cannot give is kept as why, and what was heard before it is kept too', async () => {
    const doc = await campaignDoc();
    const row = await recipient();
    jest.mocked(campaignOutcome).mockImplementation(async (_id, outcome) => {
      if (outcome === 'DELIVERED') return [{ number: row.destination, sent_at: null, delivered_at: null, read_at: null, failed_at: null, failure_code: '', failure_reason: '' }];
      throw new Error('HTTP 500');
    });
    await syncCampaign(doc);
    expect(await now()).toMatchObject({ delivered_count: 1, sync_error: 'HTTP 500', synced_at: expect.any(Date) });
    jest.mocked(campaignOutcome).mockRejectedValue('nothing');
    await syncCampaign(doc);
    expect((await now()).sync_error).toBe('AiSensy did not answer');
  });

  it('a campaign with no id at AiSensy, or no start, still hears of whoever left', async () => {
    const doc = await campaignDoc({ aisensy_campaign_id: '', started_at: null });
    await recipient();
    await syncCampaign(doc);
    expect(campaignOutcome).not.toHaveBeenCalled();
    expect(await now()).toMatchObject({ sync_error: '', synced_at: expect.any(Date) });
  });

  it('a number nobody was written to has nothing to count', async () => {
    await campaignDoc();
    await refreshOutcomes(CAMPAIGN);
    expect(await now()).toMatchObject({ delivered_count: 0, sent_count: 0 });
  });

  it('an older row, which says nothing of who they were, is stamped with no event', async () => {
    await campaignDoc();
    const row = await recipient({ person_type: null, person_id: null });
    expect(await recordOutcome(row.toObject() as WaCampaignRecipientDoc, 'DELIVERED', new Date())).toBe(true);
    expect(await events(CAMPAIGN)).toMatchObject([{ kind: 'DELIVERED', recipient_id: null }]);
  });
});

describe('what AiSensy billed', () => {
  it('is what each delivered message cost by the country it went to, the longest code deciding; an undelivered one costs nothing', async () => {
    const doc = await campaignDoc({ started_at: ago(3 * DAY) });
    const at = { sent_at: ago(3 * DAY), delivered_at: ago(3 * DAY) };
    const [india, uk, barbados, usa, unbilled] = [
      await recipient(at),
      await recipient({ ...at, destination: '447700900001' }),
      await recipient({ ...at, destination: '12465550001' }),
      await recipient({ ...at, destination: '12125550001' }),
      await recipient({ ...at, destination: '4915550001' }),
    ];
    const waiting = await recipient({ sent_at: ago(3 * DAY) });
    const refused = await recipient({ ...at, status: 'FAILED', cost: 0 });
    jest.mocked(campaignBill).mockResolvedValue(
      bill({ code: '1246', messages: 1, credit: 7 }, { code: '91', messages: 91, credit: 99.19 }, { code: '1', messages: 2, credit: 5 }, { code: '44', messages: 1, credit: 5.87245 })
    );
    const asked = new Date();
    await syncCampaign(doc, asked);
    const costs = await Promise.all([india, uk, barbados, usa, unbilled, waiting, refused].map(async (row) => (await rowNow(row)).cost));
    expect(costs).toEqual([expect.closeTo(1.09, 6), 5.87245, 7, 2.5, 1, 0, 0]);
    const stored = await now();
    expect(stored).toMatchObject({ billed_messages: 5, billed_at: asked, sync_error: '' });
    expect(stored.billed_cost).toBeCloseTo(17.46245, 5);
    expect(campaignBill).toHaveBeenCalledWith('as1', new Date((doc.started_at as Date).getTime() - DAY), asked);
  });

  it('is read for ten days after it started, and one that says nothing changes no earlier bill', async () => {
    const doc = await campaignDoc({ started_at: ago(30 * DAY), billed_cost: 12.5, billed_messages: 10 });
    const row = await recipient({ sent_at: ago(30 * DAY), delivered_at: ago(30 * DAY), cost: 1.25 });
    const asked = new Date();
    await syncCampaign(doc, asked);
    expect(campaignBill).toHaveBeenCalledWith('as1', expect.any(Date), new Date((doc.started_at as Date).getTime() + 10 * DAY));
    expect(await now()).toMatchObject({ billed_cost: 12.5, billed_messages: 10, billed_at: asked });
    expect((await rowNow(row)).cost).toBe(1.25);
  });

  it('is nothing for this campaign when only another one on the same AiSensy campaign was delivered', async () => {
    const doc = await campaignDoc({ started_at: null });
    await recipient();
    jest.mocked(campaignBill).mockResolvedValue(bill({ code: '91', messages: 4, credit: 4.36 }));
    await syncCampaign(doc);
    expect(await now()).toMatchObject({ billed_cost: 0, billed_messages: 0, billed_at: expect.any(Date) });
  });

  it('teaches a campaign its template’s kind and rate when AiSensy could not say at launch', async () => {
    const unknown = { template_category: '', template_name: '', msg_rate: 0 };
    const doc = await campaignDoc(unknown);
    const row = await recipient({ delivered_at: ago(MINUTE), destination: '4915550002', cost: 0 });
    jest.mocked(campaignBill).mockResolvedValue(bill({ code: '91', messages: 1, credit: 1.09 }));
    await syncCampaign(doc);
    expect(await now()).toMatchObject({ template_category: 'MARKETING', template_name: 'diwali_tpl', msg_rate: 1.09, billed_cost: 1.09 });
    expect((await rowNow(row)).cost).toBe(1.09);
    jest.mocked(listTemplates).mockResolvedValue([]);
    await syncCampaign(await campaignDoc({ ...unknown, campaign_id: 'still-unknown' }));
    expect(await WaCampaignModel.findOne({ campaign_id: 'still-unknown' }).lean()).toMatchObject(unknown);
  });

  it('that cannot be read is kept as why, and asked for again', async () => {
    const doc = await campaignDoc();
    jest.mocked(campaignBill).mockRejectedValue(new Error('HTTP 502'));
    await syncCampaign(doc);
    expect(await now()).toMatchObject({ sync_error: 'HTTP 502', billed_at: null, billed_cost: null });
  });
});

describe('whoever asked to stop', () => {
  const stop = (destination: string, created_at: Date, over = {}) =>
    WaPreferenceEventModel.collection.insertOne({ destination, category: 'marketing', enabled: false, created_at, ...over } as never);

  it('soon after the message left because of it, once', async () => {
    const doc = await campaignDoc({ started_at: ago(4 * DAY) });
    const early = await recipient({ sent_at: ago(4 * DAY) });
    const soon = await recipient({ sent_at: ago(4 * DAY) });
    const before = await recipient({ sent_at: ago(DAY) });
    const unsent = await recipient({ sent_at: null });
    const nameless = await recipient({ sent_at: ago(4 * DAY), person_type: null });
    const at = ago(3 * DAY);
    await stop(soon.destination, at);
    await stop(early.destination, ago(MINUTE));
    await stop(before.destination, ago(2 * DAY));
    await stop(unsent.destination, at);
    await stop(nameless.destination, at);
    await stop(soon.destination, ago(2 * DAY), { enabled: true });
    await syncCampaign(doc);
    await syncCampaign(doc);
    expect((await rowNow(soon)).unsubscribed_at).toEqual(at);
    expect((await rowNow(nameless)).unsubscribed_at).toEqual(at);
    for (const row of [early, before, unsent]) expect((await rowNow(row)).unsubscribed_at).toBeNull();
    expect(await now()).toMatchObject({ unsubscribe_count: 2 });
    expect((await events(CAMPAIGN)).map((event) => [event.kind, event.source, String(event.recipient_id)])).toEqual([['UNSUBSCRIBED', 'PAGE', String(soon._id)]]);
  });
});

describe('when it is asked', () => {
  it('every few minutes on the first day, hourly after it, and once it is old only until its bill is known', async () => {
    const young = (campaign_id: string, synced_at: Date | null) => campaignDoc({ campaign_id, started_at: ago(2 * 60 * MINUTE), synced_at });
    const old = (campaign_id: string, synced_at: Date | null, started_at = ago(3 * DAY)) => campaignDoc({ campaign_id, started_at, synced_at });
    await young('young-new', null);
    await young('young-due', ago(6 * MINUTE));
    await young('young-just', ago(MINUTE));
    await old('old-due', ago(61 * MINUTE));
    await old('old-just', ago(6 * MINUTE));
    await old('old-never', null);
    await old('unbilled', null, ago(11 * DAY));
    await old('unbilled-just', ago(6 * MINUTE), ago(11 * DAY));
    await old('ancient', null, ago(91 * DAY));
    await campaignDoc({ campaign_id: 'billed', started_at: ago(11 * DAY), billed_at: ago(DAY) });
    await campaignDoc({ campaign_id: 'no-id', started_at: ago(11 * DAY), aisensy_campaign_id: '' });
    await campaignDoc({ campaign_id: 'nobody', sent_count: 0 });
    await campaignDoc({ campaign_id: 'older-engine', engine: null });
    expect(await syncOutcomes()).toBe(5);
    const asked = await WaCampaignModel.find({ synced_at: { $gte: ago(MINUTE / 2) } }).sort({ campaign_id: 1 }).lean<WaCampaignDoc[]>();
    expect(asked.map((doc) => doc.campaign_id)).toEqual(['old-due', 'old-never', 'unbilled', 'young-due', 'young-new']);
    expect(await syncOutcomes()).toBe(0);
  });

  it('not at all with no key, and one that breaks holds up no other', async () => {
    await campaignDoc({ campaign_id: 'a' });
    await campaignDoc({ campaign_id: 'b' });
    jest.mocked(isProjectApiConfigured).mockResolvedValueOnce(false);
    expect(await syncOutcomes()).toBe(0);
    const find = jest.spyOn(WaCampaignRecipientModel, 'find').mockImplementationOnce(() => {
      throw new Error('no database');
    });
    expect(await syncOutcomes()).toBe(2);
    find.mockRestore();
    expect(await WaCampaignModel.countDocuments({ synced_at: { $ne: null } })).toBe(1);
  });
});

describe('a receipt AiSensy posts by itself', () => {
  it.each([
    [
      { status: 'delivered', messageId: 'm1', delivered_at: '2026-11-30T10:00:00Z' },
      { message_id: 'm1', state: 'DELIVERED', outcome: 'DELIVERED', at: new Date('2026-11-30T10:00:00Z') },
    ],
    [
      { data: { message: { message_status: 'READ', submitted_message_id: 'm2', readAt: '2026-11-30T10:00:00Z' } } },
      { message_id: 'm2', state: 'READ', outcome: 'READ', at: new Date('2026-11-30T10:00:00Z') },
    ],
    [{ topic: 'message.status.updated', data: { messageStatus: 'undelivered', message_id: 'm3' } }, { message_id: 'm3', state: 'FAILED', outcome: 'FAILED', at: null }],
    [{ status: 'FAILED', submittedMessageId: 'm4', delivered_at: 'whenever' }, { message_id: 'm4', state: 'FAILED', outcome: 'FAILED', at: null }],
    [{ status: 'REPLIED', messageId: 'm7' }, { message_id: 'm7', state: 'REPLIED', outcome: 'REPLIED' }],
    // WhatsApp's own "sent" is a receipt too, but no campaign outcome.
    [{ status: 'SENT', messageId: 'm5' }, { message_id: 'm5', state: 'SENT', outcome: null }],
    [{ a: { b: { c: { d: { status: 'READ', messageId: 'deep' } } } } }, { message_id: 'deep', state: 'READ', outcome: 'READ' }],
    [{ list: [{ status: 'READ', messageId: 'm6' }] }, { message_id: 'm6', state: 'READ', outcome: 'READ' }],
    [{ status: 'READ' }, null],
    ['READ', null],
    [null, null],
  ])('%j', (body, receipt) => {
    expect(parseReceipt(body)).toEqual(receipt && expect.objectContaining(receipt));
  });

  const receiptFor = (message_id: string, state: 'DELIVERED' | 'READ', at: Date | null) => ({
    message_id,
    wamid: '',
    state,
    provider_status: state,
    at,
    failure_code: '',
    failure_reason: '',
    event_id: '',
  });

  it('is taken once, and only for a message one of our sends carries', async () => {
    await campaignDoc();
    const row = await recipient();
    const receipt = receiptFor(row.submitted_message_id, 'READ', ago(MINUTE));
    expect(await takeReceipt(receipt, 'hook-1')).toBe(true);
    const stored = await rowNow(row);
    expect(stored).toMatchObject({ read_at: receipt.at, delivered_at: receipt.at, provider_status: 'READ' });
    expect(stored.delivery_events).toEqual([expect.objectContaining({ state: 'READ', source: 'WEBHOOK', webhook_id: 'hook-1' })]);
    expect(await now()).toMatchObject({ read_count: 1 });
    expect(await takeReceipt(receipt)).toBe(true);
    expect(await events(CAMPAIGN)).toHaveLength(1);
    expect(await takeReceipt({ ...receipt, message_id: 'somebody-else' })).toBe(false);
  });

  it('a receipt that says no time of its own is stamped when it is taken', async () => {
    await campaignDoc();
    const other = await recipient();
    const before = Date.now();
    await takeReceipt(receiptFor(other.submitted_message_id, 'DELIVERED', null));
    const stamped = (await rowNow(other)).delivered_at as Date;
    expect(stamped.getTime()).toBeGreaterThanOrEqual(before);
    expect(stamped.getTime()).toBeLessThanOrEqual(Date.now());
  });
});

describe('a person’s own address', () => {
  const follow = (code: string, agent = PHONE) => request(express().use('/t', buildCampaignTrackingRouter())).get(`/t/w/${code}`).set('user-agent', agent);

  it('goes where the campaign said with its tags, counted for them, the link and the campaign, and proves it was read', async () => {
    await campaignDoc();
    const row = await recipient();
    const code = await codeFor(CAMPAIGN, row._id, 0, 'https://duncit.com/diwali');
    expect(await codeFor(CAMPAIGN, row._id, 0, 'https://duncit.com/diwali')).toBe(code);
    const answer = await follow(code);
    expect([answer.status, answer.headers.location]).toEqual([302, 'https://duncit.com/diwali?utm_source=whatsapp&utm_medium=campaign&utm_campaign=diwali-x']);
    await follow(code);
    expect(await rowNow(row)).toMatchObject({ delivered_at: expect.any(Date), read_at: expect.any(Date), clicked_at: expect.any(Date), last_clicked_at: expect.any(Date), click_count: 2 });
    const doc = await now();
    expect(doc).toMatchObject({ click_count: 2, unique_click_count: 1, read_count: 1 });
    expect(doc.tracked_links[0].click_count).toBe(2);
    expect((await events(CAMPAIGN)).map(({ kind, source, link_index, url, device_type, machine }) => ({ kind, source, link_index, url, device_type, machine }))).toEqual(
      Array.from({ length: 2 }, () => ({ kind: 'CLICKED', source: 'LINK', link_index: 0, url: 'https://duncit.com/diwali', device_type: 'MOBILE', machine: false }))
    );
  });

  it('read by WhatsApp itself to draw a preview is kept and never counted', async () => {
    await campaignDoc();
    const row = await recipient();
    const code = await codeFor(CAMPAIGN, row._id, 0, 'https://duncit.com/diwali');
    expect((await follow(code, CRAWLER)).status).toBe(302);
    expect(await rowNow(row)).toMatchObject({ clicked_at: null, read_at: null });
    expect(await events(CAMPAIGN)).toMatchObject([{ machine: true }]);
  });

  it('of somebody whose row or campaign is gone still goes where it says, and one that is nobody’s goes nowhere', async () => {
    const gone = await codeFor(CAMPAIGN, new Types.ObjectId(), 0, 'https://duncit.com/diwali');
    expect((await follow(gone)).headers.location).toBe('https://duncit.com/diwali');
    const older = await recipient({ person_type: null });
    expect((await follow(await codeFor(CAMPAIGN, older._id, 0, 'https://duncit.com/a'))).status).toBe(302);
    expect(await events(CAMPAIGN)).toEqual([]);
    const answer = await follow('nothing');
    expect([answer.status, answer.text]).toEqual([404, 'This link has expired.']);
    expect(await LinkCodeModel.countDocuments()).toBe(2);
  });
});
