import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { WorkerError } from '../../src/errors.ts';
import { Reply, authorized, readJson, type Route } from '../../src/http/app.ts';
import { operations } from '../helpers/quiet.ts';
import { SECRET, serve } from '../helpers/server.ts';

const echo = z.object({ name: z.string().max(10), size: z.number().default(1) });

const routes: Route[] = [
  { method: 'GET', path: '/health', open: true, handler: () => ({ ok: true }) },
  { method: 'GET', path: '/things/:id', handler: ({ params }) => ({ params }) },
  { method: 'POST', path: '/things', handler: async (request) => new Reply(201, await readJson(request, echo)) },
  {
    method: 'GET',
    path: '/broken',
    handler: async () => {
      throw new TypeError('the page said something private');
    },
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
      throw new WorkerError('LATE', 'Too late');
    },
  },
];

describe('authorized', () => {
  it('accepts exactly the shared secret as a Bearer token', () => {
    expect(authorized(`Bearer ${SECRET}`, SECRET)).toBe(true);
    expect(authorized(`Bearer ${SECRET}x`, SECRET)).toBe(false);
    expect(authorized(`bearer ${SECRET}`, SECRET)).toBe(false);
    expect(authorized(SECRET, SECRET)).toBe(false);
    expect(authorized('Bearer ', SECRET)).toBe(false);
    expect(authorized(undefined, SECRET)).toBe(false);
  });
});

describe('createApp', () => {
  it.each([
    ['no secret', {}],
    ['the wrong secret', { authorization: 'Bearer wrong-secret' }],
  ])('answers 401 with %s', async (_what, headers) => {
    const { base } = await serve(routes);
    const answer = await fetch(`${base}/things/1`, { headers });
    expect(answer.status).toBe(401);
    expect(await answer.json()).toEqual({ error: { code: 'UNAUTHORIZED', message: 'Not allowed' } });
  });

  it('answers an open route without the secret, and 404 where there is no route', async () => {
    const { base } = await serve(routes);
    expect(await (await fetch(`${base}/health`)).json()).toEqual({ ok: true });
    expect((await fetch(`${base}/nowhere`)).status).toBe(404);
    expect((await fetch(`${base}/health`, { method: 'DELETE' })).status).toBe(404);
  });

  it('decodes path parameters and answers JSON nobody may cache', async () => {
    const { call } = await serve(routes);
    const answer = await call('/things/a%20b');
    expect(answer.headers.get('cache-control')).toBe('no-store');
    expect(await answer.json()).toEqual({ params: { id: 'a b' } });
  });

  it('answers with the status a handler chose', async () => {
    const { json } = await serve(routes);
    expect(await json('/things', { method: 'POST', body: JSON.stringify({ name: 'a' }) })).toEqual({ status: 201, body: { name: 'a', size: 1 } });
  });

  it('names each wrong field, never its value', async () => {
    const { json } = await serve(routes);
    const answer = await json('/things', { method: 'POST', body: JSON.stringify({ name: 'far-too-long-name', size: 'big' }) });
    expect(answer.status).toBe(400);
    expect(answer.body.error.code).toBe('INVALID_REQUEST');
    expect(answer.body.error.fields?.map((field) => field.path)).toEqual(['name', 'size']);
    expect(JSON.stringify(answer.body)).not.toContain('far-too-long-name');
  });

  it('says "body" when the whole body is wrong, and refuses what is not JSON or too large', async () => {
    const { json } = await serve(routes);
    expect((await json('/things', { method: 'POST', body: '[1]' })).body.error.fields?.[0]?.path).toBe('body');
    expect((await json('/things', { method: 'POST', body: '{not json' })).body.error.code).toBe('INVALID_JSON');
    expect((await json('/things', { method: 'POST' })).body.error.code).toBe('INVALID_REQUEST');
    const large = await json('/things', { method: 'POST', body: JSON.stringify({ name: 'x'.repeat(70 * 1024) }) });
    expect([large.status, large.body.error.code]).toEqual([413, 'BODY_TOO_LARGE']);
  });

  it('answers 500 without the error’s message, and logs only its kind', async () => {
    const { json } = await serve(routes);
    expect(await json('/broken')).toEqual({ status: 500, body: { error: { code: 'INTERNAL', message: 'The meeting worker failed' } } });
    expect(operations()).toEqual(['http.error']);
  });

  it('lets a handler answer for itself, and cuts the connection when it fails half way', async () => {
    const { call } = await serve(routes);
    const own = await call('/own');
    expect([own.status, await own.text()]).toEqual([202, 'mine']);
    await expect(call('/half').then(async (answer) => answer.text())).rejects.toThrow();
  });
});
