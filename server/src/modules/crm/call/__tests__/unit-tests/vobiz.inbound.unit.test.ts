/**
 * Incoming Vobiz calls: who rings (the agent who last called the lead, the
 * lead's owner, then the shared Agent Phone), the log on the lead, the AI
 * line, the next agent when one misses, and closing the call on hangup.
 */
jest.mock('@modules/crm/communicationLog/communicationLog.service', () => ({
  communicationLogService: {
    create: jest.fn(),
    get: jest.fn(),
    update: jest.fn(),
    findCallByExternalId: jest.fn(),
    lastCallAgentFor: jest.fn(),
  },
}));
jest.mock('@modules/crm/deviceCall/deviceCall.lookup', () => ({ lookupPhone: jest.fn() }));
jest.mock('@modules/crm/crm/leadModels', () => ({ LEAD_MODELS: { VENUE_LEAD: { findById: jest.fn() } } }));
jest.mock('@modules/crm/callPrompt/callPrompt.service', () => ({ callPromptService: { resolveContext: jest.fn() } }));
jest.mock('../../call.config', () => ({ profilePhone: jest.fn() }));
jest.mock('../../call.socket', () => ({ emitCallStatus: jest.fn() }));
jest.mock('../../events/callEvent.service', () => ({ callEventService: { record: jest.fn() } }));
jest.mock('../../phone', () => ({
  defaultDialCode: jest.fn(async () => '+91'),
  isValidPhone: (n: string) => /^\+\d{10,15}$/.test(n),
  toE164: (n: string) => (n.startsWith('+') ? n : `+91${n}`),
}));
jest.mock('../../telephony/telephonyApp.model', () => ({ TelephonyAppModel: { findOne: jest.fn() } }));
jest.mock('../../vobiz/vobiz.config', () => ({ vobizCreds: jest.fn(), vobizCallSettings: jest.fn() }));
jest.mock('../../vobiz/vobiz.lifecycle', () => ({ applyVobizStatus: jest.fn() }));
jest.mock('../../vobiz/vobiz.inapp', () => ({
  isAppOriginated: jest.requireActual('../../vobiz/vobiz.inapp').isAppOriginated,
  answerInApp: jest.fn(async () => '<Response><Dial/></Response>'),
}));
jest.mock('../../vobiz/vobiz.calls', () => ({
  signedStreamUrl: (base: string, id: string, kind: string) => `wss://x/vobiz/stream?token=${id}.${kind}`,
  vobizUrls: (base: string, id: string) => ({
    dial: `${base}/vobiz/dial/${id}`,
    dialEvent: `${base}/vobiz/dial-event/${id}`,
    recording: `${base}/vobiz/recording/${id}`,
    recordAction: `${base}/vobiz/record-action/${id}`,
    streamStatus: `${base}/vobiz/stream-status/${id}`,
  }),
}));

import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { lookupPhone } from '@modules/crm/deviceCall/deviceCall.lookup';
import { LEAD_MODELS } from '@modules/crm/crm/leadModels';
import { callPromptService } from '@modules/crm/callPrompt/callPrompt.service';
import { profilePhone } from '../../call.config';
import { emitCallStatus } from '../../call.socket';
import { TelephonyAppModel } from '../../telephony/telephonyApp.model';
import { vobizCallSettings, vobizCreds } from '../../vobiz/vobiz.config';
import { applyVobizStatus } from '../../vobiz/vobiz.lifecycle';
import { INBOUND_AI_UNAVAILABLE, INBOUND_NO_ANSWER, INBOUND_SETUP_FAILED, answerInbound, hangupInbound, inboundSteps, nextInboundStep } from '../../vobiz/vobiz.inbound';

const logs = communicationLogService as unknown as Record<string, jest.Mock>;
const lookup = lookupPhone as jest.Mock;
const venue = LEAD_MODELS.VENUE_LEAD as unknown as { findById: jest.Mock };
const phones = profilePhone as jest.Mock;
const emit = emitCallStatus as jest.Mock;
const apps = TelephonyAppModel as unknown as { findOne: jest.Mock };
const prompt = callPromptService.resolveContext as jest.Mock;

const CREDS = { authId: 'MA', authToken: 't', apiBase: 'a', fromNumber: '+918071000000', baseUrl: 'https://s.test' };
const SETTINGS = { record: true, liveTranscription: true, notice: 'This call is recorded.', agentNumber: '+918000000008' };
const LEAD = { entity_type: 'VENUE_LEAD', lead_id: 'lead-1', lead_name: 'Cafe Blue' };
const PHONES: Record<string, string> = { 'agent-last': '+919000000001', 'agent-owner': '+919000000002' };
const FORM = { CallUUID: 'uuid-1', From: '9876543210', To: '+917965862957', Direction: 'inbound' };
const LOG = { id: 'log-1', entity_type: 'VENUE_LEAD', entity_id: 'lead-1', contact_value: '+919876543210', contact_name: 'Cafe Blue', created_by: 'agent-last', mode: 'PORTAL' };

/** The saved application for the dialled number, and the purpose's newest one. */
const stored = (byNumber: Record<string, unknown> | null, byPurpose: Record<string, unknown> | null) =>
  apps.findOne.mockImplementation((query: Record<string, unknown>) => ({ sort: () => ({ lean: async () => ('attached_numbers' in query ? byNumber : byPurpose) }) }));
const owner = (id: string | null) => venue.findById.mockReturnValue({ select: () => ({ lean: async () => (id ? { assigned_user_id: id } : null) }) });

beforeEach(() => {
  (vobizCreds as jest.Mock).mockResolvedValue(CREDS);
  (vobizCallSettings as jest.Mock).mockResolvedValue(SETTINGS);
  lookup.mockResolvedValue({ phone_key: '9876543210', matches: [LEAD] });
  logs.lastCallAgentFor.mockResolvedValue('agent-last');
  owner('agent-owner');
  stored(null, null);
  phones.mockImplementation(async (id: string) => PHONES[id] ?? null);
  logs.findCallByExternalId.mockResolvedValue(null);
  logs.create.mockImplementation(async (input: Record<string, unknown>) => ({ ...LOG, ...input, id: 'log-1' }));
  logs.update.mockImplementation(async (_id: string, patch: Record<string, unknown>) => ({ ...LOG, created_by: patch.created_by ?? LOG.created_by }));
});

describe('inboundSteps', () => {
  it('rings the last caller, then the owner, then the shared phone, each once', async () => {
    const steps = await inboundSteps('crm_calls', LEAD as never, '+918000000008');
    expect(steps).toEqual([
      { user_id: 'agent-last', number: '+919000000001' },
      { user_id: 'agent-owner', number: '+919000000002' },
      { user_id: null, number: '+918000000008' },
    ]);
  });

  it('skips a repeated person or phone, someone with no phone, and a bad shared number', async () => {
    logs.lastCallAgentFor.mockResolvedValue('agent-owner');
    expect(await inboundSteps('crm_calls', LEAD as never, '+919000000002')).toEqual([{ user_id: 'agent-owner', number: '+919000000002' }]);
    logs.lastCallAgentFor.mockResolvedValue('agent-nophone');
    owner(null);
    expect(await inboundSteps('crm_calls', LEAD as never, '12')).toEqual([]);
  });

  it('sends the support line, and an unknown caller, straight to the shared phone', async () => {
    expect(await inboundSteps('inbound_support', LEAD as never, '+918000000008')).toEqual([{ user_id: null, number: '+918000000008' }]);
    expect(await inboundSteps('crm_calls', null, '+918000000008')).toEqual([{ user_id: null, number: '+918000000008' }]);
    expect(logs.lastCallAgentFor).not.toHaveBeenCalled();
  });
});

describe('answerInbound', () => {
  it('logs the call on the lead, shows it to the first agent and rings them after the notice', async () => {
    const xml = await answerInbound('crm_calls', FORM);
    expect(logs.create).toHaveBeenCalledWith(
      expect.objectContaining({
        direction: 'INBOUND',
        entity_type: 'VENUE_LEAD',
        entity_id: 'lead-1',
        contact_value: '+919876543210',
        subject: 'Incoming call',
        status: 'RINGING',
        external_id: 'uuid-1',
        created_by: 'agent-last',
        metadata: expect.objectContaining({ bridge: 'INBOUND', purpose: 'crm_calls', answer_on_bridge: true, a_leg: 'LEAD', route_step: 0 }),
      })
    );
    expect(emit).toHaveBeenCalledWith('agent-last', expect.objectContaining({ status: 'RINGING', direction: 'INBOUND', call_phase: 'AGENT_RINGING', contact_name: 'Cafe Blue' }));
    expect(xml).toContain('<Speak>This call is recorded.</Speak>');
    expect(xml).toContain('<Stream');
    expect(xml).toContain('timeout="30"');
    expect(xml).toContain('<Number>+919000000001</Number>');
    expect(xml).toContain('callbackUrl="https://s.test/vobiz/dial-event/log-1"');
  });

  it('keeps the global settings when Tech saved no application for the line', async () => {
    const xml = await answerInbound('crm_calls', FORM);
    expect(apps.findOne).toHaveBeenNthCalledWith(1, { attached_numbers: '+917965862957' });
    expect(apps.findOne).toHaveBeenNthCalledWith(2, { purpose: 'crm_calls' });
    expect(logs.create).toHaveBeenCalledWith(expect.objectContaining({ metadata: expect.objectContaining({ telephony_app_id: null, recording_enabled: true }) }));
    expect(xml).toContain('<Record');
  });

  it('uses the application the dialled number is attached to, and does not record when it switched recording off', async () => {
    stored({ _id: 'app-number', recording: { enabled: false } }, { _id: 'app-purpose', recording: { enabled: true } });
    const xml = await answerInbound('crm_calls', { ...FORM, To: '7965862957' });
    expect(apps.findOne).toHaveBeenCalledTimes(1);
    expect(apps.findOne).toHaveBeenCalledWith({ attached_numbers: '+917965862957' });
    expect(logs.create).toHaveBeenCalledWith(
      expect.objectContaining({ metadata: expect.objectContaining({ purpose: 'crm_calls', telephony_app_id: 'app-number', recording_enabled: false }) })
    );
    expect(xml).not.toContain('<Record');
    // Live transcription is still on, so the caller still hears the notice.
    expect(xml).toContain('<Speak>This call is recorded.</Speak>');
  });

  it('falls back to the purpose’s application when the number is attached to none, or the dialled number is missing', async () => {
    stored(null, { _id: 'app-purpose', recording: { enabled: true } });
    const xml = await answerInbound('inbound_support', { CallUUID: 'uuid-1', From: '9876543210' });
    expect(apps.findOne).toHaveBeenCalledTimes(1);
    expect(apps.findOne).toHaveBeenCalledWith({ purpose: 'inbound_support' });
    expect(logs.create).toHaveBeenCalledWith(
      expect.objectContaining({ metadata: expect.objectContaining({ purpose: 'inbound_support', telephony_app_id: 'app-purpose', recording_enabled: true }) })
    );
    expect(xml).toContain('<Record');
  });

  it('does not record when the global switch is off, even if the application allows it', async () => {
    (vobizCallSettings as jest.Mock).mockResolvedValue({ ...SETTINGS, record: false });
    stored({ _id: 'app-number', recording: { enabled: true } }, null);
    expect(await answerInbound('crm_calls', FORM)).not.toContain('<Record');
  });

  it('names a support call as such', async () => {
    await answerInbound('inbound_support', FORM);
    expect(logs.create).toHaveBeenCalledWith(expect.objectContaining({ subject: 'Support call', created_by: null }));
  });

  it('picks up the call already logged when Vobiz retries the answer', async () => {
    logs.findCallByExternalId.mockResolvedValue(LOG);
    const xml = await answerInbound('crm_calls', FORM);
    expect(logs.create).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
    expect(xml).toContain('<Number>+919000000001</Number>');
  });

  it('skips the notice and live transcript when recording and transcription are off', async () => {
    (vobizCallSettings as jest.Mock).mockResolvedValue({ ...SETTINGS, record: false, liveTranscription: false });
    const xml = await answerInbound('crm_calls', FORM);
    expect(xml).not.toMatch(/<Speak>|<Record|<Stream/);
  });

  it('puts an unknown caller through to the shared phone without logging a lead', async () => {
    lookup.mockResolvedValue({ phone_key: '', matches: [] });
    const xml = await answerInbound('crm_calls', FORM);
    expect(logs.create).not.toHaveBeenCalled();
    expect(xml).toContain('<Number>+918000000008</Number>');
    expect(xml).not.toContain('action=');
  });

  it('says goodbye when nobody can be rung, Vobiz is not set up, or the call has no id', async () => {
    (vobizCallSettings as jest.Mock).mockResolvedValue({ ...SETTINGS, agentNumber: '' });
    lookup.mockResolvedValue({ phone_key: '', matches: [] });
    expect(await answerInbound('crm_calls', FORM)).toContain(INBOUND_NO_ANSWER);
    (vobizCreds as jest.Mock).mockResolvedValue(null);
    expect(await answerInbound('crm_calls', FORM)).toContain(INBOUND_SETUP_FAILED.replace("'", '&apos;').slice(0, 20));
    (vobizCreds as jest.Mock).mockResolvedValue(CREDS);
    expect(await answerInbound('crm_calls', { From: '9876543210' })).toContain('<Hangup/>');
  });

  it('hands an AI-line caller to the real-time agent with the app’s prompt', async () => {
    apps.findOne.mockReturnValue({ sort: () => ({ lean: async () => ({ ai_prompt_id: 'p1', ai_voice: 'shubh' }) }) });
    prompt.mockResolvedValue({ id: 'p1', name: 'Venue pitch', context: 'c', language: 'hi-IN' });
    const xml = await answerInbound('ai_calls', FORM);
    expect(logs.create).toHaveBeenCalledWith(
      expect.objectContaining({
        direction: 'INBOUND',
        subject: 'AI Call · Venue pitch',
        status: 'IN_PROGRESS',
        created_by: 'agent-owner',
        metadata: expect.objectContaining({ mode: 'AI', engine: 'REALTIME', prompt_id: 'p1', voice: 'shubh', language: 'hi-IN', call_phase: 'CONNECTED' }),
      })
    );
    expect(xml).toContain('<Stream bidirectional="true"');
    expect(xml).toContain('wss://x/vobiz/stream?token=log-1.AI');
  });

  it('answers an AI call without recording when recording is off, with the default language and voice', async () => {
    (vobizCallSettings as jest.Mock).mockResolvedValue({ ...SETTINGS, record: false });
    apps.findOne.mockReturnValue({ sort: () => ({ lean: async () => ({ ai_prompt_id: 'p1' }) }) });
    prompt.mockResolvedValue({ id: 'p1', name: 'Pitch', context: 'c', language: '' });
    const xml = await answerInbound('ai_calls', FORM);
    expect(xml).not.toContain('<Record');
    expect(logs.create).toHaveBeenCalledWith(expect.objectContaining({ metadata: expect.objectContaining({ voice: '', language: 'auto' }) }));
  });

  it('answers with the prompt of the application the dialled number is attached to, and its recording switch', async () => {
    stored({ _id: 'app-number', ai_prompt_id: 'p-number', stream: { enabled: true }, recording: { enabled: false } }, { _id: 'app-purpose', ai_prompt_id: 'p1' });
    prompt.mockResolvedValue({ id: 'p-number', name: 'Host pitch', context: 'c', language: 'en-IN' });
    const xml = await answerInbound('ai_calls', FORM);
    expect(prompt).toHaveBeenCalledWith('p-number');
    expect(logs.create).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: 'AI Call · Host pitch',
        metadata: expect.objectContaining({ purpose: 'ai_calls', telephony_app_id: 'app-number', prompt_id: 'p-number' }),
      })
    );
    expect(xml).not.toContain('<Record');
    expect(xml).toContain('<Stream bidirectional="true"');
  });

  it('says the assistant is unavailable when the AI application’s stream is off', async () => {
    stored(null, { _id: 'app-purpose', ai_prompt_id: 'p1', stream: { enabled: false } });
    const xml = await answerInbound('ai_calls', FORM);
    expect(xml).toContain(INBOUND_AI_UNAVAILABLE);
    expect(xml).not.toContain('<Stream');
    expect(prompt).not.toHaveBeenCalled();
    expect(logs.create).not.toHaveBeenCalled();
  });

  it('refuses the AI line with no app prompt, an inactive prompt, or an unknown caller', async () => {
    apps.findOne.mockReturnValue({ sort: () => ({ lean: async () => null }) });
    expect(await answerInbound('ai_calls', FORM)).toContain('<Hangup/>');
    apps.findOne.mockReturnValue({ sort: () => ({ lean: async () => ({ ai_prompt_id: 'p1' }) }) });
    prompt.mockResolvedValue(null);
    expect(await answerInbound('ai_calls', FORM)).toContain('<Hangup/>');
    lookup.mockResolvedValue({ phone_key: '', matches: [] });
    expect(await answerInbound('ai_calls', FORM)).toContain('<Hangup/>');
    expect(logs.create).not.toHaveBeenCalled();
  });
});

describe('nextInboundStep', () => {
  const route = [
    { user_id: 'agent-last', number: '+919000000001' },
    { user_id: null, number: '+918000000008' },
  ];

  it('hands the call to the next phone and moves the incoming screen with it', async () => {
    logs.get.mockResolvedValue(LOG);
    logs.update.mockResolvedValue({ ...LOG, created_by: 'agent-last' });
    const xml = await nextInboundStep('log-1', { route, route_step: 0 });
    expect(logs.update).toHaveBeenCalledWith('log-1', { metadata: { route_step: 1, agent_number: '+918000000008' } });
    expect(xml).toContain('<Number>+918000000008</Number>');
    expect(xml).not.toContain('<Speak>');
    expect(xml).toContain('<Record');
  });

  it('keeps the application’s recording switch saved on the call for the next phone', async () => {
    logs.get.mockResolvedValue(LOG);
    const xml = await nextInboundStep('log-1', { route, route_step: 0, recording_enabled: false });
    expect(xml).toContain('<Number>+918000000008</Number>');
    expect(xml).not.toContain('<Record');
  });

  it('tells the agent who missed it that the call moved on', async () => {
    logs.get.mockResolvedValue({ ...LOG, created_by: 'agent-last' });
    logs.update.mockResolvedValue({ ...LOG, created_by: 'agent-owner' });
    await nextInboundStep('log-1', { route: [route[0], { user_id: 'agent-owner', number: '+919000000002' }], route_step: 0 });
    expect(logs.update).toHaveBeenCalledWith('log-1', expect.objectContaining({ created_by: 'agent-owner' }));
    expect(emit).toHaveBeenCalledWith('agent-last', { log_id: 'log-1', status: 'NO_ANSWER', direction: 'INBOUND' });
    expect(emit).toHaveBeenCalledWith('agent-owner', expect.objectContaining({ status: 'RINGING' }));
  });

  it('is null at the end of the route, with no route, or without Vobiz', async () => {
    expect(await nextInboundStep('log-1', { route, route_step: 1 })).toBeNull();
    expect(await nextInboundStep('log-1', {})).toBeNull();
    (vobizCreds as jest.Mock).mockResolvedValue(null);
    expect(await nextInboundStep('log-1', { route })).toBeNull();
  });

  it('copes with the log vanishing between steps', async () => {
    logs.get.mockResolvedValue(null);
    logs.update.mockResolvedValue(null);
    await nextInboundStep('log-1', { route, route_step: 0 });
    expect(emit).toHaveBeenCalledWith('', expect.objectContaining({ status: 'RINGING', entity_type: null, mode: 'PORTAL' }));
  });
});

describe('hangupInbound', () => {
  it('closes the call Vobiz names, and ignores one it never logged', async () => {
    logs.findCallByExternalId.mockResolvedValueOnce(LOG).mockResolvedValueOnce(null);
    await hangupInbound({ CallUUID: 'uuid-1', CallStatus: 'completed' });
    await hangupInbound({ CallUUID: 'uuid-x', CallStatus: ['completed'] });
    expect(applyVobizStatus).toHaveBeenCalledTimes(1);
    expect(applyVobizStatus).toHaveBeenCalledWith('log-1', { CallUUID: 'uuid-1', CallStatus: 'completed' }, 'completed');
  });
});

describe('answerInbound for a call placed from the CRM web or app', () => {
  const { answerInApp } = jest.requireMock('../../vobiz/vobiz.inapp') as { answerInApp: jest.Mock };
  const sdk = { CallUUID: 'cu-1', From: 'sip:65f00000000000000000aaaa_MA@registrar.vobiz.ai', To: '919800000000', RouteType: 'sip' };

  beforeEach(() => {
    (vobizCreds as jest.Mock).mockResolvedValue(CREDS);
  });

  it('lets only the CRM calls line dial out for it, never routing it to agents', async () => {
    await expect(answerInbound('crm_calls', sdk)).resolves.toBe('<Response><Dial/></Response>');
    expect(answerInApp).toHaveBeenCalledWith(sdk, CREDS);
    expect(lookup).not.toHaveBeenCalled();
    expect(logs.create).not.toHaveBeenCalled();
  });

  it.each(['ai_calls', 'inbound_support'] as const)('refuses it on the %s line', async (purpose) => {
    const xml = await answerInbound(purpose, sdk);
    expect(xml).toContain(INBOUND_SETUP_FAILED);
    expect(answerInApp).not.toHaveBeenCalled();
    expect(logs.create).not.toHaveBeenCalled();
  });
});
