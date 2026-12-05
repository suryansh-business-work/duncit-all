/**
 * Every Project API round trip leaves exactly one API log row, whatever came
 * back: an answer, an error status, a body that is not JSON, or no answer at
 * all. The network is faked at `fetch`; the log service is replaced so what
 * the reader reports to it can be read back.
 */
const mockEnv: Record<string, string> = {};
jest.mock('@config/runtimeEnv', () => ({
  getRuntimeEnvValue: jest.fn(async (key: string) => mockEnv[key] ?? ''),
}));
jest.mock('../../aisensy.logs.service', () => ({ recordApiCall: jest.fn() }));

import { recordApiCall } from '../../aisensy.logs.service';
import { createCampaign, createTemplate, deleteTemplate, projectRequest } from '../../aisensy.project';

const PROJECT_ID = 'a1b2c3d4e5f6a1b2c3d4e5f6';
const BASE = `https://apis.aisensy.com/project-apis/v1/project/${PROJECT_ID}`;
const record = recordApiCall as jest.Mock;
const fetchMock = jest.fn();
const realFetch = global.fetch;

const reply = (body: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
});
const onlyRow = () => {
  expect(record).toHaveBeenCalledTimes(1);
  return record.mock.calls[0][0];
};

beforeEach(() => {
  mockEnv.AISENSY_PROJECT_ID = PROJECT_ID;
  mockEnv.AISENSY_PROJECT_API_KEY = 'project-key';
  fetchMock.mockReset();
  record.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});

afterAll(() => {
  global.fetch = realFetch;
});

it('records a read with its operation, path, status and answer', async () => {
  fetchMock.mockResolvedValue(reply({ data: [] }));

  await projectRequest('wa_template/?limit=100&skip=0');

  expect(onlyRow()).toEqual({
    operation: 'template.list',
    method: 'GET',
    url: `${BASE}/wa_template/?limit=100&skip=0`,
    duration_ms: expect.any(Number),
    request: undefined,
    account: undefined,
    campaign_id: '',
    campaign_name: '',
    template_id: '',
    template_name: '',
    message_id: '',
    ok: true,
    status_code: 200,
    error: '',
    response: '{"data":[]}',
  });
});

it('records a template create with the body sent and the template name to search by', async () => {
  fetchMock.mockResolvedValue(reply({ name: 'welcome_v2', status: 'PENDING' }));

  await createTemplate({ name: 'welcome_v2', category: 'UTILITY', language: 'en', type: 'TEXT', body: 'Hi {{1}}', sample: 'Hi Asha' });

  expect(onlyRow()).toMatchObject({
    operation: 'template.create',
    method: 'POST',
    request: expect.objectContaining({ name: 'welcome_v2', sample_text: 'Hi [Asha]' }),
    template_name: 'welcome_v2',
    ok: true,
  });
});

it('records a campaign create and a template delete by their names and ids', async () => {
  fetchMock.mockResolvedValue(reply({}));

  await createCampaign('welcome_v2', 'welcome');
  await deleteTemplate('tpl-1');

  expect(record.mock.calls.map(([row]) => row)).toEqual([
    expect.objectContaining({ operation: 'campaign.create', campaign_name: 'welcome', template_name: 'welcome_v2' }),
    expect.objectContaining({ operation: 'template.delete', method: 'DELETE', template_id: 'tpl-1' }),
  ]);
});

it('records a session send with the message id AiSensy answered', async () => {
  fetchMock.mockResolvedValue(reply({ messages: [{ id: 'wamid.7' }] }));

  await projectRequest('messages', { to: '919876543210', type: 'text' });

  expect(onlyRow()).toMatchObject({ operation: 'message.send', message_id: 'wamid.7', request: { to: '919876543210', type: 'text' } });
});

it('records an error status as a failure and still throws the reader’s own message', async () => {
  fetchMock.mockResolvedValue(reply('Not found', 404));

  await expect(projectRequest('campaigns', { skip: 0 })).rejects.toThrow(`AiSensy Project API: POST ${BASE}/campaigns → HTTP 404 Not found`);

  expect(onlyRow()).toMatchObject({ operation: 'campaign.list', ok: false, status_code: 404, error: 'HTTP 404', response: 'Not found' });
});

it('records an answer that is not JSON as it came, then refuses it', async () => {
  fetchMock.mockResolvedValue(reply('<html>oops</html>'));

  await expect(projectRequest('')).rejects.toThrow('non-JSON body');

  expect(onlyRow()).toMatchObject({ operation: 'project.get', ok: true, status_code: 200, response: '<html>oops</html>' });
});

it('records a request that never got an answer, with no status and the reason, and rethrows', async () => {
  const failure = Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
  fetchMock.mockRejectedValue(failure);

  await expect(projectRequest(`campaign/audience/c1?limit=1000`)).rejects.toBe(failure);

  expect(onlyRow()).toMatchObject({ operation: 'campaign.audience', campaign_id: 'c1', ok: false, status_code: null, error: 'ECONNREFUSED' });
});

it('records nothing when the credentials are missing and no call is made', async () => {
  delete mockEnv.AISENSY_PROJECT_API_KEY;

  await expect(projectRequest('')).rejects.toThrow('Add the AiSensy Project ID');

  expect(fetchMock).not.toHaveBeenCalled();
  expect(record).not.toHaveBeenCalled();
});
