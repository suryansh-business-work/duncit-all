/**
 * The Qdrant client's reachability probe and collection lookup. Qdrant idles
 * most of the time, so on a host short of memory its first answer after a quiet
 * spell can take seconds; a live but cold index must not be reported down.
 * Timers are faked, and AbortSignal.timeout is routed through them so the
 * client's own deadline is the one being exercised.
 */
import { QDRANT_PROBE_TIMEOUT_MS, qdrant } from '../../index/qdrant.client';

const URL_ENV = 'http://qdrant:6333';
const TIMEOUT_MESSAGE = 'The operation was aborted due to timeout';

/** A fetch that answers after `ms`, or rejects with the abort reason if the request's signal fires first. */
function answerAfter(ms: number, status: number, body: unknown) {
  return jest.fn(
    (_url: string, init?: RequestInit) =>
      new Promise<Response>((resolve, reject) => {
        const timer = setTimeout(() => resolve(new Response(JSON.stringify(body), { status })), ms);
        init?.signal?.addEventListener('abort', () => {
          clearTimeout(timer);
          reject(init.signal?.reason);
        });
      })
  );
}

/** A fetch that never answers; it only ends when the request's signal fires. */
function neverAnswers() {
  return jest.fn(
    (_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
      })
  );
}

let realFetch: typeof fetch;

beforeEach(() => {
  jest.useFakeTimers();
  realFetch = global.fetch;
  process.env.QDRANT_URL = URL_ENV;
  delete process.env.QDRANT_API_KEY;
  jest.spyOn(AbortSignal, 'timeout').mockImplementation((ms: number) => {
    const controller = new AbortController();
    // Node's real reason is a DOMException named TimeoutError; Jest's sandbox gives
    // DOMException a foreign Error prototype, so the same name and message ride a local Error.
    setTimeout(() => controller.abort(Object.assign(new Error(TIMEOUT_MESSAGE), { name: 'TimeoutError' })), ms);
    return controller.signal;
  });
});

afterEach(() => {
  global.fetch = realFetch;
  delete process.env.QDRANT_URL;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('qdrant.probe', () => {
  it('counts a cold Qdrant that answers after several seconds as reachable', async () => {
    const fetchMock = answerAfter(6_000, 200, { result: { collections: [] } });
    global.fetch = fetchMock as unknown as typeof fetch;

    const pending = qdrant.probe();
    await jest.advanceTimersByTimeAsync(6_000);

    await expect(pending).resolves.toEqual({ ok: true, error: '' });
    expect(fetchMock).toHaveBeenCalledWith(`${URL_ENV}/collections`, expect.objectContaining({ method: 'GET' }));
  });

  it('reports a Qdrant that never answers as down, with the timeout as the reason, once the probe budget runs out', async () => {
    global.fetch = neverAnswers() as unknown as typeof fetch;
    let settled = false;

    const pending = qdrant.probe().finally(() => {
      settled = true;
    });
    await jest.advanceTimersByTimeAsync(QDRANT_PROBE_TIMEOUT_MS - 1);
    expect(settled).toBe(false);
    await jest.advanceTimersByTimeAsync(1);

    await expect(pending).resolves.toEqual({ ok: false, error: TIMEOUT_MESSAGE });
  });

  it('fails at once with the socket error code when the connection is refused', async () => {
    const fetchMock = jest.fn().mockRejectedValue(new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } }));
    global.fetch = fetchMock as unknown as typeof fetch;

    await expect(qdrant.probe()).resolves.toEqual({ ok: false, error: 'fetch failed (ECONNREFUSED)' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('says QDRANT_URL is missing without calling anything when the server has no index configured', async () => {
    delete process.env.QDRANT_URL;
    const fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;

    await expect(qdrant.probe()).resolves.toEqual({ ok: false, error: 'QDRANT_URL is not set on this server' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports the error Qdrant itself sends back', async () => {
    global.fetch = answerAfter(0, 401, { status: { error: 'Must provide an API key' } }) as unknown as typeof fetch;

    const pending = qdrant.probe();
    await jest.advanceTimersByTimeAsync(0);

    await expect(pending).resolves.toEqual({ ok: false, error: 'Must provide an API key' });
  });
});

describe('qdrant.info', () => {
  it('returns a slow collection lookup instead of failing it', async () => {
    const info = { status: 'green', points_count: 12, indexed_vectors_count: 12 };
    global.fetch = answerAfter(8_000, 200, { result: info }) as unknown as typeof fetch;

    const pending = qdrant.info('intel_shared');
    await jest.advanceTimersByTimeAsync(8_000);

    await expect(pending).resolves.toEqual(info);
  });

  it('answers null for a collection that does not exist yet', async () => {
    global.fetch = answerAfter(0, 404, { status: { error: 'Not found: Collection `intel_shared` does not exist!' } }) as unknown as typeof fetch;

    const pending = qdrant.info('intel_shared');
    await jest.advanceTimersByTimeAsync(0);

    await expect(pending).resolves.toBeNull();
  });

  it('throws other failures so a lookup error is never mistaken for a missing collection', async () => {
    global.fetch = answerAfter(0, 500, { status: { error: 'Service internal error' } }) as unknown as typeof fetch;

    const pending = qdrant.info('intel_shared');
    const assertion = expect(pending).rejects.toMatchObject({ name: 'QdrantError', status: 500, message: 'Service internal error' });
    await jest.advanceTimersByTimeAsync(0);

    await assertion;
  });
});
