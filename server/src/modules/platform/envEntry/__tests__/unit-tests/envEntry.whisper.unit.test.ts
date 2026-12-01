/** Tech › Environment › Speech Intelligence › Test connection. */
import { whisperConnection } from '../../envEntry.connection';

const fetchMock = jest.fn();
const realFetch = globalThis.fetch;
const KEPT = { url: process.env.WHISPER_INTERNAL_URL, key: process.env.WHISPER_BOOTSTRAP_KEY };
const reader = (values: Record<string, string> = {}) => ((key: string) => values[key] ?? '') as Parameters<typeof whisperConnection>[0];
const SET = { base_url: ' http://whisper:9000/ ', internal_api_key: ' k1 ' };
const reply = (status: number, body: unknown) => fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
const sentKey = (key: string) => expect.objectContaining({ headers: expect.objectContaining({ 'x-internal-key': key }) });

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
  delete process.env.WHISPER_INTERNAL_URL;
  delete process.env.WHISPER_BOOTSTRAP_KEY;
});
afterAll(() => {
  globalThis.fetch = realFetch;
  if (KEPT.url !== undefined) process.env.WHISPER_INTERNAL_URL = KEPT.url;
  if (KEPT.key !== undefined) process.env.WHISPER_BOOTSTRAP_KEY = KEPT.key;
});

it('asks the container to describe itself, with the key, and says which model it uses', async () => {
  reply(200, { ready: true, active_model: 'turbo' });
  expect(await whisperConnection(reader(SET))).toEqual({ ok: true, message: 'The speech service is ready', details: ['Active model: turbo.'] });
  expect(fetchMock).toHaveBeenCalledWith('http://whisper:9000/v1/info', sentKey('k1'));
});

it('falls back on what the host gave both containers', async () => {
  process.env.WHISPER_INTERNAL_URL = 'http://host:1';
  process.env.WHISPER_BOOTSTRAP_KEY = 'boot';
  reply(200, { ready: true });
  expect(await whisperConnection(reader())).toMatchObject({ ok: true, details: ['Active model: unknown.'] });
  expect(fetchMock).toHaveBeenCalledWith('http://host:1/v1/info', sentKey('boot'));
});

it.each([
  ['Base URL is required', {}],
  ['Internal key is required', { base_url: 'http://whisper:9000' }],
])('says "%s" without calling anything', async (message, values) => {
  expect(await whisperConnection(reader(values))).toEqual({ ok: false, message, details: [] });
  expect(fetchMock).not.toHaveBeenCalled();
});

it.each([
  [401, {}, 'The speech service refused the internal key'],
  [500, {}, 'The speech service answered HTTP 500'],
  [200, { ready: false, reason: 'MODEL_NOT_INSTALLED', active_model: 'small' }, 'Connected, but not ready: MODEL_NOT_INSTALLED'],
  [200, null, 'Connected, but not ready: unknown'],
])('answers HTTP %s %j in words', async (status, body, message) => {
  reply(status, body);
  expect(await whisperConnection(reader(SET))).toMatchObject({ ok: false, message });
});

it('says why it could not be reached', async () => {
  fetchMock.mockRejectedValue(new Error('getaddrinfo ENOTFOUND whisper'));
  expect(await whisperConnection(reader(SET))).toMatchObject({ ok: false, message: expect.stringContaining('ENOTFOUND') });
});
