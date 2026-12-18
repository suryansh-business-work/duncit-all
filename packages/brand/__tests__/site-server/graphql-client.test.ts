import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Client = typeof import('../../src/site-server/graphql-client');

const API = 'https://api.example.test/graphql';
let fetchMock: ReturnType<typeof vi.fn>;

/** The client reads GRAPHQL_URL once, when it loads, like the running server. */
const load = async (url: string | undefined): Promise<Client> => {
  vi.resetModules();
  vi.stubEnv('GRAPHQL_URL', url);
  return import('../../src/site-server/graphql-client');
};

const json = (body: unknown, status = 200) => ({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) });

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('cachedGql', () => {
  it('posts the query and its variables to GRAPHQL_URL and returns the data', async () => {
    const { cachedGql } = await load(API);
    fetchMock.mockResolvedValue(json({ data: { live: true } }));
    await expect(cachedGql('query Live($code: String!) { live(code: $code) }', 1000, { code: 'a' })).resolves.toEqual({ live: true });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(API);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ query: 'query Live($code: String!) { live(code: $code) }', variables: { code: 'a' } });
  });

  it('answers again from memory until the entry is older than its time to live', async () => {
    vi.useFakeTimers();
    const { cachedGql } = await load(API);
    fetchMock.mockResolvedValue(json({ data: { n: 1 } }));
    await cachedGql('query N { n }', 1000);
    await cachedGql('query N { n }', 1000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1001);
    await cachedGql('query N { n }', 1000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('is null, and remembers the null, when the API named an error, answered badly or could not be reached', async () => {
    const { cachedGql } = await load(API);
    fetchMock.mockResolvedValueOnce(json({ data: null, errors: [{ message: 'no' }] }));
    await expect(cachedGql('query A { a }', 1000)).resolves.toBeNull();
    fetchMock.mockResolvedValueOnce(json({}, 503));
    await expect(cachedGql('query B { b }', 1000)).resolves.toBeNull();
    fetchMock.mockRejectedValueOnce(new Error('down'));
    await expect(cachedGql('query C { c }', 1000)).resolves.toBeNull();
    await expect(cachedGql('query A { a }', 1000)).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('asks nothing without GRAPHQL_URL', async () => {
    const { cachedGql } = await load(undefined);
    await expect(cachedGql('query A { a }', 1000)).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends every request with a time limit, and is null once the limit cuts it off', async () => {
    const { cachedGql } = await load(API);
    fetchMock.mockRejectedValue(new DOMException('The operation was aborted due to timeout', 'TimeoutError'));
    await expect(cachedGql('query Slow { slow }', 1000)).resolves.toBeNull();
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('drops the oldest answer once it holds two hundred', async () => {
    const { cachedGql } = await load(API);
    fetchMock.mockResolvedValue(json({ data: { ok: true } }));
    for (let i = 0; i < 201; i += 1) await cachedGql('query Q { q }', 60_000, { i });
    expect(fetchMock).toHaveBeenCalledTimes(201);
    await cachedGql('query Q { q }', 60_000, { i: 200 });
    expect(fetchMock).toHaveBeenCalledTimes(201);
    await cachedGql('query Q { q }', 60_000, { i: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(202);
  });
});

describe('cachedGqlOutcome', () => {
  it('keeps the error codes, so a caller can tell not there from not asked', async () => {
    const { cachedGqlOutcome } = await load(API);
    fetchMock.mockResolvedValue(json({ errors: [{ extensions: { code: 'NOT_FOUND' } }, { extensions: {} }, {}] }));
    await expect(cachedGqlOutcome('query P($s: String) { p(s: $s) }', 1000, { s: 'x' })).resolves.toEqual({ data: null, codes: ['NOT_FOUND', '', ''] });
  });

  it('is the data with no codes for a clean answer', async () => {
    const { cachedGqlOutcome } = await load(API);
    fetchMock.mockResolvedValue(json({ data: { p: 1 } }));
    await expect(cachedGqlOutcome('query P { p }', 1000, {})).resolves.toEqual({ data: { p: 1 }, codes: [] });
  });

  it('is null when the API could not be asked', async () => {
    const { cachedGqlOutcome } = await load(API);
    fetchMock.mockResolvedValue(json({}, 500));
    await expect(cachedGqlOutcome('query P { p }', 1000, {})).resolves.toBeNull();
  });
});

describe('cachedGet', () => {
  it('is the JSON of a plain address, no body for a 404, and null when it could not be asked', async () => {
    const { cachedGet } = await load(API);
    fetchMock.mockResolvedValueOnce(json({ title: 'Diwali' }));
    await expect(cachedGet('https://api.example.test/wx/a', 1000)).resolves.toEqual({ body: { title: 'Diwali' } });
    fetchMock.mockResolvedValueOnce(json({}, 404));
    await expect(cachedGet('https://api.example.test/wx/b', 1000)).resolves.toEqual({ body: null });
    fetchMock.mockResolvedValueOnce(json({}, 503));
    await expect(cachedGet('https://api.example.test/wx/c', 1000)).resolves.toBeNull();
    fetchMock.mockRejectedValueOnce(new Error('down'));
    await expect(cachedGet('https://api.example.test/wx/d', 1000)).resolves.toBeNull();
  });
});
