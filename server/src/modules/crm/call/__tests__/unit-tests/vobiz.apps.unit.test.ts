/**
 * The Vobiz Applications and Numbers API behind the carrier-neutral provider:
 * the paths and bodies sent, how answers are read, and Vobiz's own reason on
 * a refusal. There is no delete call for an application.
 */
import { listOf, toRemoteApp, vobizProvider } from '../../vobiz/vobiz.apps';

const auth = { authId: 'MA_1', authToken: 'tok', apiBase: 'https://api.vobiz.ai/' };
const fetchMock = jest.fn();
const answer = (status: number, body: unknown) => ({ ok: status < 300, status, text: async () => JSON.stringify(body) });
const API = 'https://api.vobiz.ai/api/v1/Account/MA_1';
const sent = (i = 0) => {
  const [url, init] = fetchMock.mock.calls[i] as [string, RequestInit];
  return { url, method: init.method, body: init.body ? JSON.parse(String(init.body)) : undefined };
};

const RAW = {
  app_id: '27756',
  app_name: 'duncit-prod',
  answer_url: 'https://server.duncit.com/vobiz/inbound/crm_calls/answer',
  answer_method: 'POST',
  hangup_url: 'https://server.duncit.com/vobiz/inbound/crm_calls/hangup',
  hangup_method: 'get',
  fallback_answer_url: '',
  fallback_method: '',
  public_uri: 'true',
  default_endpoint_app: false,
};
const INPUT = {
  name: 'duncit-prod',
  answer: { url: 'https://a', method: 'POST' as const },
  hangup: { url: 'https://h', method: 'POST' as const },
  fallback: { url: '', method: 'GET' as const },
  publicUri: false,
  defaultEndpointApp: true,
};

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});

describe('toRemoteApp and listOf', () => {
  it('reads an application whatever names its id and name come under', () => {
    expect(toRemoteApp(RAW)).toEqual({
      id: '27756',
      name: 'duncit-prod',
      answer: { url: RAW.answer_url, method: 'POST' },
      hangup: { url: RAW.hangup_url, method: 'GET' },
      fallback: { url: '', method: 'POST' },
      publicUri: true,
      defaultEndpointApp: false,
    });
    expect(toRemoteApp({ application_id: 'x', name: 'n' })).toMatchObject({ id: 'x', name: 'n' });
    expect(toRemoteApp({ id: 'y' }).id).toBe('y');
  });

  it('takes the first list key present and drops non-objects', () => {
    expect(listOf({ data: [{ a: 1 }, null, 'x'] }, 'objects', 'data')).toEqual([{ a: 1 }]);
    expect(listOf({ data: 'nope' }, 'data')).toEqual([]);
  });
});

describe('applications', () => {
  it('lists them', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { objects: [RAW] }));
    const res = await vobizProvider(auth).listApps();
    expect(sent().url).toBe(`${API}/Application/`);
    expect(res).toEqual({ ok: true, value: [toRemoteApp(RAW)] });
  });

  it('reads one, keeping the asked id when Vobiz omits it', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { app_name: 'n' }));
    const res = await vobizProvider(auth).getApp('a/b');
    expect(sent().url).toBe(`${API}/Application/a%2Fb/`);
    expect(res.ok && res.value).toMatchObject({ id: 'a/b', name: 'n' });
  });

  it('creates with POST to the list and updates with POST to the app', async () => {
    fetchMock.mockResolvedValueOnce(answer(201, { app_id: 'new1' })).mockResolvedValueOnce(answer(200, {}));
    const provider = vobizProvider(auth);
    expect(await provider.upsertApp(null, INPUT)).toEqual({ ok: true, value: { id: 'new1', ...INPUT } });
    expect(sent(0)).toEqual({
      url: `${API}/Application/`,
      method: 'POST',
      body: {
        app_name: 'duncit-prod',
        answer_url: 'https://a',
        answer_method: 'POST',
        hangup_url: 'https://h',
        hangup_method: 'POST',
        fallback_answer_url: '',
        fallback_method: 'GET',
        public_uri: false,
        default_endpoint_app: true,
      },
    });
    expect(await provider.upsertApp('27756', INPUT)).toEqual({ ok: true, value: { id: '27756', ...INPUT } });
    expect(sent(1).url).toBe(`${API}/Application/27756/`);
  });

  it('reads a created id from application_id, and refuses an answer with no id', async () => {
    fetchMock.mockResolvedValueOnce(answer(201, { application_id: 'n2' })).mockResolvedValueOnce(answer(201, {}));
    expect((await vobizProvider(auth).upsertApp(null, INPUT)).ok).toBe(true);
    expect(await vobizProvider(auth).upsertApp(null, INPUT)).toEqual({ ok: false, message: 'Vobiz saved the application but did not say its id' });
  });

  it('passes on Vobiz’s reason for a refusal', async () => {
    fetchMock.mockResolvedValue(answer(400, { error: 'bad app_name' }));
    const provider = vobizProvider(auth);
    expect(await provider.listApps()).toEqual({ ok: false, message: 'Vobiz applications could not be read: bad app_name' });
    expect(await provider.getApp('x')).toEqual({ ok: false, message: 'Vobiz could not read the application: bad app_name' });
    expect(await provider.upsertApp(null, INPUT)).toEqual({ ok: false, message: 'Vobiz refused the application: bad app_name' });
  });
});

describe('numbers', () => {
  it('pages through the account’s numbers until a short page', async () => {
    const full = Array.from({ length: 100 }, (_, i) => ({ e164: `+91${i}`, application_id: i === 0 ? 'a1' : '' }));
    fetchMock.mockResolvedValueOnce(answer(200, { items: full })).mockResolvedValueOnce(answer(200, { items: [{ number: '+99' }] }));
    const res = await vobizProvider(auth).listNumbers();
    expect(sent(0).url).toBe(`${API}/numbers?page=1&per_page=100`);
    expect(sent(1).url).toBe(`${API}/numbers?page=2&per_page=100`);
    expect(res.ok && res.value).toHaveLength(101);
    expect(res.ok && res.value[0]).toEqual({ number: '+910', appId: 'a1' });
    expect(res.ok && res.value[100]).toEqual({ number: '+99', appId: null });
  });

  it('stops after the page cap', async () => {
    const full = Array.from({ length: 100 }, (_, i) => ({ e164: `+${i}` }));
    fetchMock.mockResolvedValue(answer(200, { items: full }));
    const res = await vobizProvider(auth).listNumbers();
    expect(fetchMock).toHaveBeenCalledTimes(20);
    expect(res.ok && res.value).toHaveLength(2000);
  });

  it('explains a refused read', async () => {
    fetchMock.mockResolvedValueOnce(answer(401, { message: 'auth' }));
    expect(await vobizProvider(auth).listNumbers()).toEqual({ ok: false, message: 'Vobiz numbers could not be read: auth' });
  });

  it('attaches with POST and detaches with DELETE on the encoded E.164 path', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, {})).mockResolvedValueOnce(answer(204, {}));
    const provider = vobizProvider(auth);
    expect(await provider.attachNumber('917965862957', 'a1')).toEqual({ ok: true, value: true });
    expect(sent(0)).toEqual({ url: `${API}/numbers/%2B917965862957/application`, method: 'POST', body: { application_id: 'a1' } });
    expect(await provider.detachNumber('+917965862957')).toEqual({ ok: true, value: true });
    expect(sent(1)).toMatchObject({ url: `${API}/numbers/%2B917965862957/application`, method: 'DELETE' });
  });

  it('explains a refused attach or detach', async () => {
    fetchMock.mockResolvedValue(answer(404, { detail: 'no such number' }));
    const provider = vobizProvider(auth);
    expect(await provider.attachNumber('+1', 'a')).toEqual({ ok: false, message: 'Vobiz could not attach the number: no such number' });
    expect(await provider.detachNumber('+1')).toEqual({ ok: false, message: 'Vobiz could not detach the number: no such number' });
  });
});
