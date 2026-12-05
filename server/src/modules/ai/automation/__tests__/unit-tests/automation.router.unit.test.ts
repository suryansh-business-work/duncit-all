/**
 * The AiSensy inbound WhatsApp webhook. The app has no global body parser, so
 * the router must parse AiSensy's JSON itself — and only after the shared
 * secret matched, so an unauthenticated post never gets as far as the body.
 */
import express from 'express';
import request from 'supertest';

jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { error: jest.fn() } } }));
// The real payload parser runs; the flow engine behind it is replaced.
jest.mock('./../../automation.engine', () => ({ resumeWithReply: jest.fn(), startRun: jest.fn() }));
jest.mock('./../../automation.model', () => ({ AutomationFlowModel: {}, AutomationRunModel: {} }));
jest.mock('@modules/access/user/user.model', () => ({ UserModel: {} }));
jest.mock('@modules/crm/marketing/waCampaign.recipients', () => ({ WA_VARIABLES: [] }));
jest.mock('./../../automation.inbound', () => ({
  ...jest.requireActual('./../../automation.inbound'),
  inboundWhatsapp: jest.fn(),
}));
jest.mock('@modules/platform/aisensy/aisensy.accounts', () => ({
  DEFAULT_AISENSY_ACCOUNT: 'default',
  aisensyAccountExists: jest.fn(),
}));
// The real receipt reader runs; what becomes of a receipt is the delivery module's own (delivery.webhook tests).
jest.mock('@modules/platform/whatsapp/delivery/delivery.webhook', () => ({ markReceived: jest.fn(), processReceipt: jest.fn() }));
// What a log row holds once written is the log service's own (aisensy.logs.int.test.ts); here, what the door reports.
jest.mock('@modules/platform/aisensy/aisensy.logs.service', () => ({ recordWebhook: jest.fn() }));

import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { logs } from '@observability/log';
import { markReceived, processReceipt } from '@modules/platform/whatsapp/delivery/delivery.webhook';
import { aisensyAccountExists } from '@modules/platform/aisensy/aisensy.accounts';
import { recordWebhook } from '@modules/platform/aisensy/aisensy.logs.service';
import { inboundWhatsapp } from '../../automation.inbound';
import { buildAutomationRouter, malformedBody, secretRefusal } from '../../automation.router';

const SECRET = 'aisensy-test-secret';
const PATH = '/automation/whatsapp/inbound';

const mockEnv = getRuntimeEnvValue as jest.Mock;
const mockInbound = inboundWhatsapp as jest.Mock;
const mockError = logs.server.error as jest.Mock;
const mockMark = markReceived as jest.Mock;
const mockProcess = processReceipt as jest.Mock;
const mockRecordWebhook = recordWebhook as jest.Mock;
const mockExists = aisensyAccountExists as jest.Mock;

const app = express().use('/automation', buildAutomationRouter());

/** Meta's Cloud API message object, as AiSensy forwards it. */
const META_MESSAGE = {
  entry: [
    {
      changes: [
        {
          value: {
            contacts: [{ profile: { name: 'Asha' } }],
            messages: [{ from: '919800000000', text: { body: 'Hi, is the pod on?' } }],
          },
        },
      ],
    },
  ],
};

beforeEach(() => {
  mockEnv.mockImplementation(async (key: string) => (key === 'AISENSY_WEBHOOK_SECRET' ? SECRET : ''));
  mockInbound.mockResolvedValue({ resumed: 0, started: 1 });
  mockMark.mockReset().mockResolvedValue(undefined);
  mockProcess.mockReset().mockResolvedValue('PROCESSED');
  mockRecordWebhook.mockReset().mockResolvedValue('w1');
  mockExists.mockReset().mockResolvedValue(true);
});

describe('POST /automation/whatsapp/inbound', () => {
  it('reads the JSON body of a message posted with the secret in the query and hands it on', async () => {
    const res = await request(app).post(`${PATH}?secret=${SECRET}`).send(META_MESSAGE);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(mockInbound).toHaveBeenCalledWith({
      from: '919800000000',
      name: 'Asha',
      text: 'Hi, is the pod on?',
      provider: 'AISENSY',
      account_key: 'default',
    });
  });

  it('accepts the secret from the x-webhook-secret header too', async () => {
    const res = await request(app).post(PATH).set('x-webhook-secret', SECRET).send({ from: '+91 98000 00000', text: 'hello' });

    expect(res.body).toEqual({ ok: true });
    expect(mockInbound).toHaveBeenCalledWith({ from: '919800000000', name: '', text: 'hello', provider: 'AISENSY', account_key: 'default' });
  });

  it('acknowledges an event that is neither a message nor a receipt as ignored, without starting anything', async () => {
    const res = await request(app)
      .post(`${PATH}?secret=${SECRET}`)
      .send({ entry: [{ changes: [{ value: { statuses: [{ status: 'delivered' }] } }] }] });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, ignored: true });
    expect(mockInbound).not.toHaveBeenCalled();
    expect(mockProcess).not.toHaveBeenCalled();
  });

  it('files a delivery receipt, marks it received, then writes it onto its message, starting nothing', async () => {
    const body = { topic: 'message.status.updated', data: { messageId: 'm1', status: 'READ', timestamp: '1764900000' } };
    const res = await request(app).post(`${PATH}?secret=${SECRET}`).send(body);
    await new Promise((resolve) => setImmediate(resolve));

    const receipt = {
      message_id: 'm1',
      wamid: '',
      state: 'READ',
      provider_status: 'READ',
      at: new Date(1_764_900_000_000),
      failure_code: '',
      failure_reason: '',
      event_id: '',
    };
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(mockMark).toHaveBeenCalledWith('w1', receipt);
    expect(mockProcess).toHaveBeenCalledWith(receipt, 'w1');
    expect(mockMark.mock.invocationCallOrder[0]).toBeLessThan(mockProcess.mock.invocationCallOrder[0]);
    expect(mockInbound).not.toHaveBeenCalled();
  });

  it('still processes a receipt whose post could not be filed, without marking a row that does not exist', async () => {
    mockRecordWebhook.mockResolvedValue(null);
    await request(app).post(`${PATH}?secret=${SECRET}`).send({ messageId: 'm2', status: 'FAILED', reason: 'Not on WhatsApp' });
    await new Promise((resolve) => setImmediate(resolve));

    expect(mockMark).not.toHaveBeenCalled();
    expect(mockProcess).toHaveBeenCalledWith(expect.objectContaining({ message_id: 'm2', state: 'FAILED', failure_reason: 'Not on WhatsApp' }), null);
  });

  it('logs a receipt that could not be kept after the 200 instead of swallowing it', async () => {
    const failure = new Error('no database');
    mockProcess.mockRejectedValueOnce(failure);
    const res = await request(app).post(`${PATH}?secret=${SECRET}`).send({ messageId: 'm1', status: 'READ' });
    await new Promise((resolve) => setImmediate(resolve));

    expect(res.body).toEqual({ ok: true });
    expect(mockError).toHaveBeenCalledWith('automation', 'receipt', { error: failure });
  });

  it('refuses a wrong secret with 403 and never processes the message', async () => {
    const res = await request(app).post(`${PATH}?secret=not-the-secret`).send(META_MESSAGE);

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ ok: false, error: 'Webhook secret missing or wrong' });
    expect(mockInbound).not.toHaveBeenCalled();
  });

  it('refuses a missing secret, and refuses everything while no secret is configured', async () => {
    const missing = await request(app).post(PATH).send(META_MESSAGE);
    mockEnv.mockResolvedValue('');
    const unconfigured = await request(app).post(PATH).set('x-webhook-secret', '').send(META_MESSAGE);

    expect(missing.status).toBe(403);
    expect(unconfigured.status).toBe(403);
    expect(mockInbound).not.toHaveBeenCalled();
  });

  it('checks the secret before reading the body: a wrong secret with malformed JSON is a 403, not a parse error', async () => {
    const res = await request(app)
      .post(`${PATH}?secret=not-the-secret`)
      .set('Content-Type', 'application/json')
      .send('{not json');

    expect(res.status).toBe(403);
    expect(mockInbound).not.toHaveBeenCalled();
  });

  it('answers malformed JSON behind the right secret with a 400 and files it without the body', async () => {
    const res = await request(app).post(`${PATH}?secret=${SECRET}`).set('Content-Type', 'application/json').send('{not json');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ ok: false, error: 'The body is not valid JSON' });
    expect(mockRecordWebhook).toHaveBeenCalledWith({ event: 'unknown', result: 'REJECTED', reason: 'MALFORMED_JSON', account: 'default' });
    expect(mockInbound).not.toHaveBeenCalled();
    expect(mockProcess).not.toHaveBeenCalled();
  });

  it('files malformed JSON posted to another number’s address under that number, not the main one', async () => {
    const res = await request(app).post(`${PATH}/sales-k1?secret=${SECRET}`).set('Content-Type', 'application/json').send('{not json');

    expect(res.status).toBe(400);
    expect(mockRecordWebhook).toHaveBeenCalledWith({ event: 'unknown', result: 'REJECTED', reason: 'MALFORMED_JSON', account: 'sales-k1' });
    expect(mockExists).not.toHaveBeenCalled();
  });

  it('passes any other error on to the next error handler untouched', () => {
    const failure = new Error('something else');
    const next = jest.fn();
    const res = { status: jest.fn(), json: jest.fn() };

    malformedBody(failure, { params: {} } as never, res as never, next);

    expect(next).toHaveBeenCalledWith(failure);
    expect(res.status).not.toHaveBeenCalled();
    expect(mockRecordWebhook).not.toHaveBeenCalled();
  });

  it('files a malformed body under the account the error handler is given', () => {
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const error = Object.assign(new SyntaxError('bad'), { type: 'entity.parse.failed' });

    malformedBody(error, { params: { account: 'sales-k1' } } as never, res as never, jest.fn());

    expect(mockRecordWebhook).toHaveBeenCalledWith({ event: 'unknown', result: 'REJECTED', reason: 'MALFORMED_JSON', account: 'sales-k1' });
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('logs a failure of the flow work after the 200 instead of swallowing it', async () => {
    const failure = new Error('engine down');
    mockInbound.mockRejectedValueOnce(failure);
    const res = await request(app).post(`${PATH}?secret=${SECRET}`).send(META_MESSAGE);
    await new Promise((resolve) => setImmediate(resolve));

    expect(res.body).toEqual({ ok: true });
    expect(mockError).toHaveBeenCalledWith('automation', 'inbound', { error: failure, from: '919800000000', account: 'default' });
  });
});

describe('POST /automation/whatsapp/inbound/:account', () => {
  it("hands an added number's message on as that number's, so only its bots hear it", async () => {
    const res = await request(app).post(`${PATH}/sales-k1?secret=${SECRET}`).send(META_MESSAGE);

    expect(res.status).toBe(200);
    expect(mockExists).toHaveBeenCalledWith('sales-k1');
    expect(mockInbound).toHaveBeenCalledWith(expect.objectContaining({ provider: 'AISENSY', account_key: 'sales-k1', from: '919800000000' }));
  });

  it('answers 404 for a number that is not added, without handing anything on', async () => {
    mockExists.mockResolvedValue(false);
    const res = await request(app).post(`${PATH}/ghost?secret=${SECRET}`).send(META_MESSAGE);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ ok: false, error: 'Unknown AiSensy number' });
    expect(mockInbound).not.toHaveBeenCalled();
  });

  it('treats a failed number lookup as unknown and logs it rather than hiding it', async () => {
    const failure = new Error('db down');
    mockExists.mockRejectedValue(failure);
    const res = await request(app).post(`${PATH}/sales-k1?secret=${SECRET}`).send(META_MESSAGE);

    expect(res.status).toBe(404);
    expect(mockError).toHaveBeenCalledWith('automation', 'inbound account lookup', { error: failure, account: 'sales-k1' });
    expect(mockInbound).not.toHaveBeenCalled();
  });

  it('still checks the secret first on a per-number address', async () => {
    const res = await request(app).post(`${PATH}/sales-k1?secret=wrong`).send(META_MESSAGE);

    expect(res.status).toBe(403);
    expect(mockExists).not.toHaveBeenCalled();
  });
});

describe('the webhook log', () => {
  const mockRecord = recordWebhook as jest.Mock;
  const recorded = () => mockRecord.mock.calls.map(([call]) => call);

  it('names why a secret was refused without ever repeating it', () => {
    expect(secretRefusal('', '')).toBe('SECRET_NOT_CONFIGURED');
    expect(secretRefusal('anything', '')).toBe('SECRET_NOT_CONFIGURED');
    expect(secretRefusal('', SECRET)).toBe('SECRET_MISSING');
    expect(secretRefusal('nope', SECRET)).toBe('SECRET_WRONG');
  });

  it('records a wrong secret as rejected, with no payload and no secret in the row', async () => {
    await request(app).post(`${PATH}?secret=not-the-secret`).send(META_MESSAGE);

    expect(recorded()).toEqual([{ event: 'unknown', result: 'REJECTED', reason: 'SECRET_WRONG', account: 'default' }]);
    expect(JSON.stringify(recorded())).not.toContain('not-the-secret');
  });

  it("records a refusal on a number's own address under that number", async () => {
    await request(app).post(`${PATH}/sales-k1`).send(META_MESSAGE);

    expect(recorded()).toEqual([{ event: 'unknown', result: 'REJECTED', reason: 'SECRET_MISSING', account: 'sales-k1' }]);
  });

  it('records an accepted message with its payload for the log service to redact', async () => {
    await request(app).post(`${PATH}?secret=${SECRET}`).send(META_MESSAGE);

    expect(recorded()).toEqual([{ event: 'message', result: 'ACCEPTED', account: 'default', payload: META_MESSAGE }]);
  });

  it('records a receipt by its state and message id, under the number it was posted to', async () => {
    const body = { data: { messageId: 'm1', status: 'DELIVERED' } };
    await request(app).post(`${PATH}/sales-k1?secret=${SECRET}`).send(body);
    await new Promise((resolve) => setImmediate(resolve));

    expect(recorded()).toEqual([{ event: 'receipt.delivered', result: 'ACCEPTED', account: 'sales-k1', payload: body, message_id: 'm1' }]);
  });

  it('records an event that is neither as accepted but ignored, and why', async () => {
    const body = { entry: [] };
    await request(app).post(`${PATH}?secret=${SECRET}`).send(body);

    expect(recorded()).toEqual([
      { event: 'ignored', result: 'ACCEPTED', reason: 'NO_TEXT_OR_RECEIPT', account: 'default', payload: body },
    ]);
  });

  it('records a post to a number that is not added as rejected', async () => {
    mockExists.mockResolvedValue(false);
    await request(app).post(`${PATH}/ghost?secret=${SECRET}`).send(META_MESSAGE);

    expect(recorded()).toEqual([{ event: 'unknown', result: 'REJECTED', reason: 'UNKNOWN_ACCOUNT', account: 'ghost', payload: META_MESSAGE }]);
  });
});
