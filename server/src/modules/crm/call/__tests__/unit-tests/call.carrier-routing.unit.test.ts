/**
 * Routing existing call entry points through the right carrier: a Vobiz
 * pick (or default) never touches Twilio, a Vobiz log is reconciled and
 * controlled through Vobiz (End only: its bridge has no mute or hold), the
 * Twilio AI call honours the picked model, Vobiz's own status words map like
 * Twilio's, and a privately stored recording is transcribed off disk.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@modules/crm/communicationLog/communicationLog.service', () => ({
  communicationLogService: { get: jest.fn(), getMetadata: jest.fn(), update: jest.fn(), create: jest.fn() },
}));
jest.mock('@modules/crm/callPrompt/callPrompt.service', () => ({ callPromptService: { resolveContext: jest.fn() } }));
jest.mock('@services/openai/openai.service', () => ({ openaiService: { chat: jest.fn() } }));
jest.mock('@services/servam/servam.service', () => ({ servamService: { tts: jest.fn() } }));
jest.mock('../../call.provider', () => ({ ...jest.requireActual('../../call.provider'), resolveCallProvider: jest.fn() }));
jest.mock('../../vobiz/vobiz.calls', () => ({ startVobizAiCall: jest.fn(), startVobizPortalCall: jest.fn() }));
jest.mock('../../vobiz/vobiz.lifecycle', () => ({ reconcileVobiz: jest.fn(), endVobizCall: jest.fn() }));
jest.mock('../../call.config', () => ({ ...jest.requireActual('../../call.config'), twilioCreds: jest.fn(), twilioApi: jest.fn() }));
jest.mock('@modules/ai/speech/job/speech.jobs', () => ({ enqueueTranscription: jest.fn() }));

import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { callPromptService } from '@modules/crm/callPrompt/callPrompt.service';
import { openaiService } from '@services/openai/openai.service';
import { enqueueTranscription } from '@modules/ai/speech/job/speech.jobs';
import { resolveCallProvider } from '../../call.provider';
import { startVobizAiCall, startVobizPortalCall } from '../../vobiz/vobiz.calls';
import { endVobizCall, reconcileVobiz } from '../../vobiz/vobiz.lifecycle';
import { twilioApi, twilioCreds } from '../../call.config';
import { callService } from '../../call.service';
import { controlCall } from '../../call.conference';
import { mapTwilioStatus } from '../../call.twiml';
import { requestCallTranscript } from '../../call.speech.request';

const mocks = {
  provider: resolveCallProvider as jest.Mock,
  vobizAi: startVobizAiCall as jest.Mock,
  vobizPortal: startVobizPortalCall as jest.Mock,
  reconcile: reconcileVobiz as jest.Mock,
  end: endVobizCall as jest.Mock,
  creds: twilioCreds as jest.Mock,
  api: twilioApi as jest.Mock,
  get: communicationLogService.get as jest.Mock,
  meta: communicationLogService.getMetadata as jest.Mock,
  chat: openaiService.chat as jest.Mock,
  prompt: callPromptService.resolveContext as jest.Mock,
};
const lead = { entity_type: 'HOST_LEAD' as const, entity_id: '65f0000000000000000000bb', to: '9800000000', user_id: 'u1' };

beforeEach(() => jest.clearAllMocks());

describe('placing calls', () => {
  it('sends a Vobiz portal call to Vobiz without reading Twilio', async () => {
    mocks.provider.mockResolvedValue('VOBIZ');
    mocks.vobizPortal.mockResolvedValue({ ok: true, code: null });
    await expect(callService.startPortalCall({ ...lead, provider: 'VOBIZ' })).resolves.toEqual({ ok: true, code: null });
    expect(mocks.provider).toHaveBeenCalledWith('VOBIZ');
    expect(mocks.vobizPortal).toHaveBeenCalledWith(expect.objectContaining({ to: '9800000000' }));
    expect(mocks.creds).not.toHaveBeenCalled();
  });

  it('sends a Vobiz AI call to the real-time agent', async () => {
    mocks.provider.mockResolvedValue('VOBIZ');
    mocks.vobizAi.mockResolvedValue({ ok: true });
    await callService.startAiCall({ ...lead, prompt_id: 'p1', ai_model: 'gpt-x' });
    expect(mocks.vobizAi).toHaveBeenCalledWith(expect.objectContaining({ prompt_id: 'p1', ai_model: 'gpt-x' }));
    expect(mocks.prompt).not.toHaveBeenCalled();
  });

  it('keeps Twilio calls on Twilio (refusing when it is not set up)', async () => {
    mocks.provider.mockResolvedValue('TWILIO');
    mocks.creds.mockResolvedValue(null);
    await expect(callService.startPortalCall(lead)).resolves.toMatchObject({ ok: false, code: 'TWILIO_NOT_CONFIGURED' });
    mocks.prompt.mockResolvedValue({ id: 'p1', name: 'P', context: 'c', language: 'auto' });
    await expect(callService.startAiCall({ ...lead, prompt_id: 'p1' })).resolves.toMatchObject({ ok: false, code: 'TWILIO_NOT_CONFIGURED' });
    expect(mocks.vobizPortal).not.toHaveBeenCalled();
  });
});

describe('the Twilio AI turn', () => {
  it('asks the model the agent picked for this call', async () => {
    mocks.meta.mockResolvedValue({ prompt_id: 'p1', ai_model: 'gpt-x', ai_history: [] });
    mocks.prompt.mockResolvedValue({ id: 'p1', context: 'ctx', language: 'auto' });
    mocks.chat.mockResolvedValue({ ok: false, disabled: true });
    await callService.handleAiTurn({ log_id: 'L1', speech: 'hello', base_url: 'https://s' });
    expect(mocks.chat).toHaveBeenCalledWith(expect.objectContaining({ model: 'gpt-x' }));
    mocks.meta.mockResolvedValue({ prompt_id: 'p1', ai_history: [] });
    await callService.handleAiTurn({ log_id: 'L1', speech: 'hello', base_url: 'https://s' });
    expect(mocks.chat).toHaveBeenLastCalledWith(expect.objectContaining({ model: undefined }));
  });
});

describe('reconcile and control of a Vobiz call', () => {
  it('reconciles a Vobiz log through Vobiz', async () => {
    mocks.get.mockResolvedValue({ type: 'CALL', status: 'RINGING', external_id: 'u1' });
    mocks.meta.mockResolvedValue({ provider: 'VOBIZ' });
    mocks.reconcile.mockResolvedValue({ ok: true, message: 'Synced', status: 'COMPLETED', terminal: true });
    await expect(callService.reconcile('L1')).resolves.toMatchObject({ status: 'COMPLETED' });
    expect(mocks.creds).not.toHaveBeenCalled();
  });

  it('ends a Vobiz call but refuses mute and hold', async () => {
    mocks.get.mockResolvedValue({ type: 'CALL', status: 'IN_PROGRESS', external_id: 'u1' });
    mocks.meta.mockResolvedValue({ provider: 'VOBIZ' });
    await expect(controlCall('L1', 'MUTE')).resolves.toMatchObject({ ok: false, message: 'Mute and hold are not available on Vobiz calls.' });
    await expect(controlCall('L1', 'HOLD')).resolves.toMatchObject({ ok: false });
    mocks.end.mockResolvedValueOnce(true);
    await expect(controlCall('L1', 'END')).resolves.toMatchObject({ ok: true, message: 'Ending the call' });
    mocks.end.mockResolvedValueOnce(false);
    await expect(controlCall('L1', 'END')).resolves.toMatchObject({ ok: false, message: 'Vobiz could not end the call. Try again.' });
    expect(mocks.api).not.toHaveBeenCalled();
  });
});

describe('carrier status words and recordings', () => {
  it('maps Vobiz cancel and timeout like Twilio canceled and no-answer', () => {
    expect(mapTwilioStatus('cancel')).toBe('FAILED');
    expect(mapTwilioStatus('timeout')).toBe('NO_ANSWER');
    expect(mapTwilioStatus('canceled')).toBe('FAILED');
  });

  it('transcribes a privately stored recording from disk, other recordings by address', async () => {
    await requestCallTranscript({ log_id: 'L1', recording_url: 'https://server.test/upload/private/x.mp3', recording_file_id: 'vps-private:x.mp3', mode: 'AI', requested_by: 'u1' });
    expect(enqueueTranscription).toHaveBeenLastCalledWith(expect.objectContaining({ media: { kind: 'PRIVATE_FILE', value: 'vps-private:x.mp3' } }));
    await requestCallTranscript({ log_id: 'L1', recording_url: 'https://api.twilio.com/rec/1.mp3', mode: 'PORTAL', requested_by: 'u1' });
    expect(enqueueTranscription).toHaveBeenLastCalledWith(expect.objectContaining({ media: { kind: 'TWILIO', value: 'https://api.twilio.com/rec/1.mp3' } }));
  });

  it('asks for every call recording language by language, for calls that switch between Hindi and English', async () => {
    await requestCallTranscript({ log_id: 'L2', recording_url: 'https://server.test/upload/rec.m4a', mode: 'DEVICE', requested_by: 'u1' });
    expect(enqueueTranscription).toHaveBeenLastCalledWith(expect.objectContaining({ integration: 'crm_device_call', options: { language: 'mixed' } }));
  });
});
