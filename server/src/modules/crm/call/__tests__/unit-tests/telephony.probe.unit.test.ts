/**
 * "Test" on a Vobiz application, against a real local server: a signed route
 * that refuses the unsigned probe passes, an open route passes, an error or
 * an unreachable host fails, and an AI app's stream must refuse a tokenless
 * WebSocket with 401.
 */
jest.mock('../../webhookBase', () => ({ getWebhookBaseUrl: jest.fn() }));
jest.mock('../../telephony/telephonyApps.service', () => ({ findApp: jest.fn() }));

import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { WebSocketServer } from 'ws';
import { getWebhookBaseUrl } from '../../webhookBase';
import { findApp } from '../../telephony/telephonyApps.service';
import { probeHttp, probeWebSocket, testTelephonyApp } from '../../telephony/telephonyApps.probe';

let server: Server;
let base = '';
const bodies: string[] = [];

beforeAll(async () => {
  server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      bodies.push(body);
      if (req.url?.startsWith('/vobiz/inbound')) return res.writeHead(403).end();
      if (req.url === '/broken') return res.writeHead(500).end();
      res.writeHead(200, { 'Content-Type': 'application/xml' }).end('<Response/>');
    });
  });
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    if (req.url === '/vobiz/stream') return socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
    if (req.url === '/open') return wss.handleUpgrade(req, socket, head, (ws) => ws.close());
    socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  (getWebhookBaseUrl as jest.Mock).mockResolvedValue(base);
});

afterAll(() => new Promise((resolve) => server.close(resolve)));

describe('probeHttp', () => {
  it('passes a signed route that refuses the unsigned probe, posting no real call id', async () => {
    const check = await probeHttp('answer', `${base}/vobiz/inbound/crm_calls/answer`, 'POST', true);
    expect(check).toEqual({ name: 'answer', url: `${base}/vobiz/inbound/crm_calls/answer`, ok: true, status: 403, message: expect.stringMatching(/Vobiz signature/) });
    expect(bodies.at(-1)).toBe('CallUUID=duncit-webhook-test');
  });

  it('fails a 403 on a route that should not need a signature', async () => {
    expect(await probeHttp('answer', `${base}/vobiz/inbound/x`, 'GET', false)).toMatchObject({ ok: false, status: 403, message: 'Answered HTTP 403' });
  });

  it('passes an open route and fails an error or a missing URL', async () => {
    expect(await probeHttp('hangup', `${base}/ok`, 'GET', false)).toMatchObject({ ok: true, status: 200, message: 'Reachable' });
    expect(await probeHttp('hangup', `${base}/broken`, 'POST', false)).toMatchObject({ ok: false, status: 500 });
    expect(await probeHttp('fallback', '', 'POST', false)).toEqual({ name: 'fallback', url: '', ok: false, status: null, message: 'No URL to test' });
  });

  it('names a failure that is not an Error', async () => {
    const real = global.fetch;
    global.fetch = jest.fn().mockRejectedValueOnce('socket hang up') as unknown as typeof fetch;
    try {
      expect(await probeHttp('answer', `${base}/ok`, 'POST', false)).toMatchObject({ ok: false, message: 'Not reachable: socket hang up' });
    } finally {
      global.fetch = real;
    }
  });

  it('fails an unreachable host', async () => {
    expect(await probeHttp('answer', 'http://127.0.0.1:1/x', 'POST', true)).toMatchObject({ ok: false, status: null, message: expect.stringMatching(/^Not reachable/) });
  });
});

describe('probeWebSocket', () => {
  const ws = () => base.replace('http', 'ws');

  it('passes a stream that refuses a tokenless handshake with 401', async () => {
    expect(await probeWebSocket(`${ws()}/vobiz/stream`)).toMatchObject({ name: 'stream', ok: true, status: 401 });
  });

  it('fails any other refusal, passes an open socket, fails an unreachable one', async () => {
    expect(await probeWebSocket(`${ws()}/nope`)).toMatchObject({ ok: false, status: 404, message: 'Answered HTTP 404' });
    expect(await probeWebSocket(`${ws()}/open`)).toMatchObject({ ok: true, status: 101 });
    expect(await probeWebSocket('ws://127.0.0.1:1/x')).toMatchObject({ ok: false, status: null, message: expect.stringMatching(/^Not reachable/) });
  });
});

describe('testTelephonyApp', () => {
  it('probes the three hooks of a CRM app, and passes when all pass', async () => {
    (findApp as jest.Mock).mockResolvedValueOnce({ _id: 'a', purpose: 'crm_calls', name: 'n' });
    const result = await testTelephonyApp('a');
    expect(result.ok).toBe(true);
    expect(result.checks.map((c) => [c.name, c.status])).toEqual([
      ['answer', 403],
      ['hangup', 403],
      ['fallback', 403],
    ]);
  });

  it('adds the stream for an AI app, and treats an Override as unsigned', async () => {
    (findApp as jest.Mock).mockResolvedValueOnce({ _id: 'a', purpose: 'ai_calls', name: 'n', fallback: { override_url: `${base}/broken` } });
    const result = await testTelephonyApp('a');
    expect(result.ok).toBe(false);
    expect(result.checks.map((c) => [c.name, c.ok])).toEqual([
      ['answer', true],
      ['hangup', true],
      ['fallback', false],
      ['stream', true],
    ]);
  });
});
