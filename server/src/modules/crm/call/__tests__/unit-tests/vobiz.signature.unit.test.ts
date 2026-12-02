/**
 * Vobiz webhooks rewrite call logs, ring agents and open paid AI sessions, so
 * only a request carrying BOTH of Vobiz's signatures (V3 over the URL + nonce,
 * V1 over the sorted form fields) for exactly this URL may reach a handler,
 * and a captured request can not be replayed.
 */
import crypto from 'node:crypto';
import express from 'express';
import request from 'supertest';

jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn() } } }));

import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { logs } from '@observability/log';
import { claimNonce, isValidV1, isValidV3, requireVobizSignature, resetVobizNonces, v1Message } from '../../vobiz/vobiz.signature';

const TOKEN = 'vobiz-test-token';
const BASE = 'https://server.example.test';
const mockEnv = getRuntimeEnvValue as jest.Mock;

/** Vobiz's documented algorithms, computed independently of the module. */
const v3 = (url: string, nonce: string, token = TOKEN) => crypto.createHmac('sha256', token).update(`${url}.${nonce}`).digest('base64');
const v1 = (url: string, form: Record<string, string>, token = TOKEN) =>
  crypto
    .createHmac('sha1', token)
    .update(
      url +
        Object.keys(form)
          .sort((a, b) => a.localeCompare(b))
          .map((k) => `${k}=${form[k]}`)
          .join('&')
    )
    .digest('base64');

const handler = jest.fn((_req: express.Request, res: express.Response) => res.status(200).send('handled'));
const app = express();
app.use(express.urlencoded({ extended: false }));
app.post('/vobiz/hangup/:logId', requireVobizSignature('hangup', async () => `${BASE}/`), handler);

let nonceSeq = 0;
const freshNonce = () => `nonce-${Date.now()}-${++nonceSeq}`;

function signedPost(path: string, form: Record<string, string>, opts: { nonce?: string; token?: string; v1Form?: Record<string, string> } = {}) {
  const nonce = opts.nonce ?? freshNonce();
  const url = `${BASE}${path.split('?')[0]}`;
  return request(app)
    .post(path)
    .type('form')
    .set('X-Vobiz-Signature-V3', v3(url, nonce, opts.token))
    .set('X-Vobiz-Signature-V3-Nonce', nonce)
    .set('X-Vobiz-Signature', v1(url, opts.v1Form ?? form, opts.token))
    .send(form);
}

beforeEach(() => {
  jest.clearAllMocks();
  resetVobizNonces();
  mockEnv.mockImplementation(async (key: string) => (key === 'VOBIZ_AUTH_TOKEN' ? TOKEN : ''));
});

describe('the signature algorithms', () => {
  it('builds the V1 message from the base URL and the fields sorted by name', () => {
    expect(v1Message('https://h/x', { To: '2', CallStatus: 'completed', From: '1' })).toBe('https://h/xCallStatus=completed&From=1&To=2');
  });

  it('accepts the documented V1 and V3 values and rejects anything else', () => {
    const url = `${BASE}/vobiz/hangup/abc`;
    expect(isValidV3(TOKEN, url, 'n1', v3(url, 'n1'))).toBe(true);
    expect(isValidV3(TOKEN, url, 'n1', v3(url, 'n2'))).toBe(false);
    expect(isValidV3(TOKEN, url, undefined, v3(url, 'n1'))).toBe(false);
    expect(isValidV1(TOKEN, url, { A: '1' }, v1(url, { A: '1' }))).toBe(true);
    expect(isValidV1(TOKEN, url, { A: '2' }, v1(url, { A: '1' }))).toBe(false);
    expect(isValidV1(TOKEN, url, { A: '1' }, undefined)).toBe(false);
  });

  it('claims a nonce once inside the window and frees it after five minutes', () => {
    expect(claimNonce('n', 0)).toBe(true);
    expect(claimNonce('n', 1000)).toBe(false);
    expect(claimNonce('n', 5 * 60_000 + 1)).toBe(true);
  });
});

describe('requireVobizSignature', () => {
  const path = '/vobiz/hangup/65f000000000000000000001';
  const form = { CallUUID: 'c-1', CallStatus: 'completed', Duration: '42' };

  it('lets a correctly signed callback through', async () => {
    const res = await signedPost(path, form);
    expect(res.status).toBe(200);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('signs the path, so the same signature for another call id is refused', async () => {
    const nonce = freshNonce();
    const url = `${BASE}${path}`;
    const res = await request(app)
      .post('/vobiz/hangup/65f000000000000000000002')
      .type('form')
      .set('X-Vobiz-Signature-V3', v3(url, nonce))
      .set('X-Vobiz-Signature-V3-Nonce', nonce)
      .set('X-Vobiz-Signature', v1(url, form))
      .send(form);
    expect(res.status).toBe(403);
    expect(handler).not.toHaveBeenCalled();
  });

  it('refuses a callback whose parameters were changed after signing (V1)', async () => {
    const res = await signedPost(path, { ...form, Duration: '9999' }, { v1Form: form });
    expect(res.status).toBe(403);
    expect(handler).not.toHaveBeenCalled();
  });

  it('refuses one signed with another account token', async () => {
    const res = await signedPost(path, form, { token: 'someone-else' });
    expect(res.status).toBe(403);
  });

  it('refuses a replay of a callback already handled', async () => {
    const nonce = freshNonce();
    expect((await signedPost(path, form, { nonce })).status).toBe(200);
    expect((await signedPost(path, form, { nonce })).status).toBe(403);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(logs.server.warn).toHaveBeenCalledWith('vobiz', 'hangup', expect.objectContaining({ msg: 'Refused a replayed Vobiz callback' }));
  });

  it('refuses everything while no auth token is configured, and logs no callback data', async () => {
    mockEnv.mockResolvedValue('');
    const res = await signedPost(path, form);
    expect(res.status).toBe(403);
    const logged = (logs.server.warn as jest.Mock).mock.calls[0][2];
    expect(logged).toEqual({ msg: 'Refused an unsigned or wrongly signed Vobiz callback', has_signature: true, configured: false });
  });

  it('refuses an unsigned request', async () => {
    const res = await request(app).post(path).type('form').send(form);
    expect(res.status).toBe(403);
  });
});
