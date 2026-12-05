/**
 * Every campaign send leaves exactly one API log row — sent, refused by
 * AiSensy, or never answered — carrying what was asked, what came back and the
 * ids a reader searches by. The row's redaction and storage are the log
 * service's own (aisensy.logs.int.test.ts); here, what the send reports to it.
 */
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { postJson } from '../../aisensy.transport';
import { recordApiCall } from '../../aisensy.logs.service';
import { sendCampaign, type CampaignMessage } from '../../aisensy.gateway';

jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@modules/platform/envEntry/envEntry.service', () => ({ envEntryService: { resolveRuntime: jest.fn() } }));
jest.mock('../../aisensy.transport', () => ({ postJson: jest.fn() }));
jest.mock('../../aisensy.logs.service', () => ({ recordApiCall: jest.fn() }));

const ENDPOINT = 'https://backend.aisensy.com/campaign/t1/api/v2';
const post = postJson as jest.Mock;
const record = recordApiCall as jest.Mock;
const message = (over: Partial<CampaignMessage> = {}): CampaignMessage => ({
  campaign_name: 'welcome', destination: '919876543210', user_name: 'Asha', template_params: ['Asha'], ...over,
});
const onlyRow = () => {
  expect(record).toHaveBeenCalledTimes(1);
  return record.mock.calls[0][0];
};

beforeEach(() => {
  jest.resetAllMocks();
  (getRuntimeEnvValue as jest.Mock).mockImplementation(async (key: string) => (key === 'AISENSY_API_KEY' ? 'secret-key' : ''));
});

it('records a sent message with its request, answer, message id and who asked', async () => {
  const answer = { success: 'true', submitted_message_id: 'mid-1' };
  post.mockResolvedValue({ ok: true, status: 200, data: answer });

  await expect(sendCampaign(message({ actor_id: 'u1' }))).resolves.toBe('mid-1');

  expect(onlyRow()).toEqual({
    operation: 'campaign.send',
    method: 'POST',
    url: ENDPOINT,
    duration_ms: expect.any(Number),
    request: expect.objectContaining({ apiKey: 'secret-key', campaignName: 'welcome', destination: '919876543210' }),
    actor_id: 'u1',
    account: undefined,
    campaign_name: 'welcome',
    ok: true,
    status_code: 200,
    response: answer,
    message_id: 'mid-1',
  });
});

it('records a refusal with the status and the reason the caller is given', async () => {
  post.mockResolvedValue({ ok: false, status: 400, data: { message: 'Campaign does not exist.' } });

  await expect(sendCampaign(message({ account: null }))).rejects.toThrow('AiSensy error: Campaign does not exist. (HTTP 400)');

  expect(onlyRow()).toMatchObject({
    ok: false,
    status_code: 400,
    error: 'AiSensy error: Campaign does not exist. (HTTP 400)',
    response: { message: 'Campaign does not exist.' },
    account: null,
  });
});

it('records an HTTP 200 that AiSensy itself reports as unsuccessful as a failure', async () => {
  post.mockResolvedValue({ ok: true, status: 200, data: { success: 'false', message: 'Invalid Number' } });

  await expect(sendCampaign(message())).rejects.toThrow('Invalid Number');

  expect(onlyRow()).toMatchObject({ ok: false, status_code: 200, error: 'AiSensy error: Invalid Number (HTTP 200)' });
});

it('records a send that never got an answer, with no status, and still throws the transport error', async () => {
  const failure = new Error('Could not reach AiSensy after 3 attempt(s): ECONNREFUSED');
  post.mockRejectedValue(failure);

  await expect(sendCampaign(message())).rejects.toBe(failure);

  const row = onlyRow();
  expect(row).toMatchObject({ ok: false, status_code: null, error: failure.message, campaign_name: 'welcome' });
  expect(row).not.toHaveProperty('response');
});

it('records something thrown that is not an Error as its text', async () => {
  post.mockRejectedValue('socket hang up');

  await expect(sendCampaign(message())).rejects.toBe('socket hang up');

  expect(onlyRow()).toMatchObject({ ok: false, status_code: null, error: 'socket hang up' });
});

it('records nothing when the send is refused before any call is made', async () => {
  (getRuntimeEnvValue as jest.Mock).mockResolvedValue('');

  await expect(sendCampaign(message())).rejects.toThrow('not configured');

  expect(post).not.toHaveBeenCalled();
  expect(record).not.toHaveBeenCalled();
});
