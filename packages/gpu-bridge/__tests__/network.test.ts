import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Stopped, delayFor, retry, sleep } from '../src/backoff.js';
import { DuncitClient, JobGone, Unpaired, pair, trustedUpload } from '../src/client.js';
import { HttpError, NetworkError, isTransient, request, requestJson } from '../src/http.js';
import { Reporter } from '../src/reporter.js';
import type { Progress } from '../src/progress.js';
import { DEVICE, FakeDuncit, QUICK, SECRET } from './fakes/duncit.js';
import { LoopbackServer, sendJson, until } from './fakes/server.js';

class Answering extends LoopbackServer {
  handlers: ((request: IncomingMessage, response: ServerResponse) => void)[] = [];
  seen: string[] = [];

  protected handle(incoming: IncomingMessage, response: ServerResponse): void {
    this.seen.push(`${incoming.method ?? ''} ${incoming.url ?? ''}`);
    const next = this.handlers.shift();
    if (next) next(incoming, response);
    else sendJson(response, { ok: true });
  }
}

describe('waiting longer each time', () => {
  it('doubles up to a ceiling, between half of it and all of it', () => {
    const waits = [0, 1, 2, 3, 10, 100].map((attempt) => delayFor(attempt, { baseMs: 100, maxMs: 1000, random: () => 1 }));
    expect(waits).toEqual([100, 200, 400, 800, 1000, 1000]);
    expect(delayFor(1, { baseMs: 100, maxMs: 1000, random: () => 0 })).toBe(100);
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const wait = delayFor(attempt);
      expect(wait).toBeGreaterThanOrEqual(250);
      expect(wait).toBeLessThanOrEqual(30_000);
    }
  });

  it('is over the moment it is stopped', async () => {
    const stop = new AbortController();
    const waiting = sleep(60_000, stop.signal);
    stop.abort();
    await expect(waiting).rejects.toBeInstanceOf(Stopped);
    await expect(sleep(1, stop.signal)).rejects.toBeInstanceOf(Stopped);
    await expect(sleep(1, new AbortController().signal)).resolves.toBeUndefined();
  });
});

describe('trying again', () => {
  it('goes on until it works, telling each wait', async () => {
    const work = vi.fn().mockRejectedValueOnce(new NetworkError('a')).mockRejectedValueOnce(new NetworkError('b')).mockResolvedValue('done');
    const onRetry = vi.fn();
    await expect(retry(work, { baseMs: 1, maxMs: 2, shouldRetry: isTransient, onRetry })).resolves.toBe('done');
    expect(onRetry).toHaveBeenCalledTimes(2);
  });

  it('ends at once on what asking again cannot change, and after its last try', async () => {
    const refused = vi.fn().mockRejectedValue(new HttpError(404, 'no'));
    await expect(retry(refused, { baseMs: 1, shouldRetry: isTransient })).rejects.toThrow('no');
    expect(refused).toHaveBeenCalledTimes(1);
    const down = vi.fn().mockRejectedValue(new HttpError(500, 'down'));
    await expect(retry(down, { baseMs: 1, maxMs: 1, attempts: 3, shouldRetry: isTransient })).rejects.toThrow('down');
    expect(down).toHaveBeenCalledTimes(3);
  });

  it('does not start, or go on, once stopped', async () => {
    const stop = new AbortController();
    const work = vi.fn(() => {
      stop.abort();
      return Promise.reject(new NetworkError('x'));
    });
    await expect(retry(work, { signal: stop.signal, shouldRetry: isTransient })).rejects.toBeInstanceOf(Stopped);
    await expect(retry(work, { signal: stop.signal, shouldRetry: isTransient })).rejects.toBeInstanceOf(Stopped);
    expect(work).toHaveBeenCalledTimes(1);
  });

  it('is for the network, a failing server and "slow down", not for a refusal', () => {
    expect([500, 502, 503, 599, 408, 425, 429].every((status) => isTransient(new HttpError(status, '')))).toBe(true);
    expect([400, 401, 403, 404, 410, 413].some((status) => isTransient(new HttpError(status, '')))).toBe(false);
    expect(isTransient(new NetworkError(''))).toBe(true);
    expect(isTransient(new Error('')) || isTransient('x')).toBe(false);
  });
});

describe('a request', () => {
  let server: Answering;
  beforeEach(async () => {
    server = await new Answering().start();
  });
  afterEach(() => server.stop());

  it('answers the JSON, and {} for an empty body', async () => {
    await expect(requestJson(`${server.url}/a`)).resolves.toEqual({ ok: true });
    server.handlers = [(_request, response) => response.writeHead(200).end()];
    await expect(requestJson(`${server.url}/b`, { method: 'POST', body: { x: 1 } })).resolves.toEqual({});
    expect(server.seen).toEqual(['GET /a', 'POST /b']);
  });

  it('keeps the server’s words and status in a refusal', async () => {
    server.handlers = [(_request, response) => sendJson(response, { message: 'Full', code: 'X' }, 507), (_request, response) => response.writeHead(502).end('<html>')];
    await expect(requestJson(server.url)).rejects.toMatchObject({ status: 507, message: 'Full', body: { code: 'X' } });
    await expect(requestJson(server.url)).rejects.toMatchObject({ status: 502, message: expect.stringContaining('answered 502') as string });
  });

  it('never follows a redirect', async () => {
    server.handlers = [(_request, response) => response.writeHead(302, { Location: '/elsewhere' }).end()];
    await expect(requestJson(server.url)).rejects.toBeInstanceOf(NetworkError);
    expect(server.seen).toHaveLength(1);
  });

  it('gives up on a server that says nothing, or something that is not JSON', async () => {
    server.handlers = [() => undefined, (_request, response) => response.writeHead(200).end('<html>')];
    await expect(requestJson(server.url, { timeoutMs: 30 })).rejects.toBeInstanceOf(NetworkError);
    await expect(requestJson(server.url)).rejects.toBeInstanceOf(NetworkError);
  });

  it('can be stopped, and reports a reader that failed', async () => {
    const stop = new AbortController();
    server.handlers = [() => stop.abort()];
    await expect(requestJson(server.url, { signal: stop.signal })).rejects.toBeInstanceOf(NetworkError);
    await expect(request(server.url, {}, () => Promise.reject(new Error('disk full')))).rejects.toMatchObject({ cause: expect.objectContaining({ message: 'disk full' }) as Error });
  });
});

describe('the Duncit side', () => {
  let duncit: FakeDuncit;
  const client = (secret = SECRET) => new DuncitClient({ server: duncit.url, device_id: DEVICE, secret }, () => undefined, QUICK.backoff);
  beforeEach(async () => {
    duncit = await new FakeDuncit().start();
  });
  afterEach(() => duncit.stop());

  it('spends a code once and is told a wrong one in the server’s words', async () => {
    await expect(pair(duncit.url, 'ABCDEFGHJK', 'Studio PC')).resolves.toEqual({ device_id: DEVICE, secret: SECRET });
    expect(duncit.paired).toEqual([{ code: 'ABCDEFGHJK', name: 'Studio PC', version: '1.0.0' }]);
    await expect(pair(duncit.url, 'WRONG', 'x')).rejects.toThrow('That code is wrong, used or out of date.');
  });

  it('says when a pairing answer is not one', async () => {
    const odd = await new Answering().start();
    await expect(pair(odd.url, 'ABCDEFGHJK', 'x')).rejects.toThrow('did not answer the pairing code as expected');
    await odd.stop();
  });

  it('tells a removed computer from a job that is gone', async () => {
    await expect(client('b'.repeat(64)).sync({}, false)).rejects.toBeInstanceOf(Unpaired);
    await expect(client().complete('gone', 'u1', 1)).rejects.toBeInstanceOf(JobGone);
    await expect(client().fail('gone', 'X', 'y')).rejects.toBeInstanceOf(JobGone);
  });

  it('asks an ending again until it gets there', async () => {
    duncit.held.add('job1');
    duncit.first = { fail: [500, 503, 429] };
    await client().fail('job1', 'RENDER_FAILED', 'why');
    expect(duncit.failed).toEqual([{ id: 'job1', body: { code: 'RENDER_FAILED', message: 'why' } }]);
  });

  it('trusts an upload link of its own server or of Duncit over https, and no other', () => {
    const server = 'https://server.duncit.com';
    expect(trustedUpload('https://server.duncit.com/upload?ticket=x', server)).toBe(true);
    expect(trustedUpload('https://staging.server.duncit.com/upload', server)).toBe(true);
    expect(trustedUpload('http://staging.server.duncit.com/upload', server)).toBe(false);
    expect(trustedUpload('https://duncit.com.evil.example/upload', server)).toBe(false);
    expect(trustedUpload('https://evilduncit.com/upload', server)).toBe(false);
  });
});

describe('reporting a clip', () => {
  const at = (change: Partial<Progress> = {}): Progress => ({ phase: 'SAMPLING', step: 1, steps: 30, queue_position: 0, preview: null, ...change });
  const reporter = (send: (progress: Progress) => Promise<boolean>, timings = QUICK) =>
    new Reporter({ send, onCancel: () => undefined, onGone: () => undefined, onUnpaired: () => undefined, timings, log: () => undefined });

  it('says a new phase at once, and steps no oftener than it should', async () => {
    const sent: Progress[] = [];
    const told = reporter(
      (progress) => {
        sent.push(progress);
        return Promise.resolve(false);
      },
      { ...QUICK, stepEveryMs: 60_000, keepAliveMs: 60_000 }
    );
    told.start(at({ phase: 'QUEUED', step: 0 }));
    await until('the first', () => sent.length === 1);
    told.update(at({ step: 1 }));
    await until('the phase', () => sent.length === 2);
    told.update(at({ step: 2 }));
    told.update(at({ step: 3 }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(sent.map((item) => item.phase)).toEqual(['QUEUED', 'SAMPLING']);
    await told.close();
  });

  it('sends a frame once, and the newest', async () => {
    const sent: Progress[] = [];
    const told = reporter((progress) => {
      sent.push(progress);
      return Promise.resolve(false);
    });
    told.start(at());
    const frame = Buffer.from([1]);
    told.update(at({ preview: frame }));
    await until('the frame', () => sent.some((item) => item.preview === frame));
    await until('a later report', () => sent.length >= 4);
    expect(sent.filter((item) => item.preview !== null)).toHaveLength(1);
    await told.close();
  });

  it('never has two reports on the way at once', async () => {
    let open = 0;
    let most = 0;
    const told = reporter(async () => {
      open += 1;
      most = Math.max(most, open);
      await new Promise((resolve) => setTimeout(resolve, 15));
      open -= 1;
      return false;
    });
    told.start(at());
    for (let step = 2; step < 12; step += 1) {
      told.update(at({ step, phase: step % 2 ? 'SAMPLING' : 'DECODING' }));
      await new Promise((resolve) => setTimeout(resolve, 6));
    }
    await told.close();
    expect(most).toBe(1);
  });
});
