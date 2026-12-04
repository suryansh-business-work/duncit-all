import { createWaClientWithKeys, waClientTimings, type WaClient } from '../../whatsapp.client';

/** client.call(): any registry capability, its answer read by what it is, a refusal answered rather than thrown. */
const realFetch = global.fetch;
const fallbackMs = waClientTimings.retryFallbackMs;
let client: WaClient;
let fetchMock: jest.Mock;

const answerWith = (...responses: Response[]) => {
  fetchMock = jest.fn();
  for (const res of responses) fetchMock.mockResolvedValueOnce(res);
  global.fetch = fetchMock as unknown as typeof fetch;
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

beforeEach(() => {
  waClientTimings.retryFallbackMs = 0;
  client = createWaClientWithKeys('https://wa.test/', ['k']);
});
afterEach(() => {
  global.fetch = realFetch;
  waClientTimings.retryFallbackMs = fallbackMs;
});

describe('client.call — the request', () => {
  it('sends the method, the path under /api, the query as text and the body as JSON', async () => {
    answerWith(json(201, { messageId: 'true_1' }));
    await client.call({ method: 'PATCH', path: '/sessions/s1/thing', query: { limit: 5, deep: true, q: 'a b' }, body: { text: 'Hi' } });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://wa.test/api/sessions/s1/thing?limit=5&deep=true&q=a+b');
    expect(init).toMatchObject({ method: 'PATCH', body: '{"text":"Hi"}', headers: { 'X-API-Key': 'k' } });
  });

  it('adds no query string when there is none to send', async () => {
    answerWith(json(200, {}), json(200, {}));
    await client.call({ method: 'GET', path: '/health' });
    await client.call({ method: 'GET', path: '/health', query: {} });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['https://wa.test/api/health', 'https://wa.test/api/health']);
  });

  it('refuses to call a gateway that is not set up', async () => {
    await expect(createWaClientWithKeys('', ['k']).call({ method: 'GET', path: '/health' })).rejects.toThrow(/not set up/);
    await expect(createWaClientWithKeys('https://wa.test', []).call({ method: 'GET', path: '/health' })).rejects.toThrow(/not set up/);
  });

  it('lets a network failure through as an error', async () => {
    global.fetch = jest.fn().mockRejectedValue(new TypeError('fetch failed')) as unknown as typeof fetch;
    await expect(client.call({ method: 'GET', path: '/health' })).rejects.toThrow('fetch failed');
  });
});

describe('client.call — the answer', () => {
  it('parses a JSON answer', async () => {
    answerWith(json(200, { version: '0.33.0' }));
    expect(await client.call({ method: 'GET', path: '/health' })).toEqual({
      status: 200,
      contentType: 'application/json; charset=utf-8',
      data: { version: '0.33.0' },
      byteLength: 0,
      error: null,
    });
  });

  it('answers null data for JSON it cannot parse, and for no content', async () => {
    answerWith(new Response('{oops', { status: 200, headers: { 'content-type': 'application/json' } }), new Response(null, { status: 204 }));
    expect((await client.call({ method: 'GET', path: '/x' })).data).toBeNull();
    expect(await client.call({ method: 'DELETE', path: '/x' })).toEqual({ status: 204, contentType: '', data: null, byteLength: 0, error: null });
  });

  it('hands over the text of a text answer', async () => {
    answerWith(new Response('# HELP up 1', { status: 200, headers: { 'content-type': 'text/plain; version=0.0.4' } }));
    expect(await client.call({ method: 'GET', path: '/metrics' })).toMatchObject({ data: '# HELP up 1', byteLength: 0 });
  });

  it('measures a file without keeping its bytes, typed or not', async () => {
    answerWith(new Response(new Uint8Array(1500), { status: 200, headers: { 'content-type': 'image/jpeg' } }), new Response(new Uint8Array(7), { status: 200 }));
    expect(await client.call({ method: 'GET', path: '/media' })).toEqual({ status: 200, contentType: 'image/jpeg', data: null, byteLength: 1500, error: null });
    expect(await client.call({ method: 'GET', path: '/media' })).toEqual({ status: 200, contentType: '', data: null, byteLength: 7, error: null });
  });
});

describe('client.call — refusals', () => {
  it('answers a refusal with its status and the gateway’s own words instead of throwing', async () => {
    answerWith(json(404, { message: ['Chat not found', 'check the id'] }));
    expect(await client.call({ method: 'GET', path: '/sessions/s1/chats/x' })).toEqual({
      status: 404,
      contentType: 'application/json; charset=utf-8',
      data: null,
      byteLength: 0,
      error: 'Chat not found, check the id',
    });
  });

  it('answers no words, not empty words, for a refusal with an empty or unreadable body', async () => {
    const res = new Response('x', { status: 500 });
    jest.spyOn(res, 'text').mockRejectedValue(new Error('cut off'));
    answerWith(res, new Response('', { status: 503 }));
    expect(await client.call({ method: 'GET', path: '/x' })).toMatchObject({ status: 500, error: null });
    expect(await client.call({ method: 'GET', path: '/x' })).toMatchObject({ status: 503, error: null });
  });

  it('tries again after the gateway paces it, then answers what it says', async () => {
    answerWith(new Response('{"message":"slow"}', { status: 429 }), json(200, { ok: true }));
    expect((await client.call({ method: 'GET', path: '/x' })).data).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
