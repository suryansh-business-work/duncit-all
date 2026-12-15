/**
 * One real-time AI call, end to end against fakes: it opens with the
 * recording notice and a greeting, streams each reply into the voice as the
 * model writes it, stops talking when the lead speaks over it, hangs up when
 * the agent ends the conversation, records each turn's latency, and keeps the
 * transcript and starts the summary when the call ends.
 */
type Handlers = Record<string, (...args: never[]) => void>;
const h = {
  carrier: null as null | { handlers: Handlers; play: jest.Mock; checkpoint: jest.Mock; clear: jest.Mock },
  stt: [] as { handlers: Handlers; connect: jest.Mock; close: jest.Mock; sendAudio: jest.Mock }[],
  tts: [] as { handlers: Handlers; connect: jest.Mock; close: jest.Mock; speak: jest.Mock; flush: jest.Mock }[],
};

jest.mock('../../realtime/carrier.stream', () => ({
  CarrierStream: jest.fn().mockImplementation((_socket: unknown, handlers: Handlers) => {
    h.carrier = { handlers, play: jest.fn(), checkpoint: jest.fn(), clear: jest.fn() };
    return h.carrier;
  }),
}));
jest.mock('../../realtime/sarvam.stt', () => ({
  SarvamStt: jest.fn().mockImplementation((_s: unknown, _l: unknown, handlers: Handlers) => {
    const fake = { handlers, connect: jest.fn(async () => undefined), close: jest.fn(), sendAudio: jest.fn() };
    h.stt.push(fake);
    return fake;
  }),
}));
jest.mock('../../realtime/sarvam.tts', () => ({
  SarvamTts: jest.fn().mockImplementation((_s: unknown, _v: unknown, _l: unknown, handlers: Handlers) => {
    const fake = { handlers, connect: jest.fn(async () => undefined), close: jest.fn(), speak: jest.fn(), flush: jest.fn() };
    h.tts.push(fake);
    return fake;
  }),
}));
jest.mock('../../realtime/realtime.settings', () => ({
  ...jest.requireActual('../../realtime/realtime.settings'),
  realtimeSettings: jest.fn(),
}));
jest.mock('@services/openai/openai.stream', () => ({ openaiChatStream: jest.fn() }));
jest.mock('@modules/ai/prompt/prompt.service', () => ({ resolvePrompt: jest.fn(async () => ({ content: 'RULES' })) }));
jest.mock('@modules/crm/callPrompt/callPrompt.service', () => ({ callPromptService: { resolveContext: jest.fn() } }));
jest.mock('@modules/crm/callWorkflow/callWorkflow.runtime', () => ({ CallWorkflowSession: { load: jest.fn(async () => null) } }));
jest.mock('@modules/crm/communicationLog/communicationLog.service', () => ({
  communicationLogService: {
    get: jest.fn(),
    getMetadata: jest.fn(),
    update: jest.fn(async () => ({})),
    appendTranscriptSegment: jest.fn(async () => true),
    finalizeLiveTranscript: jest.fn(async () => ({})),
  },
}));
jest.mock('../../call.socket', () => ({ emitCallTranscript: jest.fn() }));
jest.mock('../../call.summary', () => ({ summarizeCallInBackground: jest.fn() }));
jest.mock('../../events/callEvent.service', () => ({ callEventService: { record: jest.fn() } }));
jest.mock('../../vobiz/vobiz.lifecycle', () => ({ endVobizCall: jest.fn(async () => true) }));
jest.mock('../../vobiz/vobiz.config', () => ({ vobizCallSettings: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn() } } }));

import type WebSocket from 'ws';
import { openaiChatStream } from '@services/openai/openai.stream';
import { callPromptService } from '@modules/crm/callPrompt/callPrompt.service';
import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { emitCallTranscript } from '../../call.socket';
import { summarizeCallInBackground } from '../../call.summary';
import { callEventService } from '../../events/callEvent.service';
import { endVobizCall } from '../../vobiz/vobiz.lifecycle';
import { vobizCallSettings } from '../../vobiz/vobiz.config';
import { realtimeSettings } from '../../realtime/realtime.settings';
import { CallWorkflowSession } from '@modules/crm/callWorkflow/callWorkflow.runtime';
import { AiCallSession } from '../../realtime/ai.session';

const LOG = '65f0000000000000000000aa';
const mockStream = openaiChatStream as jest.Mock;
const mockEvent = callEventService.record as jest.Mock;
const mockEnd = endVobizCall as jest.Mock;
const mockAppend = communicationLogService.appendTranscriptSegment as jest.Mock;
const settings = { apiKey: 'sk', wsBase: 'wss://x', sttModel: 'saaras:v4', ttsModel: 'bulbul:v3', defaultVoice: 'priya', endOfTurnMs: 500, maxCallMs: 600_000 };

/** A model reply streamed as these deltas. */
function replyWith(deltas: string[], result: Record<string, unknown> = { ok: true }) {
  mockStream.mockImplementationOnce(async (req: { onDelta: (d: string) => void }) => {
    for (const d of deltas) req.onDelta(d);
    return result;
  });
}

const flushAsync = () => new Promise((resolve) => setImmediate(resolve));
const currentTts = () => h.tts[h.tts.length - 1];
const spoken = () => h.tts.flatMap((t) => t.speak.mock.calls.map(([text]) => text as string));

async function startCall(record = true) {
  (vobizCallSettings as jest.Mock).mockResolvedValue({ record, notice: 'This call is recorded.' });
  const session = new AiCallSession({} as WebSocket, LOG);
  h.carrier?.handlers.onStart({ streamId: 's1', callId: 'c1' } as never);
  await flushAsync();
  await flushAsync();
  return session;
}

beforeEach(() => {
  jest.clearAllMocks();
  h.carrier = null;
  h.stt.length = 0;
  h.tts.length = 0;
  (realtimeSettings as jest.Mock).mockResolvedValue(settings);
  (communicationLogService.getMetadata as jest.Mock).mockResolvedValue({ prompt_id: 'p1', voice: 'shubh', ai_model: 'gpt-x', language: 'hi-IN' });
  (communicationLogService.get as jest.Mock).mockResolvedValue({ created_by: 'agent-1' });
  (callPromptService.resolveContext as jest.Mock).mockResolvedValue({ id: 'p1', context: 'SCRIPT', language: 'hi-IN' });
});

describe('opening the call', () => {
  it('speaks the notice, then a streamed greeting from the script, with the chosen model', async () => {
    replyWith(['Namaste! ', 'Main Duncit se bol rahi hoon.']);
    await startCall();
    expect(spoken()).toEqual(['This call is recorded.', 'Namaste!', 'Main Duncit se bol rahi hoon.']);
    expect(currentTts().flush).toHaveBeenCalledTimes(1);
    const req = mockStream.mock.calls[0][0];
    expect(req).toMatchObject({ task: 'crm.call_assistant', model: 'gpt-x', max_tokens: 220 });
    expect(req.messages).toEqual([{ role: 'system', content: 'SCRIPT\n\nRULES' }]);
    expect(mockEvent).toHaveBeenCalledWith(expect.objectContaining({ kind: 'STREAM', message: expect.stringContaining('voice shubh') }));
  });

  it('skips the notice when the call is not recorded', async () => {
    replyWith(['Hello.']);
    await startCall(false);
    expect(spoken()).toEqual(['Hello.']);
  });

  it('ends the call and says why when it cannot start', async () => {
    (callPromptService.resolveContext as jest.Mock).mockResolvedValue(null);
    await startCall();
    expect(mockEnd).toHaveBeenCalledWith(LOG, 'The AI call script is missing or inactive');
    expect(communicationLogService.update).toHaveBeenCalledWith(LOG, { error_message: 'The AI call script is missing or inactive' });
    (callPromptService.resolveContext as jest.Mock).mockResolvedValue({ id: 'p1', context: 'S', language: 'auto' });
    (realtimeSettings as jest.Mock).mockResolvedValue({ ...settings, apiKey: '' });
    await startCall();
    expect(mockEnd).toHaveBeenLastCalledWith(LOG, expect.stringContaining('Servam AI is not configured'));
  });
});

describe('the conversation', () => {
  it('streams the lead’s audio to speech-to-text and answers each finished utterance', async () => {
    replyWith(['Hi.']);
    await startCall();
    h.carrier?.handlers.onAudio(Buffer.from([1]) as never, 'inbound' as never);
    expect(h.stt[0].sendAudio).toHaveBeenCalledWith(Buffer.from([1]));
    replyWith(['Haan, ', 'humare paas events hain.']);
    h.stt[0].handlers.onSpeechEnd();
    h.stt[0].handlers.onFinal('Events kab hain?' as never);
    await flushAsync();
    expect(mockStream.mock.calls[1][0].messages.slice(-2)).toEqual([
      { role: 'assistant', content: 'Hi.' },
      { role: 'user', content: 'Events kab hain?' },
    ]);
    // A short clause is not cut at its comma: the sentence goes to the voice whole.
    expect(spoken()).toContain('Haan, humare paas events hain.');
    expect(mockAppend).toHaveBeenCalledWith(LOG, expect.objectContaining({ speaker: 'LEAD', text: 'Events kab hain?' }));
  });

  it('marks the end of each reply on the line and logs its latency once heard', async () => {
    replyWith(['Hi.']);
    await startCall();
    replyWith(['Sure.']);
    h.stt[0].handlers.onSpeechEnd();
    h.stt[0].handlers.onFinal('Hello' as never);
    await flushAsync();
    currentTts().handlers.onAudio(Buffer.from([5]) as never);
    expect(h.carrier?.play).toHaveBeenCalledWith(Buffer.from([5]));
    currentTts().handlers.onFlushed();
    expect(h.carrier?.checkpoint).toHaveBeenCalledWith('turn-2');
    h.carrier?.handlers.onPlayed('turn-1' as never);
    h.carrier?.handlers.onPlayed('turn-2' as never);
    const turn = mockEvent.mock.calls.find(([e]) => e.kind === 'AI_TURN')?.[0];
    expect(turn.message).toBe('Turn 2');
    expect(turn.latency).toEqual(
      expect.objectContaining({ stt_ms: expect.any(Number), llm_first_token_ms: expect.any(Number), tts_first_audio_ms: expect.any(Number), total_ms: expect.any(Number) })
    );
    await flushAsync();
    expect(mockAppend).toHaveBeenCalledWith(LOG, expect.objectContaining({ speaker: 'AGENT', text: 'Sure.' }));
    expect(emitCallTranscript).toHaveBeenCalledWith('agent-1', expect.objectContaining({ log_id: LOG, speaker: 'AGENT' }));
  });

  it('stops talking, drops queued audio and replaces the voice when the lead speaks over it', async () => {
    let release: () => void = () => undefined;
    mockStream.mockImplementationOnce(
      (req: { onDelta: (d: string) => void; signal: AbortSignal }) =>
        new Promise((resolve) => {
          req.onDelta('Main aapko ek lambi baat batati hoon. ');
          release = () => resolve({ ok: false, code: 'ABORTED', message: 'Stopped' });
        })
    );
    await startCall(false);
    const firstVoice = currentTts();
    const signal = mockStream.mock.calls[0][0].signal as AbortSignal;
    h.stt[0].handlers.onSpeechStart();
    expect(h.carrier?.clear).toHaveBeenCalled();
    expect(signal.aborted).toBe(true);
    expect(firstVoice.close).toHaveBeenCalled();
    expect(h.tts).toHaveLength(2);
    release();
    await flushAsync();
    expect(h.tts[1].flush).not.toHaveBeenCalled();
    expect(mockAppend).toHaveBeenCalledWith(LOG, expect.objectContaining({ speaker: 'AGENT', text: 'Main aapko ek lambi baat batati hoon. …' }));
  });

  it('ignores speech starting while the agent is silent', async () => {
    replyWith(['Hi.']);
    await startCall(false);
    currentTts().handlers.onFlushed();
    h.carrier?.handlers.onPlayed('turn-1' as never);
    h.stt[0].handlers.onSpeechStart();
    expect(h.carrier?.clear).not.toHaveBeenCalled();
  });

  it('hangs up after the goodbye has been heard when the agent ends the conversation', async () => {
    replyWith(['Hi.']);
    await startCall(false);
    replyWith(['Dhanyavaad, bye. [END_CALL]']);
    h.stt[0].handlers.onFinal('Bas itna hi' as never);
    await flushAsync();
    expect(spoken()).not.toContain('[END_CALL]');
    expect(mockEnd).not.toHaveBeenCalled();
    currentTts().handlers.onFlushed();
    h.carrier?.handlers.onPlayed('turn-2' as never);
    expect(mockEnd).toHaveBeenCalledWith(LOG, 'The agent ended the conversation');
  });

  it('asks again when the model fails before saying anything', async () => {
    replyWith([], { ok: false, code: 'UPSTREAM', message: 'Model down' });
    await startCall(false);
    expect(spoken()).toEqual(['Sorry, could you please say that again?']);
    expect(mockEvent).toHaveBeenCalledWith(expect.objectContaining({ kind: 'ERROR', message: 'Model: Model down', level: 'WARN' }));
  });
});

describe('the end of the call', () => {
  it('closes both sockets, keeps the history and transcript, and starts the summary', async () => {
    replyWith(['Hi.']);
    await startCall(false);
    h.carrier?.handlers.onClose();
    await flushAsync();
    await flushAsync();
    expect(h.stt[0].close).toHaveBeenCalled();
    expect(currentTts().close).toHaveBeenCalled();
    expect(communicationLogService.update).toHaveBeenCalledWith(LOG, { metadata: { ai_history: [{ role: 'assistant', content: 'Hi.' }] } });
    expect(communicationLogService.finalizeLiveTranscript).toHaveBeenCalledWith(LOG);
    expect(summarizeCallInBackground).toHaveBeenCalledWith(LOG);
    h.carrier?.handlers.onClose();
    await flushAsync();
    expect(communicationLogService.finalizeLiveTranscript).toHaveBeenCalledTimes(1);
  });
});

describe('errors and limits', () => {
  it('logs speech-to-text and voice errors at the right level', async () => {
    replyWith(['Hi.']);
    await startCall(false);
    h.stt[0].handlers.onError('chunk too large' as never, false as never);
    h.stt[0].handlers.onError('bad key' as never, true as never);
    currentTts().handlers.onError('Invalid speaker' as never);
    const levels = mockEvent.mock.calls.filter(([e]) => e.kind === 'ERROR').map(([e]) => [e.message, e.level]);
    expect(levels).toEqual([
      ['Speech-to-text: chunk too large', 'WARN'],
      ['Speech-to-text: bad key', 'ERROR'],
      ['Text-to-speech: Invalid speaker', 'WARN'],
    ]);
  });

  it('logs a model call that throws, even without an Error', async () => {
    mockStream.mockRejectedValueOnce('socket closed');
    await startCall(false);
    await flushAsync();
    expect(mockEvent).toHaveBeenCalledWith(expect.objectContaining({ kind: 'ERROR', message: 'Model: failed' }));
  });

  it('hangs up instead of answering once the conversation reaches its turn limit', async () => {
    mockStream.mockResolvedValue({ ok: true });
    await startCall(false);
    for (let i = 0; i < 40; i += 1) h.stt[0].handlers.onFinal(`baat ${i}` as never);
    await flushAsync();
    expect(mockEnd).toHaveBeenCalledWith(LOG, 'The conversation reached its turn limit');
    expect(mockStream).toHaveBeenCalledTimes(40);
  });

  it('ignores words heard after the call ended', async () => {
    replyWith(['Hi.']);
    await startCall(false);
    h.carrier?.handlers.onClose();
    await flushAsync();
    h.stt[0].handlers.onFinal('late words' as never);
    expect(mockStream).toHaveBeenCalledTimes(1);
  });
});

describe('Dynamic Content workflows', () => {
  const TOOL = { type: 'function', function: { name: 'enter_workflow', description: 'd', parameters: {} } };
  const enter = { id: 'c1', name: 'enter_workflow', arguments: '{"workflow_id":"wf1"}' };
  const load = CallWorkflowSession.load as jest.Mock;
  let fake: { instructions: jest.Mock; tools: jest.Mock; answer: jest.Mock };

  /** A model round with only text, as a real stream gives it. */
  const say = (deltas: string[]) => replyWith(deltas, { ok: true, toolCalls: [] });

  /** A model round that calls tools after streaming these deltas. */
  function toolRound(deltas: string[] = []) {
    mockStream.mockImplementationOnce(async (req: { onDelta: (d: string) => void }) => {
      for (const d of deltas) req.onDelta(d);
      return { ok: true, content: deltas.join(''), toolCalls: [enter] };
    });
  }

  beforeEach(() => {
    fake = {
      instructions: jest.fn(() => 'WORKFLOWS'),
      tools: jest.fn(() => [TOOL]),
      answer: jest.fn(async (calls: { id: string }[]) => calls.map((c) => ({ role: 'tool', tool_call_id: c.id, content: '{"ok":true}' }))),
    };
    load.mockResolvedValue(fake);
    (communicationLogService.get as jest.Mock).mockResolvedValue({ created_by: 'agent-1', entity_type: 'HOST_LEAD', entity_id: 'lead-1' });
  });

  afterEach(() => load.mockResolvedValue(null));

  it('offers the active workflows and their tools to the model, read for this lead', async () => {
    say(['Hi.']);
    await startCall(false);
    expect(load).toHaveBeenCalledWith({ log_id: LOG, provider: 'VOBIZ', entity_type: 'HOST_LEAD', lead_id: 'lead-1', agent_id: 'agent-1' });
    const req = mockStream.mock.calls[0][0];
    expect(req.messages).toEqual([{ role: 'system', content: 'SCRIPT\n\nWORKFLOWS\n\nRULES' }]);
    expect(req.tools).toEqual([TOOL]);
  });

  it('answers the tool calls, then goes on with the reply in the next round', async () => {
    toolRound(['Ek second']);
    say(['Aap weekend pe free hain?']);
    await startCall(false);
    await flushAsync();
    expect(fake.answer).toHaveBeenCalledWith([enter]);
    expect(spoken()).toEqual(['Ek second', 'Aap weekend pe free hain?']);
    const second = mockStream.mock.calls[1][0].messages;
    expect(second.slice(1)).toEqual([
      { role: 'assistant', content: 'Ek second', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'enter_workflow', arguments: enter.arguments } }] },
      { role: 'tool', tool_call_id: 'c1', content: '{"ok":true}' },
    ]);
    h.carrier?.handlers.onClose();
    await flushAsync();
    const saved = (communicationLogService.update as jest.Mock).mock.calls.find(([, patch]) => patch.metadata)?.[1].metadata.ai_history;
    // What was said before the tools is in the history once, with the calls; the rest after them.
    expect(saved.map((m: { role: string; content: unknown }) => [m.role, m.content])).toEqual([
      ['assistant', 'Ek second'],
      ['tool', '{"ok":true}'],
      ['assistant', 'Aap weekend pe free hain?'],
    ]);
  });

  it('stops answering tools after three rounds in one reply and logs it', async () => {
    mockStream.mockResolvedValue({ ok: true, content: '', toolCalls: [enter] });
    await startCall(false);
    for (let i = 0; i < 4; i += 1) await flushAsync();
    expect(fake.answer).toHaveBeenCalledTimes(3);
    expect(mockStream).toHaveBeenCalledTimes(4);
    expect(mockStream.mock.calls[1][0].messages[1].content).toBeNull();
    expect(mockEvent).toHaveBeenCalledWith(expect.objectContaining({ kind: 'ERROR', level: 'WARN', message: 'The AI took too many workflow steps in one reply' }));
    expect(currentTts().flush).toHaveBeenCalled();
    mockStream.mockReset();
  });

  it('keeps the history whole when the lead speaks while a tool is running', async () => {
    let release: () => void = () => undefined;
    fake.answer.mockImplementationOnce(
      (calls: { id: string }[]) =>
        new Promise((resolve) => {
          release = () => resolve(calls.map((c) => ({ role: 'tool', tool_call_id: c.id, content: '{"ok":true}' })));
        })
    );
    toolRound(['Ek second']);
    await startCall(false);
    h.stt[0].handlers.onSpeechStart();
    release();
    await flushAsync();
    // The interrupted reply is not continued.
    expect(mockStream).toHaveBeenCalledTimes(1);
    say(['Ji, boliye.']);
    h.stt[0].handlers.onFinal('Ek minute' as never);
    await flushAsync();
    expect(mockStream.mock.calls[1][0].messages.slice(1).map((m: { role: string; content: unknown }) => [m.role, m.content])).toEqual([
      ['assistant', 'Ek second'],
      ['tool', '{"ok":true}'],
      ['user', 'Ek minute'],
    ]);
    expect(mockAppend).toHaveBeenCalledWith(LOG, expect.objectContaining({ speaker: 'AGENT', text: 'Ek second …' }));
  });

  it('asks again when the model fails after a tool round that said nothing', async () => {
    toolRound();
    replyWith([], { ok: false, code: 'UPSTREAM', message: 'Model down' });
    await startCall(false);
    await flushAsync();
    expect(spoken()).toEqual(['Sorry, could you please say that again?']);
  });

  it('keeps what was already said when the model fails midway, without asking again', async () => {
    toolRound(['Ek second']);
    replyWith(['Aapka '], { ok: false, code: 'UPSTREAM', message: 'Model down' });
    await startCall(false);
    await flushAsync();
    expect(spoken()).toEqual(['Ek second', 'Aapka']);
    expect(mockEvent).toHaveBeenCalledWith(expect.objectContaining({ kind: 'ERROR', message: 'Model: Model down' }));
  });

  it('runs the call on its script alone when the workflows cannot load, or there is no call log', async () => {
    load.mockRejectedValueOnce(new Error('db down'));
    replyWith(['Hi.']);
    await startCall(false);
    expect(mockEvent).toHaveBeenCalledWith(expect.objectContaining({ kind: 'ERROR', level: 'WARN', message: 'Dynamic workflows could not load: db down' }));
    expect(mockStream.mock.calls[0][0].messages[0].content).toBe('SCRIPT\n\nRULES');
    expect(mockStream.mock.calls[0][0].tools).toBeUndefined();

    load.mockRejectedValueOnce('nope');
    replyWith(['Hi.']);
    await startCall(false);
    expect(mockEvent).toHaveBeenCalledWith(expect.objectContaining({ message: 'Dynamic workflows could not load: unknown error' }));

    load.mockClear();
    (communicationLogService.get as jest.Mock).mockResolvedValue(null);
    say(['Hi.']);
    await startCall(false);
    expect(load).not.toHaveBeenCalled();
  });
});
