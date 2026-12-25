/**
 * The meeting worker client: every call carries the Tech portal's key, a
 * refusal comes back with the worker's own code, and an unset or unreachable
 * worker is reported as such instead of hanging or throwing a raw fetch error.
 */
const mockEnv: Record<string, string> = {};
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async (key: string) => mockEnv[key] ?? '') }));

import { logs } from '@observability/log';
import { isWorkerConfigured, meetingWorker, WorkerRefusal, workerUnavailableReason } from '../../notetaker.worker.client';

const fetchMock = jest.fn();
const realFetch = global.fetch;

const reply = (body: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => body, arrayBuffer: async () => new TextEncoder().encode(String(body)).buffer }) as unknown as Response;

beforeAll(() => {
  global.fetch = fetchMock as unknown as typeof fetch;
});
afterAll(() => {
  global.fetch = realFetch;
});
beforeEach(() => {
  mockEnv.MEETING_WORKER_URL = 'http://meeting-worker:8080//';
  mockEnv.MEETING_WORKER_SECRET = 'k3y';
});

describe('meeting worker client', () => {
  it('is configured only with both an address and a key', async () => {
    expect(await isWorkerConfigured()).toBe(true);
    mockEnv.MEETING_WORKER_SECRET = '';
    expect(await isWorkerConfigured()).toBe(false);
  });

  it('refuses to call an unset worker, telling Tech what to add', async () => {
    mockEnv.MEETING_WORKER_URL = '';
    await expect(meetingWorker.load()).rejects.toMatchObject({ code: 'NOT_CONFIGURED', status: 503 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends the key and a JSON body when starting a session', async () => {
    fetchMock.mockResolvedValueOnce(reply({ id: 's-1', state: 'LAUNCHING' }));
    const input = { id: 's-1', meeting_url: 'https://meet.google.com/abc-defg-hij', display_name: 'Bot', max_minutes: 60, segment_seconds: 300, alone_minutes: 3, consent_message: 'Hi', starts_at: '2026-12-25T06:00:00.000Z', wait_minutes: 15, admission_timeout_seconds: 900, silence_minutes: 15, silence_warning_minutes: 1, silence_message: 'Bye' };
    await expect(meetingWorker.start(input)).resolves.toEqual({ id: 's-1', state: 'LAUNCHING' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://meeting-worker:8080/sessions');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ Authorization: 'Bearer k3y', 'Content-Type': 'application/json' });
    expect(JSON.parse(init.body)).toEqual(input);
  });

  it('reads load, session and leave, encoding the session id', async () => {
    fetchMock.mockResolvedValue(reply({ ok: 1 }));
    await meetingWorker.load();
    await meetingWorker.session('a/b');
    await meetingWorker.leave('a/b');
    expect(fetchMock.mock.calls.map((c) => [c[0], c[1].method, c[1].headers])).toEqual([
      ['http://meeting-worker:8080/load', undefined, { Authorization: 'Bearer k3y' }],
      ['http://meeting-worker:8080/sessions/a%2Fb', undefined, { Authorization: 'Bearer k3y' }],
      ['http://meeting-worker:8080/sessions/a%2Fb/leave', 'POST', { Authorization: 'Bearer k3y' }],
    ]);
  });

  it('asks for the sign-in, and gives a fresh check a minute to open Google', async () => {
    const timeout = jest.spyOn(AbortSignal, 'timeout');
    fetchMock.mockResolvedValue(reply({ state: 'SIGNED_IN', checked_at: null }));
    await expect(meetingWorker.login()).resolves.toMatchObject({ state: 'SIGNED_IN' });
    await meetingWorker.checkLogin();
    expect(fetchMock.mock.calls.map((c) => [c[0], c[1].method])).toEqual([
      ['http://meeting-worker:8080/login', undefined],
      ['http://meeting-worker:8080/login/check', 'POST'],
    ]);
    expect(timeout.mock.calls).toEqual([[20000], [60000]]);
    timeout.mockRestore();
  });

  it('downloads a piece as bytes, then drops it and closes the session', async () => {
    fetchMock.mockResolvedValue(reply('RIFF'));
    expect((await meetingWorker.segment('s', 2)).toString()).toBe('RIFF');
    await meetingWorker.dropSegment('s', 2);
    await meetingWorker.close('s');
    expect(fetchMock.mock.calls.map((c) => [c[0], c[1].method])).toEqual([
      ['http://meeting-worker:8080/sessions/s/segments/2', undefined],
      ['http://meeting-worker:8080/sessions/s/segments/2', 'DELETE'],
      ['http://meeting-worker:8080/sessions/s', 'DELETE'],
    ]);
  });

  it('passes on the worker refusal code and message', async () => {
    fetchMock.mockResolvedValueOnce(reply({ code: 'AT_CAPACITY', message: 'Busy.' }, 429));
    const error = await meetingWorker.load().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(WorkerRefusal);
    expect(error).toMatchObject({ code: 'AT_CAPACITY', message: 'Busy.', status: 429, name: 'WorkerRefusal' });
  });

  it('names the HTTP status when the refusal has no body', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 502, json: async () => Promise.reject(new Error('not json')) } as unknown as Response);
    await expect(meetingWorker.session('s')).rejects.toMatchObject({ code: 'HTTP_502', message: 'The meeting worker answered 502.' });
  });

  it('reports a worker that does not answer as UNREACHABLE', async () => {
    fetchMock.mockRejectedValueOnce(new Error('connect ECONNREFUSED'));
    await expect(meetingWorker.load()).rejects.toMatchObject({ code: 'UNREACHABLE', status: 503, message: 'The meeting worker did not answer: connect ECONNREFUSED' });
  });
});

describe('is the worker ready to be sent a meeting', () => {
  it('says the worker is not set up, without calling it, when the address or key is missing', async () => {
    mockEnv.MEETING_WORKER_SECRET = '';
    expect(await workerUnavailableReason()).toBe('The meeting worker is not set up yet. Ask Tech to set it up.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('is ready when the worker answers its load within the short ready timeout', async () => {
    const timeout = jest.spyOn(AbortSignal, 'timeout');
    fetchMock.mockResolvedValueOnce(reply({ active: 3, max: 1, cpu_percent: 99, memory_percent: 99, disk_free_gb: 0 }));
    expect(await workerUnavailableReason()).toBe('');
    expect(timeout).toHaveBeenCalledWith(3000);
    expect(fetchMock.mock.calls[0][0]).toBe('http://meeting-worker:8080/load');
    timeout.mockRestore();
  });

  it('says the worker is not answering, and logs why, when it is down or refuses', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    fetchMock.mockRejectedValueOnce(new Error('connect ECONNREFUSED'));
    expect(await workerUnavailableReason()).toBe('The meeting worker is not answering right now. Try again in a few minutes.');
    fetchMock.mockResolvedValueOnce(reply({ code: 'UNAUTHORIZED', message: 'Bad key.' }, 401));
    expect(await workerUnavailableReason()).toBe('The meeting worker is not answering right now. Try again in a few minutes.');
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledWith('notetaker', 'worker-not-ready', { error: expect.any(WorkerRefusal) });
    warn.mockRestore();
  });

  it('keeps the long timeout for every other call', async () => {
    const timeout = jest.spyOn(AbortSignal, 'timeout');
    fetchMock.mockResolvedValueOnce(reply({ id: 's' }));
    await meetingWorker.session('s');
    expect(timeout).toHaveBeenCalledWith(20000);
    timeout.mockRestore();
  });
});
