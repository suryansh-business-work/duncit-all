/**
 * Tech › Environment › Vobiz applications against a real database and a
 * stubbed Vobiz API: the default rows with the URLs to paste into Vobiz,
 * saving with the name rule and the host guard, import, drift check, preview,
 * push only with a confirmation, numbers, and who may do any of it. Nothing
 * here ever deletes a Vobiz application.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));

import { makeContext } from '@test/harness';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { TelephonyAppModel } from '../../telephony/telephonyApp.model';
import { telephonyAppResolvers } from '../../telephony/telephonyApps.resolver';
import {
  attachTelephonyNumber,
  checkTelephonyApps,
  detachTelephonyNumber,
  importTelephonyApps,
  previewTelephonyApp,
  pushTelephonyApp,
  saveTelephonyApp,
  telephonyApps,
  telephonyNumbers,
} from '../../telephony/telephonyApps.service';

const mockEnv = getRuntimeEnvValue as jest.Mock;
const fetchMock = jest.fn();
const STAGING = 'https://staging.server.duncit.com';
const PROD = 'https://server.duncit.com';
let env: Record<string, string> = {};
const answer = (status: number, body: unknown) => ({ ok: status < 300, status, text: async () => JSON.stringify(body) });
const API = 'https://api.vobiz.ai/api/v1/Account/MA_1';
const call = (i: number) => {
  const [url, init] = fetchMock.mock.calls[i] as [string, RequestInit];
  return { url, method: init.method ?? 'GET', body: init.body ? JSON.parse(String(init.body)) : undefined };
};
const remote = (id: string, purpose: string, base = STAGING) => ({
  app_id: id,
  app_name: `duncit-staging-${purpose}`,
  answer_url: `${base}/vobiz/inbound/${purpose}/answer`,
  answer_method: 'POST',
  hangup_url: `${base}/vobiz/inbound/${purpose}/hangup`,
  hangup_method: 'POST',
  fallback_answer_url: `${base}/vobiz/inbound/${purpose}/fallback`,
  fallback_method: 'POST',
  public_uri: false,
  default_endpoint_app: false,
});
const crmInput = { purpose: 'crm_calls', name: 'duncit-staging-crm_calls' };

beforeEach(async () => {
  env = { VOBIZ_AUTH_ID: 'MA_1', VOBIZ_AUTH_TOKEN: 'tok', TWILIO_WEBHOOK_BASE_URL: STAGING };
  mockEnv.mockImplementation(async (key: string) => env[key] ?? '');
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
  await EnvEntryModel.create({ name: 'Vobiz', category: 'VOBIZ', is_default: true, config: {} });
});

describe('telephonyApps', () => {
  it('shows the three purposes with the URLs to paste into Vobiz before anything is saved', async () => {
    const list = await telephonyApps();
    expect(list.env).toBe('staging');
    expect(list.base_url).toBe(STAGING);
    expect(list.purposes.map((p) => p.purpose)).toEqual(['crm_calls', 'ai_calls', 'inbound_support', 'custom']);
    expect(list.apps.map((a) => [a.purpose, a.id, a.name, a.answer.url])).toEqual([
      ['crm_calls', null, 'duncit-staging-crm_calls', `${STAGING}/vobiz/inbound/crm_calls/answer`],
      ['inbound_support', null, 'duncit-staging-inbound_support', `${STAGING}/vobiz/inbound/inbound_support/answer`],
      ['ai_calls', null, 'duncit-staging-ai_calls', `${STAGING}/vobiz/inbound/ai_calls/answer`],
    ]);
    expect(list.apps[2].stream_enabled).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('saveTelephonyApp', () => {
  it('adds and edits an app in Duncit only', async () => {
    const saved = await saveTelephonyApp({ ...crmInput, method: 'GET', recording_enabled: false, public_uri: true });
    expect(saved).toMatchObject({ purpose: 'crm_calls', recording_enabled: false, public_uri: true, sync_status: 'never_synced' });
    expect(saved.answer.method).toBe('GET');
    const edited = await saveTelephonyApp({ id: saved.id, ...crmInput, name: ' renamed_1 ', default_endpoint_app: true });
    expect(edited).toMatchObject({ id: saved.id, name: 'renamed_1', default_endpoint_app: true, public_uri: false, recording_enabled: true });
    expect((await telephonyApps()).apps.filter((a) => a.purpose === 'crm_calls')).toHaveLength(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the stream for AI apps only, and stores the AI prompt', async () => {
    const ai = await saveTelephonyApp({ purpose: 'ai_calls', name: 'ai', ai_prompt_id: ' p1 ' });
    expect(ai).toMatchObject({ stream_enabled: true, ai_prompt_id: 'p1' });
    expect((await saveTelephonyApp({ purpose: 'ai_calls', name: 'ai2', stream_enabled: false })).stream_enabled).toBe(false);
    expect((await saveTelephonyApp({ purpose: 'crm_calls', name: 'c', stream_enabled: true })).stream_enabled).toBe(false);
  });

  it('refuses a bad purpose, a bad name, an unknown id and a custom app without its Answer URL', async () => {
    await expect(saveTelephonyApp({ purpose: 'pizza', name: 'x' })).rejects.toThrow('Pick what the application is for');
    await expect(saveTelephonyApp({ ...crmInput, name: 'has space' })).rejects.toThrow(/letters, digits/);
    await expect(saveTelephonyApp({ id: '64b000000000000000000000', ...crmInput })).rejects.toThrow('That application does not exist');
    await expect(saveTelephonyApp({ purpose: 'custom', name: 'c' })).rejects.toThrow(/needs its Answer URL/);
    expect((await saveTelephonyApp({ purpose: 'custom', name: 'c', answer_override: 'https://hooks.example.com/a' })).answer.url).toBe('https://hooks.example.com/a');
  });

  it('refuses the production host on staging, and a staging host on production', async () => {
    await expect(saveTelephonyApp({ ...crmInput, answer_override: `${PROD}/vobiz/inbound/crm_calls/answer` })).rejects.toThrow(/production address/);
    env.TWILIO_WEBHOOK_BASE_URL = PROD;
    await expect(saveTelephonyApp({ ...crmInput, hangup_override: `${STAGING}/x` })).rejects.toThrow(/staging address/);
  });

  it('needs the Vobiz entry to exist', async () => {
    await EnvEntryModel.deleteMany({});
    await expect(saveTelephonyApp(crmInput)).rejects.toThrow(/Add the Vobiz entry/);
  });
});

describe('pushTelephonyApp', () => {
  it('refuses without a confirmation and changes nothing', async () => {
    const saved = await saveTelephonyApp(crmInput);
    await expect(pushTelephonyApp(String(saved.id), false, 'u1')).rejects.toThrow(/confirm it first/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('creates the app on Vobiz the first time, then updates it', async () => {
    const saved = await saveTelephonyApp(crmInput);
    fetchMock.mockResolvedValueOnce(answer(201, { app_id: 'v1' })).mockResolvedValueOnce(answer(200, {}));
    const pushed = await pushTelephonyApp(String(saved.id), true, 'u1');
    expect(call(0)).toMatchObject({ url: `${API}/Application/`, method: 'POST', body: { app_name: 'duncit-staging-crm_calls', answer_url: `${STAGING}/vobiz/inbound/crm_calls/answer` } });
    expect(pushed).toMatchObject({ remote_app_id: 'v1', sync_status: 'in_sync', last_synced_by: 'u1', changes: [] });
    await pushTelephonyApp(String(saved.id), true, 'u1');
    expect(call(1).url).toBe(`${API}/Application/v1/`);
  });

  it('records a refusal on the app and passes on the reason', async () => {
    const saved = await saveTelephonyApp(crmInput);
    fetchMock.mockResolvedValueOnce(answer(400, { error: 'bad url' }));
    await expect(pushTelephonyApp(String(saved.id), true, 'u1')).rejects.toThrow('Vobiz refused the application: bad url');
    expect((await TelephonyAppModel.findById(saved.id).lean())?.sync).toMatchObject({ status: 'error', message: 'Vobiz refused the application: bad url' });
  });

  it('refuses an app whose stored URL the guard rejects, and an unknown app', async () => {
    const saved = await saveTelephonyApp({ ...crmInput, answer_override: `${STAGING}/a` });
    env.TWILIO_WEBHOOK_BASE_URL = PROD;
    await expect(pushTelephonyApp(String(saved.id), true, 'u1')).rejects.toThrow(/staging address/);
    await expect(pushTelephonyApp('nope', true, 'u1')).rejects.toThrow('That application does not exist');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('needs the Vobiz credentials', async () => {
    const saved = await saveTelephonyApp(crmInput);
    env.VOBIZ_AUTH_TOKEN = '';
    await expect(pushTelephonyApp(String(saved.id), true, 'u1')).rejects.toThrow(/not configured/);
  });
});

describe('importTelephonyApps', () => {
  it('matches known apps, adds new ones (custom for foreign URLs) and their numbers', async () => {
    const saved = await saveTelephonyApp(crmInput);
    const foreign = { ...remote('v9', 'x'), app_name: 'Support app!', answer_url: `${STAGING}/vobiz/test-answer` };
    fetchMock
      .mockResolvedValueOnce(answer(200, { objects: [remote('v1', 'crm_calls'), remote('v2', 'ai_calls'), foreign] }))
      .mockResolvedValueOnce(answer(200, { items: [{ e164: '+917965862957', application_id: 'v1' }] }));
    const result = await importTelephonyApps('u1');
    expect(result).toMatchObject({ imported: 3, created: 2 });
    const byRemote = Object.fromEntries(result.apps.filter((a) => a.remote_app_id).map((a) => [a.remote_app_id, a]));
    expect(byRemote.v1).toMatchObject({ id: saved.id, sync_status: 'in_sync', attached_numbers: ['+917965862957'] });
    expect(byRemote.v2).toMatchObject({ purpose: 'ai_calls', stream_enabled: true, attached_numbers: [] });
    expect(byRemote.v9).toMatchObject({ purpose: 'custom', name: 'imported-v9' });
    expect(byRemote.v9.answer).toMatchObject({ override_url: `${STAGING}/vobiz/test-answer`, url: `${STAGING}/vobiz/test-answer` });
    expect(fetchMock.mock.calls.every(([, init]) => (init as RequestInit).method === 'GET')).toBe(true);
  });

  it('marks a known app that differs as drift, and keeps numbers when they cannot be read', async () => {
    await saveTelephonyApp(crmInput);
    fetchMock
      .mockResolvedValueOnce(answer(200, { objects: [{ ...remote('v1', 'crm_calls'), public_uri: true }, remote('v3', 'inbound_support')] }))
      .mockResolvedValueOnce(answer(500, {}));
    const result = await importTelephonyApps('u1');
    expect(result.apps.find((a) => a.remote_app_id === 'v1')).toMatchObject({ sync_status: 'drift', attached_numbers: [] });
    expect(result.apps.find((a) => a.remote_app_id === 'v3')).toMatchObject({ purpose: 'inbound_support', attached_numbers: [] });
  });

  it('passes on a refused list', async () => {
    fetchMock.mockResolvedValueOnce(answer(401, { message: 'bad token' }));
    await expect(importTelephonyApps('u1')).rejects.toThrow('Vobiz applications could not be read: bad token');
  });
});

describe('checkTelephonyApps and previewTelephonyApp', () => {
  const pushed = async () => {
    const saved = await saveTelephonyApp(crmInput);
    fetchMock.mockResolvedValueOnce(answer(201, { app_id: 'v1' }));
    await pushTelephonyApp(String(saved.id), true, 'u1');
    fetchMock.mockReset();
    return String(saved.id);
  };

  it('shows drift when someone changed the app in the Vobiz console, and errors it cannot read', async () => {
    const id = await pushed();
    await saveTelephonyApp({ purpose: 'ai_calls', name: 'not-pushed' });
    fetchMock.mockResolvedValueOnce(answer(200, { ...remote('v1', 'crm_calls'), answer_url: 'https://elsewhere/a' }));
    const drift = (await checkTelephonyApps('u2')).apps.find((a) => a.id === id);
    expect(drift).toMatchObject({ sync_status: 'drift', last_synced_by: 'u2' });
    expect(drift?.changes).toEqual([{ field: 'answer_url', local: `${STAGING}/vobiz/inbound/crm_calls/answer`, remote: 'https://elsewhere/a' }]);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockResolvedValueOnce(answer(404, { error: 'gone' }));
    expect((await checkTelephonyApps('u2')).apps.find((a) => a.id === id)).toMatchObject({ sync_status: 'error', sync_message: 'Vobiz could not read the application: gone' });

    fetchMock.mockResolvedValueOnce(answer(200, remote('v1', 'crm_calls')));
    expect((await checkTelephonyApps('u2')).apps.find((a) => a.id === id)?.sync_status).toBe('in_sync');
  });

  it('previews a first push (everything) and a later one (live diff) without changing Vobiz', async () => {
    const saved = await saveTelephonyApp(crmInput);
    const first = await previewTelephonyApp(String(saved.id));
    expect(first).toMatchObject({ env: 'staging', creates: true, problem: null, production_warning: false });
    expect(first.changes).toHaveLength(9);

    const id = await pushed();
    fetchMock.mockResolvedValueOnce(answer(200, { ...remote('v1', 'crm_calls'), app_name: 'old' }));
    const later = await previewTelephonyApp(id);
    expect(later).toMatchObject({ creates: false, changes: [{ field: 'name', local: 'duncit-staging-crm_calls', remote: 'old' }] });
    expect(call(0).method).toBe('GET');

    fetchMock.mockResolvedValueOnce(answer(500, {}));
    await expect(previewTelephonyApp(id)).rejects.toThrow(/could not read the application/);
  });

  it('warns on production and names the guard problem', async () => {
    const saved = await saveTelephonyApp({ ...crmInput, answer_override: `${STAGING}/a` });
    env.TWILIO_WEBHOOK_BASE_URL = PROD;
    expect(await previewTelephonyApp(String(saved.id))).toMatchObject({ env: 'production', production_warning: true, problem: expect.stringMatching(/staging address/) });
  });
});

describe('numbers', () => {
  it('lists numbers with the Duncit app they answer with', async () => {
    const id = String((await saveTelephonyApp(crmInput)).id);
    await TelephonyAppModel.updateOne({ _id: id }, { remote_app_id: 'v1' });
    fetchMock.mockResolvedValueOnce(answer(200, { items: [{ e164: '+911', application_id: 'v1' }, { e164: '+912', application_id: '' }] }));
    expect(await telephonyNumbers()).toEqual([
      { number: '+911', remote_app_id: 'v1', app_id: id, app_name: 'duncit-staging-crm_calls' },
      { number: '+912', remote_app_id: null, app_id: null, app_name: null },
    ]);
    fetchMock.mockResolvedValueOnce(answer(500, {}));
    await expect(telephonyNumbers()).rejects.toThrow(/numbers could not be read/);
  });

  it('attaches and detaches only with a confirmation, moving the number between apps', async () => {
    const a = String((await saveTelephonyApp(crmInput)).id);
    const b = String((await saveTelephonyApp({ purpose: 'inbound_support', name: 'sup' })).id);
    await expect(attachTelephonyNumber('+911', a, undefined)).rejects.toThrow(/confirm it first/);
    await expect(attachTelephonyNumber('+911', a, true)).rejects.toThrow(/Push the application/);
    await TelephonyAppModel.updateOne({ _id: a }, { remote_app_id: 'v1', attached_numbers: ['+911'] });
    await TelephonyAppModel.updateOne({ _id: b }, { remote_app_id: 'v2' });

    fetchMock.mockResolvedValueOnce(answer(200, {})).mockResolvedValueOnce(answer(200, { items: [{ e164: '+911', application_id: 'v2' }] }));
    expect((await attachTelephonyNumber('+911', b, true))[0]).toMatchObject({ app_id: b });
    expect(call(0)).toEqual({ url: `${API}/numbers/%2B911/application`, method: 'POST', body: { application_id: 'v2' } });
    expect((await TelephonyAppModel.findById(a).lean())?.attached_numbers).toEqual([]);
    expect((await TelephonyAppModel.findById(b).lean())?.attached_numbers).toEqual(['+911']);

    await expect(detachTelephonyNumber('+911', false)).rejects.toThrow(/confirm it first/);
    fetchMock.mockResolvedValueOnce(answer(204, {})).mockResolvedValueOnce(answer(200, { items: [{ e164: '+911' }] }));
    expect((await detachTelephonyNumber('+911', true))[0].app_id).toBeNull();
    expect(call(2).method).toBe('DELETE');
    expect((await TelephonyAppModel.findById(b).lean())?.attached_numbers).toEqual([]);
  });

  it('passes on a refused attach or detach', async () => {
    const a = String((await saveTelephonyApp(crmInput)).id);
    await TelephonyAppModel.updateOne({ _id: a }, { remote_app_id: 'v1' });
    fetchMock.mockResolvedValue(answer(400, { error: 'nope' }));
    await expect(attachTelephonyNumber('+911', a, true)).rejects.toThrow('Vobiz could not attach the number: nope');
    await expect(detachTelephonyNumber('+911', true)).rejects.toThrow('Vobiz could not detach the number: nope');
  });
});

describe('who may manage Vobiz applications', () => {
  const { Query, Mutation } = telephonyAppResolvers;
  const tech = () => makeContext({ roles: ['TECH_MANAGER'] });
  const crmManager = () => makeContext({ roles: ['CRM_MANAGER'] });

  it('lets Tech managers in', async () => {
    expect((await Query.telephonyApps({}, {}, tech())).apps).toHaveLength(3);
    const saved = await Mutation.saveTelephonyApp({}, { input: crmInput }, tech());
    await expect(Mutation.pushTelephonyApp({}, { id: String(saved.id) }, tech())).rejects.toThrow(/confirm/);
    await expect(Mutation.attachTelephonyNumber({}, { number: '+1', app_id: String(saved.id) }, tech())).rejects.toThrow(/confirm/);
    await expect(Mutation.detachTelephonyNumber({}, { number: '+1' }, tech())).rejects.toThrow(/confirm/);
    fetchMock.mockResolvedValue(answer(200, { objects: [], items: [] }));
    expect(await Query.telephonyNumbers({}, {}, tech())).toEqual([]);
    expect((await Query.previewTelephonyApp({}, { id: String(saved.id) }, tech())).creates).toBe(true);
    expect((await Mutation.importTelephonyApps({}, {}, tech())).imported).toBe(0);
    expect((await Mutation.checkTelephonyApps({}, {}, tech())).apps).toHaveLength(3);
    const probe = await Query.testTelephonyApp({}, { id: String(saved.id) }, tech());
    expect(probe.checks.map((c) => c.name)).toEqual(['answer', 'hangup', 'fallback']);
  });

  it('keeps everyone else out', async () => {
    const calls: [string, () => unknown][] = [
      ['telephonyApps', () => Query.telephonyApps({}, {}, crmManager())],
      ['previewTelephonyApp', () => Query.previewTelephonyApp({}, { id: 'x' }, crmManager())],
      ['telephonyNumbers', () => Query.telephonyNumbers({}, {}, crmManager())],
      ['testTelephonyApp', () => Query.testTelephonyApp({}, { id: 'x' }, crmManager())],
      ['saveTelephonyApp', () => Mutation.saveTelephonyApp({}, { input: crmInput }, crmManager())],
      ['importTelephonyApps', () => Mutation.importTelephonyApps({}, {}, crmManager())],
      ['checkTelephonyApps', () => Mutation.checkTelephonyApps({}, {}, crmManager())],
      ['pushTelephonyApp', () => Mutation.pushTelephonyApp({}, { id: 'x', confirm: true }, crmManager())],
      ['attachTelephonyNumber', () => Mutation.attachTelephonyNumber({}, { number: '+1', app_id: 'x', confirm: true }, crmManager())],
      ['detachTelephonyNumber', () => Mutation.detachTelephonyNumber({}, { number: '+1', confirm: true }, crmManager())],
    ];
    for (const [, run] of calls) expect(run).toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
