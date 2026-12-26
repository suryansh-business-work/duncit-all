import express from 'express';
import request from 'supertest';
import { logs } from '@observability/log';
import { routeOpenWaEvent } from '@modules/ai/automation/bot/bot.openwa';
import { startOnWhatsapp } from '@modules/ai/workflow/services/events.service';
import { accountForSession, parsePayload, storeEvent, validSignature } from '../../openwa.events';
import { getOpenWaSettings, webhookSecret } from '../../openwa.settings';
import { buildOpenWaRouter } from '../../openwa.webhook.router';

jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn(), info: jest.fn() } } }));
jest.mock('@modules/ai/automation/bot/bot.openwa', () => ({ routeOpenWaEvent: jest.fn() }));
jest.mock('@modules/ai/workflow/services/events.service', () => ({ startOnWhatsapp: jest.fn() }));
jest.mock('../../openwa.events', () => ({
  accountForSession: jest.fn(),
  parsePayload: jest.fn(),
  storeEvent: jest.fn(),
  validSignature: jest.fn(),
}));
jest.mock('../../openwa.settings', () => ({ getOpenWaSettings: jest.fn(), webhookSecret: jest.fn() }));

/**
 * The webhook's answer to the gateway, and the hand-off to the WhatsApp bots
 * after it: only a fresh, stored delivery reaches them, never a repeat or one
 * that could not be stored. The real signing and storage are covered in
 * openwa.events (unit and integration); here they are stand-ins.
 */

const mockRoute = routeOpenWaEvent as jest.Mock;
const mockAccount = accountForSession as jest.Mock;
const mockParse = parsePayload as jest.Mock;
const mockStore = storeEvent as jest.Mock;
const mockValid = validSignature as jest.Mock;
const mockSettings = getOpenWaSettings as jest.Mock;

const app = express().use('/openwa', buildOpenWaRouter());
const payload = { event: 'message.received', sessionId: 's1', data: { from: '919811112222@c.us', body: 'Hi' } };
const body = JSON.stringify(payload);

const deliver = (headers: Record<string, string> = {}, contentType = 'application/json') => {
  let req = request(app).post('/openwa/webhook').set('content-type', contentType).set('x-openwa-signature', 'sha256=abc');
  for (const [name, value] of Object.entries(headers)) req = req.set(name, value);
  return req.send(body);
};

/** Let the handler's after-the-answer work finish. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => {
  (webhookSecret as jest.Mock).mockResolvedValue('secret');
  mockValid.mockReturnValue(true);
  mockParse.mockReturnValue(payload);
  mockSettings.mockResolvedValue({ events_enabled: true });
  mockStore.mockResolvedValue(true);
  mockAccount.mockResolvedValue('acc-2');
  mockRoute.mockResolvedValue(undefined);
});

describe('POST /openwa/webhook', () => {
  it('refuses a wrongly signed delivery before reading it', async () => {
    mockValid.mockReturnValue(false);
    const res = await deliver();
    expect(res.status).toBe(401);
    expect(mockValid).toHaveBeenCalledWith(Buffer.from(body), 'sha256=abc', 'secret');
    expect(logs.server.warn).toHaveBeenCalledWith('openwa-webhook', 'signature', expect.any(Object));
    expect(mockParse).not.toHaveBeenCalled();
  });

  it('refuses a body that is not JSON-typed (no raw buffer to check)', async () => {
    const res = await deliver({}, 'text/plain');
    expect(res.status).toBe(401);
    expect(mockValid).not.toHaveBeenCalled();
  });

  it('checks an unsigned delivery against an empty signature', async () => {
    mockValid.mockReturnValue(false);
    const res = await request(app).post('/openwa/webhook').set('content-type', 'application/json').send(body);
    expect(res.status).toBe(401);
    expect(mockValid).toHaveBeenCalledWith(expect.any(Buffer), '', 'secret');
  });

  it('answers 400 for a payload it cannot read', async () => {
    mockParse.mockReturnValue(null);
    const res = await deliver();
    expect(res.status).toBe(400);
    expect(mockParse).toHaveBeenCalledWith(body);
    expect(mockStore).not.toHaveBeenCalled();
  });

  it('answers 202 and stores nothing while events are switched off', async () => {
    mockSettings.mockResolvedValue({ events_enabled: false });
    const res = await deliver();
    expect(res.status).toBe(202);
    expect(mockStore).not.toHaveBeenCalled();
    expect(mockRoute).not.toHaveBeenCalled();
  });

  it('stores a fresh delivery under the gateway’s keys, answers 200, then hands it to the bots on its number', async () => {
    const res = await deliver({ 'x-openwa-idempotency-key': 'k1', 'x-openwa-delivery-id': 'd1' });
    await settle();
    expect(res.status).toBe(200);
    expect(mockStore).toHaveBeenCalledWith(payload, 'k1', 'd1');
    expect(mockAccount).toHaveBeenCalledWith('s1');
    expect(mockRoute).toHaveBeenCalledWith('message.received', payload.data, 'acc-2');
    expect(startOnWhatsapp).toHaveBeenCalledWith('message.received', payload.data, 'acc-2');
  });

  it('stores without header keys as nulls', async () => {
    await deliver();
    expect(mockStore).toHaveBeenCalledWith(payload, null, null);
  });

  it('does not hand a repeat delivery to the bots', async () => {
    mockStore.mockResolvedValue(false);
    const res = await deliver();
    await settle();
    expect(res.status).toBe(200);
    expect(mockAccount).not.toHaveBeenCalled();
    expect(mockRoute).not.toHaveBeenCalled();
  });

  it('answers 500 when storing fails, so the gateway retries, and leaves the bots alone', async () => {
    const error = new Error('mongo down');
    mockStore.mockRejectedValue(error);
    const res = await deliver();
    await settle();
    expect(res.status).toBe(500);
    expect(logs.server.error).toHaveBeenCalledWith('openwa-webhook', 'store', { error, event: 'message.received' });
    expect(mockRoute).not.toHaveBeenCalled();
  });

  it('still hands the delivery on, with no number, when the session’s account cannot be read', async () => {
    mockAccount.mockRejectedValue(new Error('lookup failed'));
    const res = await deliver();
    await settle();
    expect(res.status).toBe(200);
    expect(mockRoute).toHaveBeenCalledWith('message.received', payload.data, null);
  });
});
