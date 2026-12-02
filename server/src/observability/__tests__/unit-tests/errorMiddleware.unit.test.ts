import express from 'express';
import request from 'supertest';
import { logs } from '../../log';
import { maskPath, restErrorHandler } from '../../errorMiddleware';

jest.mock('../../log', () => ({ logs: { server: { error: jest.fn(), warn: jest.fn() } } }));

function appThrowing(error: unknown) {
  const app = express();
  app.get('/boom/:token', () => {
    throw error;
  });
  app.post('/json', express.json(), (_req, res) => {
    res.json({ ok: true });
  });
  app.get('/streamed', (_req, res, next) => {
    res.status(200).write('partial');
    next(new Error('after the headers'));
  });
  app.use(restErrorHandler);
  return app;
}

describe('restErrorHandler', () => {
  it('answers a generic 500 JSON and logs the method, masked path without query, and status', async () => {
    const error = new Error('secret internals: db password wrong');
    const token = 'eyJhbGciOiJIUzI1NiJ9abc123def456';
    const res = await request(appThrowing(error)).get(`/boom/${token}?email=a@b.c`);
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'INTERNAL_SERVER_ERROR', message: 'Something went wrong. Please try again.' });
    expect(JSON.stringify(res.body)).not.toContain('secret internals');
    expect(logs.server.error).toHaveBeenCalledWith('rest', 'expressError', {
      error,
      method: 'GET',
      path: '/boom/:id',
      status: 500,
    });
  });

  it('keeps a client status an error already names (bad JSON is a 400) and logs it as a warning', async () => {
    const res = await request(appThrowing(null)).post('/json').set('content-type', 'application/json').send('{not json');
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('BAD_REQUEST');
    expect(logs.server.warn).toHaveBeenCalledWith('rest', 'expressError', expect.objectContaining({ method: 'POST', path: '/json', status: 400 }));
    expect(logs.server.error).not.toHaveBeenCalled();
  });

  it.each([
    ['a statusCode in the 4xx range', Object.assign(new Error('gone'), { statusCode: 410 }), 410],
    ['a 5xx status', Object.assign(new Error('upstream'), { status: 502 }), 500],
    ['a status that is not a number', Object.assign(new Error('odd'), { status: '404' }), 500],
    ['a thrown string', 'plain string', 500],
  ])('maps %s to the right status', async (_label, error, status) => {
    const res = await request(appThrowing(error)).get('/boom/x');
    expect(res.status).toBe(status);
  });

  it('hands over to Express (which cuts the connection) when the response has already started', async () => {
    await expect(request(appThrowing(null)).get('/streamed')).rejects.toThrow();
    expect(logs.server.error).not.toHaveBeenCalled();
    expect(logs.server.warn).not.toHaveBeenCalled();
  });
});

describe('maskPath', () => {
  it.each([
    ['/reels/abcdef0123456789abcdef/stream', '/reels/:id/stream'],
    ['/tickets/' + 'x'.repeat(48), '/tickets/:id'],
    ['/api/v1/venues/slots', '/api/v1/venues/slots'],
    ['/runtime-health/deployments/latest', '/runtime-health/deployments/latest'],
    ['/', '/'],
  ])('%s → %s', (input, expected) => {
    expect(maskPath(input)).toBe(expected);
  });
});
