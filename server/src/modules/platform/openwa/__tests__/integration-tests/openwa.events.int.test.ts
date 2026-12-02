import { createHmac } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { WaConnectionModel } from '@modules/crm/whatsapp/whatsapp.model';
import { OpenWaEventModel } from '../../openwa.model';
import { forgetEventAccounts, listEvents, pruneEvents, storeEvent } from '../../openwa.events';
import { updateOpenWaSettings, webhookSecret } from '../../openwa.settings';
import { buildOpenWaRouter } from '../../openwa.webhook.router';
import { linkOpenWaAccount } from '../fakeOpenWa';

/** Events the gateway delivers to Duncit's webhook: signed, stored once, listed and pruned. */
const app = express().use('/openwa', buildOpenWaRouter());
const payload = {
  event: 'message.received',
  timestamp: '2026-11-20T10:00:00.000Z',
  sessionId: 's1',
  idempotencyKey: 'body-key',
  deliveryId: 'body-delivery',
  data: { messageId: 'true_m1', from: '919811112222@c.us', body: 'Hi', apiKey: 'leaked' },
};

async function deliver(body: unknown, headers: Record<string, string> = {}, sign = true) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  const signature = sign ? `sha256=${createHmac('sha256', await webhookSecret()).update(text).digest('hex')}` : null;
  let req = request(app).post('/openwa/webhook').set('content-type', 'application/json');
  if (signature) req = req.set('x-openwa-signature', signature);
  for (const [name, value] of Object.entries(headers)) req = req.set(name, value);
  return req.send(text);
}

beforeAll(() => OpenWaEventModel.createIndexes());
beforeEach(forgetEventAccounts);
afterEach(() => jest.restoreAllMocks());

describe('POST /openwa/webhook', () => {
  it('stores a signed delivery under the gateway’s keys, with its account, chat and message, credentials out', async () => {
    await linkOpenWaAccount();
    const res = await deliver(payload, { 'x-openwa-idempotency-key': 'header-key', 'x-openwa-delivery-id': 'header-delivery' });
    expect(res.status).toBe(200);
    const row = await OpenWaEventModel.findOne().lean();
    expect(row).toMatchObject({
      idempotency_key: 'header-key',
      delivery_id: 'header-delivery',
      event: 'message.received',
      session_id: 's1',
      account_id: 'default',
      chat_id: '919811112222@c.us',
      message_id: 'true_m1',
      occurred_at: new Date('2026-11-20T10:00:00.000Z'),
      deliveries: 1,
    });
    expect(JSON.parse(row?.data_json ?? '')).toEqual({ messageId: 'true_m1', from: '919811112222@c.us', body: 'Hi', apiKey: '[redacted]' });
  });

  it('refuses a delivery with no signature, a wrong one, or a body that is not JSON', async () => {
    expect((await deliver(payload, {}, false)).status).toBe(401);
    expect((await deliver(payload, { 'x-openwa-signature': 'sha256=00' })).status).toBe(401);
    const secret = await webhookSecret();
    const text = JSON.stringify(payload);
    const plain = await request(app)
      .post('/openwa/webhook')
      .set('content-type', 'text/plain')
      .set('x-openwa-signature', `sha256=${createHmac('sha256', secret).update(text).digest('hex')}`)
      .send(text);
    expect(plain.status).toBe(401);
    expect(await OpenWaEventModel.countDocuments()).toBe(0);
  });

  it('refuses a signed body that is not a delivery', async () => {
    expect((await deliver('{not json')).status).toBe(400);
    expect((await deliver({ event: 'message.received' })).status).toBe(400);
  });

  it('takes but does not keep deliveries while events are switched off', async () => {
    await updateOpenWaSettings({ events_enabled: false }, { id: 't', superAdmin: false });
    expect((await deliver(payload)).status).toBe(202);
    expect(await OpenWaEventModel.countDocuments()).toBe(0);
  });

  it('stores a repeated delivery once and counts it', async () => {
    expect((await deliver(payload)).status).toBe(200);
    expect((await deliver(payload)).status).toBe(200);
    expect(await OpenWaEventModel.find().lean()).toEqual([expect.objectContaining({ idempotency_key: 'body-key', delivery_id: 'body-delivery', deliveries: 2 })]);
  });

  it('answers 500 when it cannot store, so the gateway retries', async () => {
    jest.spyOn(OpenWaEventModel, 'create').mockRejectedValueOnce(new Error('disk full') as never);
    expect((await deliver(payload)).status).toBe(500);
  });
});

describe('storeEvent', () => {
  it('builds a key from the delivery, else the time, when the gateway sends none', async () => {
    expect(await storeEvent({ event: 'session.status', sessionId: 's9', deliveryId: 'd1' }, null, null)).toBe(true);
    expect(await storeEvent({ event: 'session.status', sessionId: 's9', timestamp: '2026-11-20T10:00:00Z' }, null, null)).toBe(true);
    const keys = (await OpenWaEventModel.find().sort({ _id: 1 }).lean()).map((row) => [row.idempotency_key, row.delivery_id, row.account_id, row.chat_id, row.data_json]);
    expect(keys).toEqual([
      ['s9:session.status:d1', 'd1', null, null, '{}'],
      ['s9:session.status:2026-11-20T10:00:00Z', '', null, null, '{}'],
    ]);
  });

  it('dates an event it cannot read the time of by its arrival', async () => {
    const before = new Date();
    await storeEvent({ event: 'session.qr', sessionId: 's9', timestamp: 'yesterday' }, null, null);
    const row = await OpenWaEventModel.findOne().lean();
    expect(row?.idempotency_key).toBe('s9:session.qr:yesterday');
    expect(row?.occurred_at.getTime()).toBeGreaterThanOrEqual(before.getTime());
  });

  it('keys an event with no key, delivery or time by the moment it arrived', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(1_790_000_000_000);
    await storeEvent({ event: 'session.qr', sessionId: 's8' }, null, null);
    expect((await OpenWaEventModel.findOne().lean())?.idempotency_key).toBe('s8:session.qr:1790000000000');
  });

  it('answers false for a repeat', async () => {
    await storeEvent(payload, 'k1', null);
    expect(await storeEvent(payload, 'k1', null)).toBe(false);
  });

  it('remembers which session is which account for a minute, then looks again', async () => {
    await WaConnectionModel.collection.insertOne({ key: 'orphan', session_id: null });
    expect(await storeEvent({ event: 'session.status', sessionId: 's1' }, 'a', null)).toBe(true);
    await linkOpenWaAccount();
    await storeEvent({ event: 'session.status', sessionId: 's1' }, 'b', null);
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 61_000);
    await storeEvent({ event: 'session.status', sessionId: 's1' }, 'c', null);
    const accounts = (await OpenWaEventModel.find().sort({ idempotency_key: 1 }).lean()).map((row) => row.account_id);
    expect(accounts).toEqual([null, null, 'default']);
  });
});

describe('listEvents', () => {
  const at = (minute: number) => new Date(Date.UTC(2026, 10, 20, 10, minute));
  beforeEach(async () => {
    await OpenWaEventModel.create([
      { idempotency_key: 'a', event: 'message.ack', session_id: 's1', account_id: 'default', chat_id: 'c1', message_id: 'm1', occurred_at: at(1), received_at: at(1) },
      { idempotency_key: 'b', event: 'message.reaction', session_id: 's1', account_id: 'second', chat_id: 'c2', message_id: 'm2', occurred_at: at(2), received_at: at(2) },
      { idempotency_key: 'c', event: 'group.join', session_id: 's1', account_id: 'default', chat_id: 'c1', occurred_at: at(3), received_at: at(3) },
    ]);
  });

  it('lists the newest first, with the last arrival', async () => {
    const page = await listEvents({});
    expect(page).toMatchObject({ total: 3, page: 1, page_size: 50, last_received_at: at(3).toISOString() });
    expect(page.items.map((item) => item.idempotency_key)).toEqual(['c', 'b', 'a']);
    expect(page.items[2]).toEqual({
      id: expect.any(String),
      event: 'message.ack',
      account_id: 'default',
      chat_id: 'c1',
      message_id: 'm1',
      occurred_at: at(1).toISOString(),
      received_at: at(1).toISOString(),
      deliveries: 1,
      idempotency_key: 'a',
      data_json: '{}',
    });
  });

  it('filters by event, family, account, chat, message and arrival', async () => {
    const keys = async (filter: Parameters<typeof listEvents>[0]) => (await listEvents(filter)).items.map((item) => item.idempotency_key);
    expect(await keys({ event: 'message.ack' })).toEqual(['a']);
    expect(await keys({ event: 'message.*' })).toEqual(['b', 'a']);
    expect(await keys({ event: 'nonsense' })).toEqual([]);
    expect(await keys({ account_id: 'default', chat_id: 'c1' })).toEqual(['c', 'a']);
    expect(await keys({ message_id: 'm2' })).toEqual(['b']);
    expect(await keys({ since: at(2).toISOString(), until: at(3).toISOString() })).toEqual(['b']);
    expect(await keys({ event: null, account_id: '', since: null })).toEqual(['c', 'b', 'a']);
  });

  it('pages, holding the page size between one and a hundred', async () => {
    expect((await listEvents({}, 2, 1)).items.map((item) => item.idempotency_key)).toEqual(['b']);
    expect(await listEvents({}, 0, 500)).toMatchObject({ page: 1, page_size: 100 });
    expect(await listEvents({}, 1.9, 0)).toMatchObject({ page: 1, page_size: 1 });
  });

  it('fills what an old row leaves out', async () => {
    await OpenWaEventModel.collection.insertOne({ idempotency_key: 'old', event: 'call.missed', session_id: 's1', occurred_at: at(9), received_at: at(9) });
    expect((await listEvents({})).items[0]).toMatchObject({ idempotency_key: 'old', account_id: null, chat_id: null, message_id: null, deliveries: 1, data_json: '{}' });
  });

  it('has no last arrival when nothing arrived', async () => {
    await OpenWaEventModel.deleteMany({});
    expect(await listEvents({})).toMatchObject({ total: 0, items: [], last_received_at: null });
  });
});

describe('pruneEvents', () => {
  it('drops events past the retention and says how many', async () => {
    const now = new Date('2026-12-01T00:00:00Z');
    await OpenWaEventModel.create([
      { idempotency_key: 'old', event: 'message.ack', session_id: 's1', occurred_at: now, received_at: new Date('2026-10-01T00:00:00Z') },
      { idempotency_key: 'new', event: 'message.ack', session_id: 's1', occurred_at: now, received_at: new Date('2026-11-25T00:00:00Z') },
    ]);
    expect(await pruneEvents(30, now)).toBe(1);
    expect((await OpenWaEventModel.find().lean()).map((row) => row.idempotency_key)).toEqual(['new']);
  });

  it('counts none when the database does not say', async () => {
    jest.spyOn(OpenWaEventModel, 'deleteMany').mockResolvedValueOnce({ acknowledged: false } as never);
    expect(await pruneEvents(30)).toBe(0);
  });
});
