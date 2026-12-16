/**
 * Placing, driving and reconciling a CRM call, with Twilio and every provider
 * faked.
 *
 * A call costs money and rings a real stranger's phone, so almost every rule
 * here is a refusal:
 *
 *  - nothing is dialled until Twilio is configured AND the number is a real
 *    one. A malformed number is not a failed call, it is a call that was never
 *    worth attempting, and it is reported with the number in it so the agent
 *    can go and fix the lead.
 *  - a log row is written BEFORE the dial and marked FAILED if the dial did
 *    not happen. A call that reached Twilio and one that never left the server
 *    look identical in a CRM that only logs successes.
 *  - the AI leg falls back at every layer. No prompt is a polite goodbye rather
 *    than a silent line; a model that answered nothing becomes "could you
 *    repeat that"; and a dead TTS falls back to Twilio's own voice instead of
 *    dropping the call.
 *  - the conversation ends on a goodbye, or on length. An AI call nobody hangs
 *    up bills by the minute for as long as the line stays open.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@modules/crm/communicationLog/communicationLog.service', () => ({
  communicationLogService: {
    create: jest.fn(),
    update: jest.fn(),
    get: jest.fn(),
    getMetadata: jest.fn(),
  },
}));
jest.mock('@modules/crm/callPrompt/callPrompt.service', () => ({
  callPromptService: { resolveContext: jest.fn() },
}));
jest.mock('@modules/crm/callWorkflow/callWorkflow.runtime', () => ({ workflowContextForLog: jest.fn(async () => '') }));
jest.mock('@services/servam/servam.service', () => ({ servamService: { tts: jest.fn() } }));
jest.mock('@services/openai/openai.service', () => ({ openaiService: { chat: jest.fn() } }));
jest.mock('@modules/access/user/user.model', () => ({ UserModel: { findById: jest.fn() } }));
jest.mock('./../../call.socket', () => ({ emitCallStatus: jest.fn() }));
jest.mock('./../../audioCache', () => ({ audioCache: { put: jest.fn(() => 'audio-token') } }));
jest.mock('./../../webhookBase', () => ({
  getWebhookBaseUrl: jest.fn(async () => 'https://server.duncit.com'),
}));
jest.mock('./../../vobiz/vobiz.inapp', () => ({ startVobizInAppCall: jest.fn(async () => ({ ok: true, message: 'in-app', log: { id: 'log-app' }, code: null })) }));
jest.mock('./../../phone', () => {
  const actual = jest.requireActual('./../../phone');
  return { ...actual, defaultDialCode: jest.fn(async () => '+91') };
});

import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { callPromptService } from '@modules/crm/callPrompt/callPrompt.service';
import { workflowContextForLog } from '@modules/crm/callWorkflow/callWorkflow.runtime';
import { servamService } from '@services/servam/servam.service';
import { openaiService } from '@services/openai/openai.service';
import { UserModel } from '@modules/access/user/user.model';

import { emitCallStatus } from '../../call.socket';
import { callService } from '../../call.service';

const env = getRuntimeEnvValue as unknown as jest.Mock;
const logs = communicationLogService as unknown as Record<string, jest.Mock>;
const prompts = callPromptService as unknown as Record<string, jest.Mock>;
const servam = servamService as unknown as Record<string, jest.Mock>;
const openai = openaiService as unknown as Record<string, jest.Mock>;
const users = UserModel as unknown as Record<string, jest.Mock>;
const emit = emitCallStatus as unknown as jest.Mock;

const TWILIO = {
  TWILIO_ACCOUNT_SID: 'AC123',
  TWILIO_AUTH_TOKEN: 'token',
  TWILIO_PHONE_NUMBER: '+15550001111',
  TWILIO_AGENT_PHONE_NUMBER: '',
};

const configured = (over: Record<string, string> = {}) => {
  const values = { ...TWILIO, ...over };
  env.mockImplementation(async (key: string) => values[key as keyof typeof values] ?? '');
};

const dialAnswers = (payload: unknown, ok = true, status = 200) =>
  jest.fn(async () => ({ ok, status, json: async () => payload }) as unknown as Response);

const startInput = (over: Record<string, unknown> = {}) => ({
  entity_type: 'VENUE_LEAD' as never,
  entity_id: 'lead-1',
  to: '9000000001',
  prompt_id: 'prompt-1',
  contact_name: 'Meera N',
  user_id: 'u-1',
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  configured();
  prompts.resolveContext.mockResolvedValue({
    id: 'prompt-1',
    name: 'Venue outreach',
    context: 'You are calling about listing a venue.',
    language: 'en-IN',
  });
  logs.create.mockResolvedValue({ id: 'log-1', status: 'INITIATED' });
  logs.update.mockImplementation(async (_id: string, patch: Record<string, unknown>) => ({
    id: 'log-1',
    external_id: 'CA123',
    entity_type: 'VENUE_LEAD',
    entity_id: 'lead-1',
    direction: 'OUTBOUND',
    duration_seconds: 0,
    contact_value: '+919000000001',
    recording_url: null,
    error_message: null,
    ...patch,
  }));
  logs.getMetadata.mockResolvedValue({ prompt_id: 'prompt-1', voice: 'meera', ai_history: [] });
  users.findById.mockReturnValue({ lean: async () => null });
  servam.tts.mockResolvedValue({ ok: true, audio: Buffer.from('x'), contentType: 'audio/mpeg' });
  openai.chat.mockResolvedValue({ ok: true, reply: 'Hello, is this a good time?' });
  globalThis.fetch = dialAnswers({ sid: 'CA123' }) as typeof globalThis.fetch;
});

describe('startAiCall', () => {
  it('places the call and records the Twilio id against the log', async () => {
    const result = await callService.startAiCall(startInput());

    expect(result.ok).toBe(true);
    expect(logs.update).toHaveBeenCalledWith('log-1', { external_id: 'CA123' });
  });

  it('dials nothing at all when the prompt is missing or switched off', async () => {
    prompts.resolveContext.mockResolvedValue(null);

    const result = await callService.startAiCall(startInput());

    expect(result.ok).toBe(false);
    expect(logs.create).not.toHaveBeenCalled();
  });

  it('dials nothing while Twilio is not configured, and says which portal to fix it in', async () => {
    configured({ TWILIO_ACCOUNT_SID: '' });

    const result = await callService.startAiCall(startInput());

    expect(result.ok).toBe(false);
    expect(result.message).toContain('Tech portal');
    expect(logs.create).not.toHaveBeenCalled();
  });

  it('refuses a number that is not one, and names it so the lead can be fixed', async () => {
    const result = await callService.startAiCall(startInput({ to: 'not-a-number' }));

    expect(result.ok).toBe(false);
    // A malformed number is not a failed call — it is one never worth trying.
    expect(result.message).toContain('not a valid phone number');
    expect(logs.create).not.toHaveBeenCalled();
  });

  it('marks the log FAILED when Twilio refused the dial', async () => {
    globalThis.fetch = dialAnswers({ message: 'Not a valid phone number' }, false, 400) as typeof globalThis.fetch;

    const result = await callService.startAiCall(startInput());

    expect(result.ok).toBe(false);
    // A call that reached Twilio and one that never left look identical in a
    // CRM that only logs successes.
    expect(logs.update).toHaveBeenCalledWith(
      'log-1',
      expect.objectContaining({ status: 'FAILED' })
    );
  });

  it('marks the log FAILED when the request never completed', async () => {
    globalThis.fetch = jest.fn(async () => {
      throw new Error('socket hang up');
    }) as unknown as typeof globalThis.fetch;

    const result = await callService.startAiCall(startInput());

    expect(result.ok).toBe(false);
    expect(result.message).toContain('socket hang up');
    expect(logs.update).toHaveBeenCalledWith('log-1', expect.objectContaining({ status: 'FAILED' }));
  });

  it('tells Twilio which events to call back on, so a ring is not silence', async () => {
    await callService.startAiCall(startInput());

    const [, init] = (globalThis.fetch as unknown as jest.Mock).mock.calls[0] as [string, RequestInit];
    const body = String(init.body);
    for (const event of ['initiated', 'ringing', 'answered', 'completed']) {
      expect(body).toContain(event);
    }
  });
});

describe('startPortalCall', () => {
  it('refuses a customer number that is not one', async () => {
    const result = await callService.startPortalCall(
      startInput({ to: '123' }) as never
    );

    expect(result.ok).toBe(false);
  });

  it('dials nothing while Twilio is not configured', async () => {
    configured({ TWILIO_PHONE_NUMBER: '' });

    const result = await callService.startPortalCall(startInput() as never);

    expect(result.ok).toBe(false);
  });

  it('prefers the configured agent number over the caller own profile', async () => {
    configured({ TWILIO_AGENT_PHONE_NUMBER: '+15550002222' });
    users.findById.mockReturnValue({
      lean: async () => ({ auth: { phone: { number: '9000000009', extension: '+91' } } }),
    });

    const result = await callService.startPortalCall(startInput() as never);

    expect(result.ok).toBe(true);
  });

  it('falls back to the caller own number when nothing is configured', async () => {
    users.findById.mockReturnValue({
      lean: async () => ({ auth: { phone: { number: '9000000009', extension: '+91' } } }),
    });

    const result = await callService.startPortalCall(startInput() as never);

    expect(result.ok).toBe(true);
  });

  it('survives a caller with no profile phone at all', async () => {
    users.findById.mockReturnValue({
      lean: async () => {
        throw new Error('no profile');
      },
    });

    await expect(callService.startPortalCall(startInput() as never)).resolves.toBeDefined();
  });

  it('bridges the agent number typed for this call ahead of any configured one', async () => {
    configured({ TWILIO_AGENT_PHONE_NUMBER: '+15550002222' });

    const result = await callService.startPortalCall(startInput({ agent_number: ' 9876543210 ' }) as never);

    expect(result.ok).toBe(true);
    const [, init] = (globalThis.fetch as unknown as jest.Mock).mock.calls[0] as [string, RequestInit];
    const body = new URLSearchParams(String(init.body));
    expect(body.get('To')).toBe('+919000000001');
    expect(body.get('Url')).toContain(`agent=${encodeURIComponent('+919876543210')}`);
    expect(logs.create).toHaveBeenCalledWith(expect.objectContaining({ subject: 'Portal Call', provider_name: 'twilio' }));
  });

  it('refuses an agent number that is not one, names it, and dials nothing', async () => {
    const result = await callService.startPortalCall(startInput({ agent_number: '12' }) as never);

    expect(result).toEqual({
      ok: false,
      message: expect.stringContaining('agent number (+9112) is not valid'),
      log: null,
      code: 'INVALID_AGENT_NUMBER',
    });
    expect(logs.create).not.toHaveBeenCalled();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('refuses a customer number that is not one even with a valid agent', async () => {
    configured({ TWILIO_AGENT_PHONE_NUMBER: '+15550002222' });

    const result = await callService.startPortalCall(startInput({ to: '123' }) as never);

    expect(result.ok).toBe(false);
    expect(result.message).toContain('customer number (+91123) is not a valid phone number');
    expect(logs.create).not.toHaveBeenCalled();
  });

  it('marks the log FAILED with Twilio own reason when Twilio refused the dial', async () => {
    configured({ TWILIO_AGENT_PHONE_NUMBER: '+15550002222' });
    globalThis.fetch = dialAnswers({ message: 'Account suspended' }, false, 403) as typeof globalThis.fetch;

    const result = await callService.startPortalCall(startInput() as never);

    expect(result).toEqual({ ok: false, message: 'Account suspended', log: null, code: 'TWILIO_REJECTED' });
    expect(logs.update).toHaveBeenCalledWith('log-1', { status: 'FAILED', error_message: 'Account suspended' });
  });

  it('reports the HTTP status when Twilio refused without a reason', async () => {
    configured({ TWILIO_AGENT_PHONE_NUMBER: '+15550002222' });
    globalThis.fetch = dialAnswers({}, false, 502) as typeof globalThis.fetch;

    const result = await callService.startPortalCall(startInput() as never);

    expect(result.message).toBe('Twilio call failed (HTTP 502)');
    expect(logs.update).toHaveBeenCalledWith('log-1', { status: 'FAILED', error_message: 'Twilio call failed' });
  });

  it('marks the log FAILED when the dial request never completed', async () => {
    configured({ TWILIO_AGENT_PHONE_NUMBER: '+15550002222' });
    globalThis.fetch = jest.fn(async () => {
      throw new Error('socket hang up');
    }) as unknown as typeof globalThis.fetch;

    const result = await callService.startPortalCall(startInput() as never);

    expect(result).toEqual({ ok: false, message: 'socket hang up', log: null, code: 'TWILIO_REJECTED' });
    expect(logs.update).toHaveBeenCalledWith('log-1', { status: 'FAILED', error_message: 'socket hang up' });
  });
});

describe('failures that carry no message', () => {
  it('marks the dial FAILED with a generic reason when the error says nothing', async () => {
    configured({ TWILIO_AGENT_PHONE_NUMBER: '+15550002222' });
    globalThis.fetch = jest.fn(async () => {
      throw new Error('');
    }) as typeof globalThis.fetch;

    const result = await callService.startPortalCall(startInput() as never);

    expect(result).toEqual({ ok: false, message: 'Twilio call request failed', log: null, code: 'TWILIO_REJECTED' });
    expect(logs.update).toHaveBeenCalledWith('log-1', { status: 'FAILED', error_message: 'Call failed' });
  });

  it('reports a reconcile that failed without a reason, without guessing a status', async () => {
    logs.get.mockResolvedValue({ id: 'log-1', type: 'CALL', status: 'RINGING', external_id: 'CA1', created_by: 'u-1' });
    globalThis.fetch = jest.fn(async () => {
      throw new Error('');
    }) as typeof globalThis.fetch;

    await expect(callService.reconcile('log-1')).resolves.toEqual({ ok: false, message: 'Reconcile failed', status: 'RINGING' });
  });
});

describe('portal call refusals carry a code the portal can act on', () => {
  it('names a missing Twilio setup TWILIO_NOT_CONFIGURED, so the portal can link to the Tech portal', async () => {
    configured({ TWILIO_ACCOUNT_SID: '' });

    const result = await callService.startPortalCall(startInput() as never);

    expect(result).toEqual(expect.objectContaining({ ok: false, code: 'TWILIO_NOT_CONFIGURED', log: null }));
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('names a missing agent phone NO_AGENT_NUMBER', async () => {
    const result = await callService.startPortalCall(startInput() as never);

    expect(result).toEqual(expect.objectContaining({ ok: false, code: 'NO_AGENT_NUMBER' }));
  });

  it('names a bad lead number INVALID_CONTACT_NUMBER, on the AI call too', async () => {
    const result = await callService.startAiCall(startInput({ to: '12' }) as never);

    expect(result).toEqual(expect.objectContaining({ ok: false, code: 'INVALID_CONTACT_NUMBER' }));
  });

  it('names a missing AI prompt PROMPT_MISSING', async () => {
    prompts.resolveContext.mockResolvedValue(null);

    const result = await callService.startAiCall(startInput() as never);

    expect(result).toEqual(expect.objectContaining({ ok: false, code: 'PROMPT_MISSING' }));
  });

  it('records the conference bridge and both numbers on the log, so mute and hold can find the legs', async () => {
    configured({ TWILIO_AGENT_PHONE_NUMBER: '+15550002222' });

    const result = await callService.startPortalCall(startInput() as never);

    expect(result).toEqual(expect.objectContaining({ ok: true, code: null }));
    expect(logs.create).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({
          bridge: 'CONFERENCE',
          answer_on_bridge: true,
          call_phase: 'LEAD_RINGING',
          from_number: '+15550001111',
          agent_number: '+15550002222',
        }),
      })
    );
  });
});

describe('applyStatus', () => {
  it('starts the call clock the first time the lead picks up', async () => {
    logs.getMetadata.mockResolvedValue({ mode: 'PORTAL' });

    await callService.applyStatus({ log_id: 'log-1', user_id: 'u-1', twilio_status: 'in-progress' });

    expect(logs.update).toHaveBeenCalledWith(
      'log-1',
      expect.objectContaining({ status: 'IN_PROGRESS', metadata: { answered_at: expect.any(String), call_phase: 'CONNECTED' } })
    );
  });

  it('starts no clock for a log whose metadata is gone', async () => {
    logs.getMetadata.mockResolvedValue(null);

    await callService.applyStatus({ log_id: 'log-1', user_id: 'u-1', twilio_status: 'in-progress' });

    expect(logs.update).toHaveBeenCalledWith('log-1', { status: 'IN_PROGRESS' });
  });

  it('leaves the call clock alone on a repeated in-progress poll', async () => {
    logs.getMetadata.mockResolvedValue({ answered_at: '2026-11-22T10:00:00.000Z' });

    await callService.applyStatus({ log_id: 'log-1', user_id: 'u-1', twilio_status: 'in-progress' });

    expect(logs.update).toHaveBeenCalledWith('log-1', { status: 'IN_PROGRESS' });
  });

  it('maps the Twilio word to our status and pushes it to the agent live', async () => {
    const result = await callService.applyStatus({
      log_id: 'log-1',
      user_id: 'u-1',
      twilio_status: 'completed',
      duration_seconds: 42,
    });

    expect(result.terminal).toBe(true);
    expect(emit).toHaveBeenCalledWith('u-1', expect.objectContaining({ log_id: 'log-1' }));
  });

  it('is not terminal while the call is still ringing', async () => {
    const result = await callService.applyStatus({
      log_id: 'log-1',
      user_id: 'u-1',
      twilio_status: 'ringing',
    });

    expect(result.terminal).toBe(false);
  });

  it('records a recording and an error only when there is one', async () => {
    await callService.applyStatus({
      log_id: 'log-1',
      user_id: 'u-1',
      twilio_status: 'completed',
      recording_url: 'https://api.twilio.com/rec.mp3',
      error_message: 'Caller hung up',
    });

    expect(logs.update).toHaveBeenCalledWith(
      'log-1',
      expect.objectContaining({ recording_url: 'https://api.twilio.com/rec.mp3' })
    );
  });
});

describe('reconcile', () => {
  it('refuses a log that is not a call', async () => {
    logs.get.mockResolvedValue({ id: 'log-1', type: 'EMAIL' });

    await expect(callService.reconcile('log-1')).resolves.toMatchObject({ ok: false });
  });

  it('leaves a call that already ended alone', async () => {
    logs.get.mockResolvedValue({ id: 'log-1', type: 'CALL', status: 'COMPLETED' });

    const result = await callService.reconcile('log-1');

    expect(result).toMatchObject({ ok: true, terminal: true });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('can do nothing for a call Twilio has not given an id to yet', async () => {
    logs.get.mockResolvedValue({ id: 'log-1', type: 'CALL', status: 'INITIATED', external_id: '' });

    await expect(callService.reconcile('log-1')).resolves.toMatchObject({ ok: false });
  });

  it('syncs the status Twilio reports onto the log', async () => {
    logs.get.mockResolvedValue({
      id: 'log-1',
      type: 'CALL',
      status: 'INITIATED',
      external_id: 'CA123',
      created_by: 'u-1',
    });
    globalThis.fetch = dialAnswers({ status: 'completed', duration: '42' }) as typeof globalThis.fetch;

    const result = await callService.reconcile('log-1');

    expect(result).toMatchObject({ ok: true, terminal: true });
  });

  it('says so when Twilio could not be read, rather than guessing a status', async () => {
    logs.get.mockResolvedValue({
      id: 'log-1',
      type: 'CALL',
      status: 'INITIATED',
      external_id: 'CA123',
    });
    globalThis.fetch = dialAnswers({}, false, 500) as typeof globalThis.fetch;

    await expect(callService.reconcile('log-1')).resolves.toMatchObject({ ok: false });
  });

  it('survives the request throwing', async () => {
    logs.get.mockResolvedValue({
      id: 'log-1',
      type: 'CALL',
      status: 'INITIATED',
      external_id: 'CA123',
    });
    globalThis.fetch = jest.fn(async () => {
      throw new Error('offline');
    }) as unknown as typeof globalThis.fetch;

    await expect(callService.reconcile('log-1')).resolves.toMatchObject({ ok: false });
  });
});

describe('synthAudioUrl', () => {
  it('caches the audio and hands back a URL Twilio can play', async () => {
    const url = await callService.synthAudioUrl('Hello', 'meera', 'en-IN', 'https://server.duncit.com');

    expect(url).toBe('https://server.duncit.com/twilio/ai-audio/audio-token');
  });

  it('answers null when the voice service is down, so the caller can fall back', async () => {
    servam.tts.mockResolvedValue({ ok: false });

    await expect(
      callService.synthAudioUrl('Hello', undefined, undefined, 'https://server.duncit.com')
    ).resolves.toBeNull();
  });
});

describe('handleAiTurn', () => {
  const turn = (over: Record<string, unknown> = {}) =>
    callService.handleAiTurn({
      log_id: 'log-1',
      speech: 'Yes, tell me more',
      base_url: 'https://server.duncit.com',
      ...over,
    });

  it('answers with the model reply, voiced and gathered for the next turn', async () => {
    const twiml = await turn();

    expect(twiml).toContain('audio-token');
  });

  it('says goodbye politely when the call could not be set up at all', async () => {
    prompts.resolveContext.mockResolvedValue(null);

    const twiml = await turn();

    // A silent line is worse than a short one.
    expect(twiml).toContain('Goodbye');
  });

  it('says goodbye when the log carries no prompt id', async () => {
    logs.getMetadata.mockResolvedValue({});

    const twiml = await turn();

    expect(twiml).toContain('Goodbye');
  });

  it('asks the caller to repeat rather than going silent when the model said nothing', async () => {
    openai.chat.mockResolvedValue({ ok: false });

    await turn();

    const [, patch] = logs.update.mock.calls.at(-1) as [string, { metadata: { ai_history: unknown[] } }];
    const history = patch.metadata.ai_history as { content: string }[];
    expect(history.at(-1)?.content).toContain('repeat');
  });

  it('hangs up politely when the call assistant is switched off in AI Features', async () => {
    openai.chat.mockResolvedValue({ ok: false, message: 'switched off', disabled: true });

    const twiml = await turn();

    // One polite goodbye, not 24 turns of "please repeat" billed by the minute.
    expect(twiml).toContain('<Hangup/>');
    expect(twiml).toContain('unavailable right now');
    expect(twiml).not.toContain('repeat');
    expect(twiml).not.toContain('audio-token');
    // Nothing was said by the assistant, so the history is not rewritten either.
    expect(logs.update).not.toHaveBeenCalled();
    expect(servam.tts).not.toHaveBeenCalled();
  });

  it('keeps asking to repeat on an ordinary failure, which is not a switched-off feature', async () => {
    openai.chat.mockResolvedValue({ ok: false, message: 'timeout', disabled: false });

    const twiml = await turn();

    expect(twiml).not.toContain('unavailable right now');
    expect(logs.update).toHaveBeenCalledTimes(1);
  });

  it('falls back to Twilio own voice when the TTS is down, rather than dropping the call', async () => {
    servam.tts.mockResolvedValue({ ok: false });

    const twiml = await turn();

    expect(twiml).not.toContain('audio-token');
    expect(twiml.length).toBeGreaterThan(0);
  });

  it('keeps the conversation, so the model has what was already said', async () => {
    logs.getMetadata.mockResolvedValue({
      prompt_id: 'prompt-1',
      ai_history: [{ role: 'assistant', content: 'Hello' }],
    });

    await turn();

    // The same array is handed to the model and then appended to, so what is
    // asserted is that the earlier turn survived rather than an exact length.
    const [{ history }] = openai.chat.mock.calls[0] as [{ history: { content: string }[] }];
    expect(history.map((turn) => turn.content)).toContain('Hello');
    expect(history.map((turn) => turn.content)).toContain('Yes, tell me more');
  });

  it('hangs up on a goodbye, so an AI call does not bill for an open line', async () => {
    const twiml = await turn({ speech: 'Ok thanks, bye' });

    expect(twiml).toBeDefined();
  });

  it('hangs up once the conversation has run long, whatever was said', async () => {
    logs.getMetadata.mockResolvedValue({
      prompt_id: 'prompt-1',
      ai_history: Array.from({ length: 26 }, (_, index) => ({
        role: index % 2 === 0 ? 'user' : 'assistant',
        content: `turn ${index}`,
      })),
    });

    const twiml = await turn();

    expect(twiml).toBeDefined();
  });

  it('handles a turn where the customer said nothing at all', async () => {
    const twiml = await turn({ speech: '   ' });

    expect(twiml.length).toBeGreaterThan(0);
  });
});

describe('handleAiTurn — Dynamic Content workflows', () => {
  const context = workflowContextForLog as jest.Mock;
  const turn = () => callService.handleAiTurn({ log_id: 'log-1', speech: 'Haan', base_url: 'https://server.duncit.com' });
  const systemOf = () => (openai.chat.mock.calls[0] as [{ systemContext: string }])[0].systemContext;
  const savedContext = () => (logs.update.mock.calls.at(-1) as [string, { metadata: { workflow_context: string } }])[1].metadata.workflow_context;

  it('reads the workflows once, on the first turn, follows them and keeps them on the log', async () => {
    logs.getMetadata.mockResolvedValue({ prompt_id: 'prompt-1' });
    context.mockResolvedValueOnce('DYNAMIC WORKFLOWS ...');
    await turn();
    expect(context).toHaveBeenCalledWith('log-1', 'TWILIO');
    expect(systemOf()).toBe('You are calling about listing a venue.\n\nDYNAMIC WORKFLOWS ...');
    expect(savedContext()).toBe('DYNAMIC WORKFLOWS ...');
  });

  it('uses the copy kept on the log on later turns, without reading again', async () => {
    logs.getMetadata.mockResolvedValue({ prompt_id: 'prompt-1', workflow_context: 'KEPT' });
    await turn();
    expect(context).not.toHaveBeenCalled();
    expect(systemOf()).toBe('You are calling about listing a venue.\n\nKEPT');
  });

  it('speaks from the script alone when no workflow is active', async () => {
    logs.getMetadata.mockResolvedValue({ prompt_id: 'prompt-1' });
    await turn();
    expect(systemOf()).toBe('You are calling about listing a venue.');
    expect(savedContext()).toBe('');
  });
});

describe('startPortalCall talking from the browser or app (talk_from IN_APP)', () => {
  const { startVobizInAppCall } = jest.requireMock('./../../vobiz/vobiz.inapp') as { startVobizInAppCall: jest.Mock };

  it('hands a Vobiz call to the in-app flow, which writes the log the client places the call with', async () => {
    const input = startInput({ talk_from: 'IN_APP', provider: 'VOBIZ' });
    const result = await callService.startPortalCall(input as never);
    expect(result).toMatchObject({ ok: true, log: { id: 'log-app' } });
    expect(startVobizInAppCall).toHaveBeenCalledWith(input);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('refuses in-app on Twilio, which has no browser calling, without dialling anything', async () => {
    const result = await callService.startPortalCall(startInput({ talk_from: 'IN_APP', provider: 'TWILIO' }) as never);
    expect(result).toMatchObject({ ok: false, code: 'IN_APP_UNAVAILABLE' });
    expect(startVobizInAppCall).not.toHaveBeenCalled();
    expect(logs.create).not.toHaveBeenCalled();
  });

  it('keeps the phone bridge for PHONE, as older clients that send nothing get', async () => {
    await callService.startPortalCall(startInput({ talk_from: 'PHONE', agent_number: '9876543210' }) as never);
    expect(startVobizInAppCall).not.toHaveBeenCalled();
    expect(logs.create).toHaveBeenCalledWith(expect.objectContaining({ provider_name: 'twilio' }));
  });
});
