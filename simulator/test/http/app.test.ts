import http from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { loginSchema } from '../../src/auth/login.ts';
import { WorkerError } from '../../src/errors.ts';
import { authorized, readJson, type Route } from '../../src/http/app.ts';
import { SECRET, serve, type ErrorBody } from '../helpers/server.ts';

const echoSchema = z.object({ name: z.string().max(10), size: z.number().default(1) });

const routes: Route[] = [
  { method: 'GET', path: '/health', open: true, handler: () => ({ ok: true }) },
  { method: 'GET', path: '/things/:id/parts/:part', handler: ({ params, query }) => ({ params, word: query.get('word') }) },
  { method: 'POST', path: '/things', handler: async (request) => readJson(request, echoSchema) },
  { method: 'POST', path: '/login', handler: async (request) => readJson(request, loginSchema) },
  { method: 'DELETE', path: '/things/:id', handler: () => ({ deleted: true }) },
  { method: 'POST', path: '/lists', handler: async (request) => readJson(request, z.array(z.number())) },
  {
    method: 'GET',
    path: '/refused',
    handler: () => {
      throw new WorkerError('SESSION_CLOSED', 'The browser of this session is closed', 410);
    },
  },
  {
    method: 'GET',
    path: '/broken',
    handler: async () => {
      throw new TypeError('password hunter2 was not expected');
    },
  },
  {
    method: 'GET',
    path: '/thrown',
    handler: () => Promise.reject(new Error('lost').message),
  },
  {
    method: 'GET',
    path: '/own',
    handler: ({ res }) => {
      res.writeHead(202, { 'content-type': 'text/plain' });
      res.end('mine');
    },
  },
  {
    method: 'GET',
    path: '/half',
    handler: ({ res }) => {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.write('half');
      throw new WorkerError('LATE', 'Too late to say so');
    },
  },
];

const MB = 1024 * 1024;
const bearer = (secret: string): RequestInit => ({ headers: { authorization: `Bearer ${secret}` } });

let warnings: string[];

beforeEach(() => {
  warnings = [];
  vi.spyOn(process.stderr, 'write').mockImplementation((chunk: string | Uint8Array) => {
    warnings.push(String(chunk));
    return true;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('authorized', () => {
  it('accepts exactly the shared secret', () => {
    expect(authorized(`Bearer ${SECRET}`, SECRET)).toBe(true);
    expect(authorized(`Bearer ${SECRET}x`, SECRET)).toBe(false);
    expect(authorized(`Bearer ${SECRET.slice(0, -1)}`, SECRET)).toBe(false);
    expect(authorized(`bearer ${SECRET}`, SECRET)).toBe(false);
    expect(authorized(`Basic ${SECRET}`, SECRET)).toBe(false);
    expect(authorized(SECRET, SECRET)).toBe(false);
    expect(authorized('Bearer ', SECRET)).toBe(false);
    expect(authorized(undefined, SECRET)).toBe(false);
  });
});

describe('who may ask', () => {
  it.each([
    ['nothing', {}],
    ['the wrong secret', bearer('wrong')],
    ['an empty secret', bearer('')],
  ])('answers 401 to %s, and nothing of the route', async (_what, init) => {
    const { base } = await serve(routes);
    const answer = await fetch(`${base}/things/1/parts/2`, init);
    expect(answer.status).toBe(401);
    expect(await answer.json()).toEqual({ error: { code: 'UNAUTHORIZED', message: 'Not allowed' } });
  });

  it('answers an open route to anybody', async () => {
    const { base } = await serve(routes);
    const answer = await fetch(`${base}/health`);
    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual({ ok: true });
  });

  it('answers 404, not 401, where there is no route at all', async () => {
    const { base } = await serve(routes);
    expect((await fetch(`${base}/nowhere`)).status).toBe(404);
  });
});

describe('finding a route', () => {
  it('reads the parameters of the path, decoded, and the query', async () => {
    const { json } = await serve(routes);
    const answer = await json<unknown>('/things/a%20b/parts/7?word=hi');
    expect(answer).toEqual({ status: 200, body: { params: { id: 'a b', part: '7' }, word: 'hi' } });
  });

  it('answers JSON that nobody may keep', async () => {
    const { call } = await serve(routes);
    const answer = await call('/things/1/parts/2');
    expect(answer.headers.get('content-type')).toBe('application/json');
    expect(answer.headers.get('cache-control')).toBe('no-store');
    expect(Number(answer.headers.get('content-length'))).toBe((await answer.text()).length);
  });

  it.each([
    ['another method', '/health', 'DELETE'],
    ['a shorter path', '/things/1', 'GET'],
    ['a longer path', '/health/extra', 'GET'],
    ['another word', '/healthy', 'GET'],
  ])('answers 404 to %s', async (_what, path, method) => {
    const { json } = await serve(routes);
    expect(await json(path, { method })).toEqual({ status: 404, body: { error: { code: 'NO_ROUTE', message: 'There is nothing here' } } });
  });

  it('lets a handler answer for itself', async () => {
    const { call } = await serve(routes);
    const answer = await call('/own');
    expect({ status: answer.status, body: await answer.text() }).toEqual({ status: 202, body: 'mine' });
  });
});

describe('reading a body', () => {
  it('gives the handler what the schema made of it', async () => {
    const { post } = await serve(routes);
    expect(await post<unknown>('/things', { name: 'pod', extra: true })).toEqual({ status: 200, body: { name: 'pod', size: 1 } });
  });

  it('reads no body at all as an empty object', async () => {
    const { json } = await serve(routes);
    expect(await json('/things', { method: 'POST' })).toMatchObject({ status: 400, body: { error: { code: 'INVALID_REQUEST', message: expect.stringMatching(/^name: /) } } });
  });

  it('refuses what is not JSON', async () => {
    const { json } = await serve(routes);
    expect(await json('/things', { method: 'POST', body: '{"name":' })).toEqual({
      status: 400,
      body: { error: { code: 'INVALID_JSON', message: 'The request is not JSON' } },
    });
  });

  it('says where a body is wrong, and never what it was', async () => {
    const { post } = await serve(routes);
    const answer = await post('/login', { adapter: 'PASSWORD_FORM', login_url: 'hunter2-url', secret: `hunter2-${'x'.repeat(200)}`, identifier: 42, storage_key: 'hunter2 key!' });
    expect(answer.status).toBe(400);
    expect(answer.body.error.code).toBe('INVALID_REQUEST');
    for (const field of ['login_url: ', 'identifier: ', 'secret: ', 'storage_key: ', 'graphql_url: ']) expect(answer.body.error.message).toContain(field);
    expect(answer.body.error.message).not.toContain('hunter2');
    expect(warnings.join('')).not.toContain('hunter2');
  });

  it('calls the whole body wrong when no field is', async () => {
    const { json } = await serve(routes);
    const answer = await json('/lists', { method: 'POST', body: '"hunter2"' });
    expect(answer.body.error.message).toMatch(/^body: /);
    expect(answer.body.error.message).not.toContain('hunter2');
  });

  it('names at most five things that are wrong', async () => {
    const { json } = await serve(routes);
    const answer = await json('/lists', { method: 'POST', body: JSON.stringify(Array.from({ length: 9 }, () => 'x')) });
    expect(answer.body.error.message.split('; ')).toHaveLength(5);
  });

  it.each([
    ['one byte', 2 * MB + 1],
    ['a lot', 24 * MB],
  ])('refuses a body that is too large by %s, and says so', async (_how, size) => {
    const { base, json } = await serve(routes);
    const answer = await json('/things', { method: 'POST', body: 'x'.repeat(size) });
    expect(answer).toEqual({ status: 413, body: { error: { code: 'BODY_TOO_LARGE', message: 'The request is too large' } } });
    expect((await fetch(`${base}/health`)).status).toBe(200);
  });

  it('accepts a body of exactly 2 MB', async () => {
    const { json } = await serve(routes);
    const answer = await json('/things', { method: 'POST', body: `{"name":"${'x'.repeat(2 * MB - 11)}"}` });
    expect(answer.body.error.code).toBe('INVALID_REQUEST');
  });
});

describe('when something fails', () => {
  it('answers the worker’s own refusals as they are', async () => {
    const { json } = await serve(routes);
    expect(await json('/refused')).toEqual({
      status: 410,
      body: { error: { code: 'SESSION_CLOSED', message: 'The browser of this session is closed' } },
    });
    expect(warnings).toEqual([]);
  });

  it('answers anything else as INTERNAL, and logs its kind only', async () => {
    const { json } = await serve(routes);
    const answer = await json('/broken');
    expect(answer).toEqual({ status: 500, body: { error: { code: 'INTERNAL', message: 'The simulator worker failed' } } });
    expect(warnings).toHaveLength(1);
    expect(JSON.parse(String(warnings[0]))).toMatchObject({ level: 'warn', operation: 'http.error', name: 'TypeError' });
    expect(warnings[0]).not.toContain('hunter2');
  });

  it('answers INTERNAL when what was thrown is not an error', async () => {
    const { json } = await serve(routes);
    expect((await json('/thrown')).body.error.code).toBe('INTERNAL');
    expect(JSON.parse(String(warnings[0]))).toMatchObject({ name: 'unknown' });
  });

  it('cuts an answer that had already begun, so it cannot be taken for a whole one', async () => {
    const { base } = await serve(routes);
    const port = new URL(base).port;
    const outcome = await new Promise<string>((resolve) => {
      http.get({ host: '127.0.0.1', port, path: '/half', agent: false, ...bearer(SECRET) } as http.RequestOptions, (response) => {
        response.once('error', (error: NodeJS.ErrnoException) => resolve(String(error.code)));
        response.once('end', () => resolve('complete'));
        response.resume();
      });
    });
    expect(outcome).toBe('ECONNRESET');
  });

  it('does not decode a malformed path into an answer', async () => {
    const { json } = await serve(routes);
    const answer = await json<ErrorBody>('/things/%E0%A4%A/parts/2');
    expect(answer.status).toBeGreaterThanOrEqual(400);
    expect(answer.body.error.message).not.toContain('%E0');
  });
});
