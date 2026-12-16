/**
 * Choosing the carrier and placing a call through Vobiz: the default carrier
 * rule, refusals that name what is missing, the call log written before the
 * dial (FAILED when Vobiz refuses), and the signed stream token.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@modules/crm/communicationLog/communicationLog.service', () => ({
  communicationLogService: { create: jest.fn(), update: jest.fn() },
}));
jest.mock('@modules/crm/callPrompt/callPrompt.service', () => ({ callPromptService: { resolveContext: jest.fn() } }));
jest.mock('../../webhookBase', () => ({ getWebhookBaseUrl: jest.fn(async () => 'https://server.test') }));
jest.mock('../../events/callEvent.service', () => ({ callEventService: { record: jest.fn() } }));
jest.mock('../../vobiz/vobiz.api', () => ({ placeVobizCall: jest.fn() }));
jest.mock('@modules/access/user/user.model', () => ({ UserModel: { findById: jest.fn(() => ({ lean: async () => null })) } }));
// The pushed CRM calls application (in-app calling); none unless a test says so.
const mockAppRow = jest.fn(async (): Promise<{ remote_app_id: string } | null> => null);
jest.mock('../../telephony/telephonyApp.model', () => ({
  TelephonyAppModel: { findOne: jest.fn(() => ({ sort: () => ({ select: () => ({ lean: () => mockAppRow() }) }) })) },
}));

import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { UserModel } from '@modules/access/user/user.model';
import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { callPromptService } from '@modules/crm/callPrompt/callPrompt.service';
import { callEventService } from '../../events/callEvent.service';
import { placeVobizCall } from '../../vobiz/vobiz.api';
import { defaultCallProvider, isCallProvider, providerOfLog, resolveCallProvider } from '../../call.provider';
import { signedStreamUrl, startVobizAiCall, startVobizPortalCall, verifyStreamToken, vobizUrls } from '../../vobiz/vobiz.calls';
import { crmAiCallOptions, crmCallSetup } from '../../call.setup';

const mockEnv = getRuntimeEnvValue as jest.Mock;
const mockCreate = communicationLogService.create as jest.Mock;
const mockUpdate = communicationLogService.update as jest.Mock;
const mockPlace = placeVobizCall as jest.Mock;
const mockPrompt = callPromptService.resolveContext as jest.Mock;
const mockEvent = callEventService.record as jest.Mock;

const TWILIO_KEYS = { TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't', TWILIO_PHONE_NUMBER: '+14155550100' };
const VOBIZ_KEYS = { VOBIZ_AUTH_ID: 'MA_1', VOBIZ_AUTH_TOKEN: 'v', VOBIZ_PHONE_NUMBER: '+918071000000' };
let env: Record<string, string> = {};
const LOG_ID = '65f0000000000000000000aa';
const lead = { entity_type: 'VENUE_LEAD' as const, entity_id: '65f0000000000000000000bb', to: '9876543210', user_id: 'u1', contact_name: 'Cafe' };

beforeEach(() => {
  jest.clearAllMocks();
  env = {};
  mockEnv.mockImplementation(async (key: string) => env[key] ?? '');
  mockCreate.mockResolvedValue({ id: LOG_ID });
  mockUpdate.mockImplementation(async (id: string, patch: Record<string, unknown>) => ({ id, ...patch }));
});

describe('choosing the carrier', () => {
  it('uses Vobiz when it is set up and preferred (unset counts as preferred)', async () => {
    env = { ...TWILIO_KEYS, ...VOBIZ_KEYS };
    expect(await defaultCallProvider()).toBe('VOBIZ');
  });

  it('keeps Twilio as the default when Vobiz is switched off as preferred', async () => {
    env = { ...TWILIO_KEYS, ...VOBIZ_KEYS, VOBIZ_PREFERRED: 'false' };
    expect(await defaultCallProvider()).toBe('TWILIO');
  });

  it('uses whichever one is set up, and none when neither is', async () => {
    env = { ...VOBIZ_KEYS, VOBIZ_PREFERRED: 'false' };
    expect(await defaultCallProvider()).toBe('VOBIZ');
    env = { ...TWILIO_KEYS };
    expect(await defaultCallProvider()).toBe('TWILIO');
    env = {};
    expect(await defaultCallProvider()).toBeNull();
    expect(await resolveCallProvider(null)).toBe('TWILIO');
  });

  it('honours a carrier the agent named, and reads a log’s carrier (old logs are Twilio)', async () => {
    env = { ...TWILIO_KEYS };
    expect(await resolveCallProvider('VOBIZ')).toBe('VOBIZ');
    expect(isCallProvider('vobiz')).toBe(false);
    expect(providerOfLog({ provider: 'VOBIZ' })).toBe('VOBIZ');
    expect(providerOfLog({})).toBe('TWILIO');
    expect(providerOfLog(null)).toBe('TWILIO');
  });
});

describe('crmCallSetup', () => {
  it('describes the default carrier at the top level and lists both', async () => {
    env = { ...TWILIO_KEYS, ...VOBIZ_KEYS, VOBIZ_AGENT_PHONE_NUMBER: '9800000001' };
    const setup = await crmCallSetup('u1', true);
    expect(setup).toMatchObject({ configured: true, provider: 'VOBIZ', from_number: '+918071000000', agent_number: '+919800000001', agent_source: 'CONFIG', can_configure: true });
    expect(setup.providers.map((p) => [p.provider, p.configured, p.supports_hold, p.realtime_ai])).toEqual([
      ['TWILIO', true, true, false],
      ['VOBIZ', true, false, true],
    ]);
    // Vobiz is set up but its CRM calls application is not pushed yet.
    expect(setup.in_app_available).toBe(false);
  });

  it('offers talking from the browser once Vobiz and its CRM calls application are both ready', async () => {
    mockAppRow.mockResolvedValueOnce({ remote_app_id: '12345678901234567' });
    env = { ...VOBIZ_KEYS };
    expect(await crmCallSetup('u1', false)).toMatchObject({ provider: 'VOBIZ', in_app_available: true });
  });

  it('rings the caller’s own profile phone when the VOBIZ entry has no shared agent number', async () => {
    env = { ...VOBIZ_KEYS };
    (UserModel.findById as jest.Mock).mockReturnValueOnce({ lean: async () => ({ auth: { phone: { number: '9000000009', extension: '+91' } } }) });
    expect(await crmCallSetup('u1', true)).toMatchObject({ provider: 'VOBIZ', agent_number: '+919000000009', agent_source: 'PROFILE' });
  });

  it('reports Twilio’s missing fields when nothing is set up (what older clients show)', async () => {
    const setup = await crmCallSetup('u1', false);
    expect(setup).toMatchObject({ configured: false, provider: null, missing: ['account_sid', 'auth_token', 'phone_number'], in_app_available: false });
    expect(setup.providers[1].missing).toEqual(['auth_id', 'auth_token', 'phone_number']);
  });

  it('offers real-time AI only with Vobiz and the Servam key, with the model’s voices', async () => {
    env = { ...VOBIZ_KEYS };
    expect(await crmAiCallOptions()).toMatchObject({ realtime_available: false, tts_model: 'bulbul:v3', default_voice: 'priya' });
    env = { ...VOBIZ_KEYS, SERVAM_AI_API_KEY: 'sk' };
    const options = await crmAiCallOptions();
    expect(options.realtime_available).toBe(true);
    expect(options.voices).toContain('shubh');
  });
});

describe('startVobizPortalCall', () => {
  it('refuses with VOBIZ_NOT_CONFIGURED and writes no log', async () => {
    const res = await startVobizPortalCall(lead);
    expect(res).toMatchObject({ ok: false, code: 'VOBIZ_NOT_CONFIGURED' });
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('refuses a call with no agent number anywhere', async () => {
    env = { ...VOBIZ_KEYS };
    expect(await startVobizPortalCall(lead)).toMatchObject({ ok: false, code: 'NO_AGENT_NUMBER' });
  });

  it('refuses an invalid lead number', async () => {
    env = { ...VOBIZ_KEYS };
    expect(await startVobizPortalCall({ ...lead, to: '12', agent_number: '9800000001' })).toMatchObject({ ok: false, code: 'INVALID_CONTACT_NUMBER' });
  });

  it('logs the call on the lead, then rings the agent’s phone first with path-based callbacks', async () => {
    env = { ...VOBIZ_KEYS };
    mockPlace.mockResolvedValue({ ok: true, callUuid: 'uuid-1' });
    const res = await startVobizPortalCall({ ...lead, agent_number: '9800000001' });
    expect(res).toMatchObject({ ok: true, code: null });
    // The lead's number is kept for the bridge; the clock waits for the lead to answer.
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        provider_name: 'vobiz',
        contact_value: '+919876543210',
        metadata: expect.objectContaining({
          mode: 'PORTAL',
          provider: 'VOBIZ',
          bridge: 'AGENT_FIRST',
          answer_on_bridge: true,
          a_leg: 'AGENT',
          call_phase: 'AGENT_RINGING',
          agent_number: '+919800000001',
          lead_number: '+919876543210',
        }),
      })
    );
    expect(mockPlace).toHaveBeenCalledWith(
      expect.objectContaining({ authId: 'MA_1' }),
      expect.objectContaining({
        from: '+918071000000',
        to: '+919800000001',
        answerUrl: `https://server.test/vobiz/answer/portal/${LOG_ID}`,
        hangupUrl: `https://server.test/vobiz/hangup/${LOG_ID}`,
      })
    );
    expect(mockUpdate).toHaveBeenCalledWith(LOG_ID, { external_id: 'uuid-1' });
  });

  it('falls back to the VOBIZ entry’s shared phone for an agent with no profile phone', async () => {
    env = { ...VOBIZ_KEYS, VOBIZ_AGENT_PHONE_NUMBER: '9800000002' };
    mockPlace.mockResolvedValue({ ok: true, callUuid: 'uuid-1' });
    await startVobizPortalCall(lead);
    expect(mockPlace.mock.calls[0][1].to).toBe('+919800000002');
  });

  it('marks the log FAILED with Vobiz’s reason when the dial is refused', async () => {
    env = { ...VOBIZ_KEYS };
    mockPlace.mockResolvedValue({ ok: false, message: 'Vobiz refused the call: Out of credits', status: 402 });
    const res = await startVobizPortalCall({ ...lead, agent_number: '9800000001' });
    expect(res).toMatchObject({ ok: false, code: 'VOBIZ_REJECTED', message: 'Vobiz refused the call: Out of credits' });
    expect(mockUpdate).toHaveBeenCalledWith(LOG_ID, { status: 'FAILED', error_message: 'Vobiz refused the call: Out of credits' });
    expect(mockEvent).toHaveBeenCalledWith(expect.objectContaining({ kind: 'ERROR', level: 'ERROR', provider: 'VOBIZ' }));
  });

  it('records a thrown network error the same way', async () => {
    env = { ...VOBIZ_KEYS };
    mockPlace.mockRejectedValue(new Error('socket hang up'));
    expect(await startVobizPortalCall({ ...lead, agent_number: '9800000001' })).toMatchObject({ ok: false, code: 'VOBIZ_REJECTED', message: 'socket hang up' });
  });
});

describe('startVobizAiCall', () => {
  it('refuses a missing script before anything else', async () => {
    mockPrompt.mockResolvedValue(null);
    expect(await startVobizAiCall({ ...lead, prompt_id: 'p1' })).toMatchObject({ ok: false, code: 'PROMPT_MISSING' });
  });

  it('logs a real-time AI call with its model, voice and language, and answers on the ai route', async () => {
    env = { ...VOBIZ_KEYS };
    mockPrompt.mockResolvedValue({ id: 'p1', name: 'Venue pitch', context: 'ctx', language: 'hi-IN' });
    mockPlace.mockResolvedValue({ ok: true, callUuid: 'uuid-2' });
    await startVobizAiCall({ ...lead, prompt_id: 'p1', voice: 'shubh', ai_model: 'gpt-x' });
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: 'AI Call · Venue pitch',
        metadata: expect.objectContaining({ mode: 'AI', provider: 'VOBIZ', engine: 'REALTIME', voice: 'shubh', ai_model: 'gpt-x', language: 'hi-IN' }),
      })
    );
    expect(mockPlace.mock.calls[0][1].answerUrl).toBe(`https://server.test/vobiz/answer/ai/${LOG_ID}`);
  });
});

describe('stream tokens', () => {
  it('signs one call and kind, and refuses anything forged', () => {
    const url = new URL(signedStreamUrl('https://server.test', LOG_ID, 'AI'));
    expect(url.protocol).toBe('wss:');
    expect(url.pathname).toBe('/vobiz/stream');
    expect(verifyStreamToken(url.searchParams.get('token') ?? '')).toEqual({ logId: LOG_ID, kind: 'AI' });
    expect(verifyStreamToken('forged.token')).toBeNull();
    expect(vobizUrls('https://s', 'L').recording).toBe('https://s/vobiz/recording/L');
    expect(vobizUrls('https://s', 'L').dialEvent).toBe('https://s/vobiz/dial-event/L');
    expect(vobizUrls('https://s', 'L').notice).toBe('https://s/vobiz/notice/L');
  });
});
