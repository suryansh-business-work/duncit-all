jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));

import { Readable } from 'node:stream';
import { GraphQLError } from 'graphql';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { logs } from '@observability/log';
import { isGone, isWorkerConfigured, WorkerRefusal, workerBytes, workerFetch, workerJson } from '../../worker/simulatorWorker.client';

const env = jest.mocked(getRuntimeEnvValue);
const realFetch = global.fetch;
const fetchMock = jest.fn<Promise<Response>, [string, RequestInit & { duplex?: string }]>();

const configure = (values: Record<string, string>) => env.mockImplementation(async (key) => values[key] ?? '');
const SECRET = 'worker-shared-secret';
const CONFIGURED = { SIMULATOR_BROWSER_URL: 'http://browser:3000//', SIMULATOR_RENDER_URL: 'http://render:3000', SIMULATOR_SECRET: SECRET };

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
  configure(CONFIGURED);
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => {
  global.fetch = realFetch;
});

const failureOf = async (work: Promise<unknown>): Promise<GraphQLError> => {
  const error = await work.then(() => null, (reason: unknown) => reason);
  expect(error).toBeInstanceOf(GraphQLError);
  return error as GraphQLError;
};

describe('a stack without the worker', () => {
  it.each([
    ['no address', { SIMULATOR_SECRET: SECRET }],
    ['no secret', { SIMULATOR_BROWSER_URL: 'http://browser:3000' }],
  ])('is not connected with %s, and nothing is sent', async (_what, values) => {
    configure(values);
    await expect(isWorkerConfigured('browser')).resolves.toBe(false);
    await expect(workerFetch('browser', '/load')).rejects.toMatchObject({ message: 'The simulator is not connected to this server.', extensions: { code: 'SERVICE_UNAVAILABLE' } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers for each worker separately', async () => {
    configure({ SIMULATOR_RENDER_URL: 'http://render:3000', SIMULATOR_SECRET: SECRET });
    await expect(isWorkerConfigured('render')).resolves.toBe(true);
    await expect(isWorkerConfigured('browser')).resolves.toBe(false);
  });
});

describe('a request', () => {
  it('goes to the right worker with the secret, and answers JSON', async () => {
    fetchMock.mockResolvedValue(Response.json({ active: 1 }));
    await expect(workerJson('browser', '/load')).resolves.toEqual({ active: 1 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://browser:3000/load');
    expect(init).toMatchObject({ method: 'GET', headers: { authorization: `Bearer ${SECRET}` } });
    expect(init.headers).not.toHaveProperty('content-type');
    expect(init.body).toBeUndefined();
    expect(init.signal).toBeInstanceOf(AbortSignal);

    await workerFetch('render', '/load');
    expect(fetchMock.mock.calls[1][0]).toBe('http://render:3000/load');
  });

  it('sends a JSON body', async () => {
    fetchMock.mockResolvedValue(Response.json({}));
    await workerFetch('browser', '/sessions', { method: 'POST', body: { id: 's1' } });
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'POST', body: '{"id":"s1"}', headers: { 'content-type': 'application/json' } });
  });

  it('streams a file rather than holding it', async () => {
    fetchMock.mockImplementation(async (_url, init) => new Response(await new Response(init.body).text()));
    const response = await workerFetch('browser', '/upload', { method: 'POST', stream: Readable.from([Buffer.from('part one, '), Buffer.from('part two')]) });
    await expect(response.text()).resolves.toBe('part one, part two');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ duplex: 'half' });
    expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty('content-type');
  });

  it('gives up after the time it was given, or when its caller does', async () => {
    const timeout = jest.spyOn(AbortSignal, 'timeout');
    fetchMock.mockResolvedValue(Response.json({}));
    await workerFetch('browser', '/load');
    await workerFetch('browser', '/load', { timeoutMs: 4_000 });
    expect(timeout.mock.calls).toEqual([[30_000], [4_000]]);
    const { signal } = new AbortController();
    await workerFetch('browser', '/load', { signal });
    expect(fetchMock.mock.calls[2][1].signal).toBe(signal);
    expect(timeout).toHaveBeenCalledTimes(2);
  });

  it('answers bytes', async () => {
    fetchMock.mockResolvedValue(new Response(Buffer.from([1, 2, 255])));
    await expect(workerBytes('render', '/file')).resolves.toEqual(Buffer.from([1, 2, 255]));
  });
});

describe('a refusal', () => {
  it.each([
    [403, 'GUARD', 'FORBIDDEN'],
    [404, 'NOT_FOUND', 'NOT_FOUND'],
    [409, 'BUSY', 'CONFLICT'],
    [410, 'SESSION_CLOSED', 'CONFLICT'],
    [422, 'BAD_STEP', 'BAD_USER_INPUT'],
    [429, 'SLOW_DOWN', 'RATE_LIMITED'],
    [503, 'AT_CAPACITY', 'CONFLICT'],
    [401, 'UNAUTHORIZED', 'BAD_GATEWAY'],
    [500, 'CRASHED', 'BAD_GATEWAY'],
  ])('of %i %s reads as %s', async (status, code, graphql) => {
    fetchMock.mockResolvedValue(Response.json({ error: { code, message: 'Because' } }, { status }));
    const error = await failureOf(workerFetch('browser', '/sessions/s1'));
    expect(error).toBeInstanceOf(WorkerRefusal);
    expect(error).toMatchObject({ message: 'Because', workerCode: code, extensions: { code: graphql, worker_code: code } });
  });

  it.each([
    ['not JSON', () => new Response('<html>', { status: 502 })],
    ['empty JSON', () => Response.json({}, { status: 502 })],
  ])('that is %s still has a code and words', async (_what, answer) => {
    fetchMock.mockResolvedValue(answer());
    const error = await failureOf(workerFetch('browser', '/load'));
    expect(error).toMatchObject({ message: 'The simulator refused the request.', extensions: { code: 'BAD_GATEWAY', worker_code: 'WORKER_ERROR' } });
  });

  it('is told apart from a worker that has let go', async () => {
    expect(isGone(new WorkerRefusal('NOT_FOUND', 'x', 404))).toBe(true);
    expect(isGone(new WorkerRefusal('SESSION_CLOSED', 'x', 410))).toBe(true);
    expect(isGone(new WorkerRefusal('AT_CAPACITY', 'x', 503))).toBe(false);
    expect(isGone(new Error('NOT_FOUND'))).toBe(false);
  });
});

describe('a worker that does not answer', () => {
  it.each([
    ['a refused connection', Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('connect ECONNREFUSED 10.0.0.9:3000'), { code: 'ECONNREFUSED' }) }), 'ECONNREFUSED'],
    ['a timeout', new DOMException('The operation timed out', 'TimeoutError'), 'TimeoutError'],
  ])('after %s is logged, and the answer names no address or secret', async (_what, failure, reason) => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    fetchMock.mockRejectedValue(failure);
    const error = await failureOf(workerFetch('browser', '/load'));
    expect(error).toMatchObject({ message: 'The simulator did not answer. Try again in a moment.', extensions: { code: 'BAD_GATEWAY' } });
    expect(JSON.stringify(error)).not.toMatch(/browser:3000|10\.0\.0\.9/);
    expect(warn).toHaveBeenCalledWith('simulator', 'worker', { kind: 'browser', reason: expect.stringContaining(reason) });
    expect(JSON.stringify(warn.mock.calls)).not.toContain(SECRET);
  });
});
