/**
 * The call-audio WebSocket and the live-transcription session behind it:
 * only a token this server signed for a call that is still live opens a
 * stream, one session runs per call, and a portal call's two directions are
 * transcribed as lead and agent.
 */
import { EventEmitter } from 'node:events';

type Handlers = Record<string, (...args: never[]) => void>;
const h = {
  carrier: null as null | { handlers: Handlers; close: jest.Mock },
  stt: [] as { handlers: Handlers; connect: jest.Mock; close: jest.Mock; sendAudio: jest.Mock }[],
  sessions: [] as string[],
};

jest.mock('../../realtime/carrier.stream', () => ({
  CarrierStream: jest.fn().mockImplementation((_socket: unknown, handlers: Handlers) => {
    h.carrier = { handlers, close: jest.fn() };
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
jest.mock('../../realtime/ai.session', () => ({
  AiCallSession: jest.fn().mockImplementation((_ws: unknown, logId: string) => {
    h.sessions.push(`AI:${logId}`);
    return {};
  }),
}));
jest.mock('../../realtime/realtime.settings', () => ({ ...jest.requireActual('../../realtime/realtime.settings'), realtimeSettings: jest.fn() }));
jest.mock('../../vobiz/vobiz.config', () => ({ ...jest.requireActual('../../vobiz/vobiz.config'), vobizCallSettings: jest.fn() }));
jest.mock('@modules/crm/communicationLog/communicationLog.service', () => ({
  communicationLogService: {
    get: jest.fn(),
    getMetadata: jest.fn(async () => ({})),
    appendTranscriptSegment: jest.fn(async () => true),
    finalizeLiveTranscript: jest.fn(async () => ({})),
  },
}));
jest.mock('../../call.socket', () => ({ emitCallTranscript: jest.fn() }));
jest.mock('../../call.summary', () => ({ summarizeCallInBackground: jest.fn() }));
jest.mock('../../events/callEvent.service', () => ({ callEventService: { record: jest.fn() } }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn() } } }));

import type WebSocket from 'ws';
import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { summarizeCallInBackground } from '../../call.summary';
import { callEventService } from '../../events/callEvent.service';
import { realtimeSettings } from '../../realtime/realtime.settings';
import { vobizCallSettings } from '../../vobiz/vobiz.config';
import { signedStreamUrl } from '../../vobiz/vobiz.calls';
import { ListenSession } from '../../realtime/listen.session';
import { admitStream, attachCallStreamServer, liveStreamCount } from '../../realtime/realtime.server';

const LOG = '65f0000000000000000000aa';
const mockGet = communicationLogService.get as jest.Mock;
const settings = { apiKey: 'sk', wsBase: 'wss://x', sttModel: 'saaras:v4', ttsModel: 'bulbul:v3', defaultVoice: 'priya', endOfTurnMs: 500, maxCallMs: 600_000 };
const tokenPath = (kind: 'AI' | 'LISTEN') => {
  const url = new URL(signedStreamUrl('https://server.test', LOG, kind));
  return `${url.pathname}${url.search}`;
};
const flushAsync = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
  h.carrier = null;
  h.stt.length = 0;
  h.sessions.length = 0;
  mockGet.mockResolvedValue({ type: 'CALL', status: 'IN_PROGRESS', created_by: 'agent-1' });
  (realtimeSettings as jest.Mock).mockResolvedValue(settings);
  (vobizCallSettings as jest.Mock).mockResolvedValue({ language: 'auto' });
});

describe('admitStream', () => {
  it('admits a signed token for a live call, naming its kind', async () => {
    expect(await admitStream(tokenPath('AI'))).toEqual({ logId: LOG, kind: 'AI' });
    expect(await admitStream(tokenPath('LISTEN'))).toEqual({ logId: LOG, kind: 'LISTEN' });
  });

  it('refuses another path, a forged token, and a call that already ended', async () => {
    expect(await admitStream('/socket.io/?EIO=4')).toBeNull();
    expect(await admitStream('/vobiz/stream?token=forged.sig')).toBeNull();
    expect(await admitStream('/vobiz/stream')).toBeNull();
    mockGet.mockResolvedValueOnce({ type: 'CALL', status: 'COMPLETED' });
    expect(await admitStream(tokenPath('AI'))).toBe('ENDED');
    mockGet.mockResolvedValueOnce(null);
    expect(await admitStream(tokenPath('AI'))).toBe('ENDED');
  });
});

describe('attachCallStreamServer', () => {
  class FakeSocket extends EventEmitter {
    written = '';
    destroyed = false;
    write(chunk: string) {
      this.written += chunk;
      return true;
    }
    destroy() {
      this.destroyed = true;
    }
  }
  const upgrade = (server: EventEmitter, url: string) => {
    const socket = new FakeSocket();
    server.emit('upgrade', { url, headers: {} }, socket, Buffer.alloc(0));
    return socket;
  };

  it('answers 401 to a bad token and 410 to an ended call, and leaves other paths alone', async () => {
    const server = new EventEmitter();
    const wss = attachCallStreamServer(server as never);
    const handle = jest.spyOn(wss, 'handleUpgrade').mockImplementation(() => undefined);
    const forged = upgrade(server, '/vobiz/stream?token=forged.sig');
    mockGet.mockResolvedValueOnce({ type: 'CALL', status: 'FAILED' });
    const ended = upgrade(server, tokenPath('AI'));
    const other = upgrade(server, '/socket.io/?EIO=4');
    await flushAsync();
    await flushAsync();
    expect(forged.written).toContain('401');
    expect(forged.destroyed).toBe(true);
    expect(ended.written).toContain('410');
    expect(other.written).toBe('');
    expect(handle).not.toHaveBeenCalled();
  });

  it('opens one session per call: a reconnect replaces the old stream', async () => {
    const server = new EventEmitter();
    const wss = attachCallStreamServer(server as never);
    const sockets: (EventEmitter & { terminate: jest.Mock })[] = [];
    jest.spyOn(wss, 'handleUpgrade').mockImplementation((_req, _sock, _head, done) => {
      const ws = Object.assign(new EventEmitter(), { terminate: jest.fn() });
      sockets.push(ws);
      done(ws as never, _req);
    });
    upgrade(server, tokenPath('AI'));
    await flushAsync();
    await flushAsync();
    upgrade(server, tokenPath('AI'));
    await flushAsync();
    await flushAsync();
    expect(h.sessions).toEqual([`AI:${LOG}`, `AI:${LOG}`]);
    expect(sockets[0].terminate).toHaveBeenCalled();
    expect(liveStreamCount()).toBe(1);
    sockets[0].emit('close');
    expect(liveStreamCount()).toBe(1);
    sockets[1].emit('close');
    expect(liveStreamCount()).toBe(0);
  });

  it('answers 410 when the call cannot be looked up', async () => {
    const server = new EventEmitter();
    attachCallStreamServer(server as never);
    mockGet.mockRejectedValueOnce(new Error('db down'));
    const socket = upgrade(server, tokenPath('LISTEN'));
    await flushAsync();
    await flushAsync();
    expect(socket.written).toContain('410');
  });
});

describe('ListenSession', () => {
  it('transcribes the lead (inbound) and the agent (outbound) on their own sockets', async () => {
    new ListenSession({} as WebSocket, LOG);
    h.carrier?.handlers.onStart({ streamId: 's', callId: 'c' } as never);
    await flushAsync();
    await flushAsync();
    expect(h.stt).toHaveLength(2);
    h.carrier?.handlers.onAudio(Buffer.from([1]) as never, 'inbound' as never);
    h.carrier?.handlers.onAudio(Buffer.from([2]) as never, 'outbound' as never);
    expect(h.stt[0].sendAudio).toHaveBeenCalledWith(Buffer.from([1]));
    expect(h.stt[1].sendAudio).toHaveBeenCalledWith(Buffer.from([2]));
    h.stt[0].handlers.onFinal('Haan bataiye' as never);
    h.stt[1].handlers.onFinal('Namaste, Duncit se' as never);
    await flushAsync();
    expect(communicationLogService.appendTranscriptSegment).toHaveBeenCalledWith(LOG, expect.objectContaining({ speaker: 'LEAD', text: 'Haan bataiye' }));
    expect(communicationLogService.appendTranscriptSegment).toHaveBeenCalledWith(LOG, expect.objectContaining({ speaker: 'AGENT', text: 'Namaste, Duncit se' }));
  });

  it('swaps the sides on an agent-first call, whose streamed line is the agent’s', async () => {
    (communicationLogService.getMetadata as jest.Mock).mockResolvedValueOnce({ a_leg: 'AGENT' });
    new ListenSession({} as WebSocket, LOG);
    h.carrier?.handlers.onStart({ streamId: 's', callId: 'c' } as never);
    await flushAsync();
    await flushAsync();
    h.carrier?.handlers.onAudio(Buffer.from([1]) as never, 'inbound' as never);
    h.carrier?.handlers.onAudio(Buffer.from([2]) as never, 'outbound' as never);
    // stt[0] is the lead's socket, stt[1] the agent's: inbound (the agent) goes to the agent's.
    expect(h.stt[1].sendAudio).toHaveBeenCalledWith(Buffer.from([1]));
    expect(h.stt[0].sendAudio).toHaveBeenCalledWith(Buffer.from([2]));
  });

  it('keeps the usual sides when the call’s metadata is gone, and ignores audio before it starts', async () => {
    (communicationLogService.getMetadata as jest.Mock).mockResolvedValueOnce(null);
    new ListenSession({} as WebSocket, LOG);
    h.carrier?.handlers.onAudio(Buffer.from([9]) as never, 'inbound' as never);
    h.carrier?.handlers.onStart({ streamId: 's', callId: 'c' } as never);
    await flushAsync();
    await flushAsync();
    h.carrier?.handlers.onAudio(Buffer.from([1]) as never, 'inbound' as never);
    expect(h.stt[0].sendAudio).toHaveBeenCalledWith(Buffer.from([1]));
    expect(h.stt[0].sendAudio).not.toHaveBeenCalledWith(Buffer.from([9]));
  });

  it('finalizes the transcript and summarises once the call ends', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate'] });
    new ListenSession({} as WebSocket, LOG);
    h.carrier?.handlers.onStart({} as never);
    await flushAsync();
    await flushAsync();
    h.stt[0].handlers.onFinal('Theek hai' as never);
    h.carrier?.handlers.onClose();
    expect(h.carrier?.close).toHaveBeenCalled();
    expect(h.stt[0].close).toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(2500);
    await flushAsync();
    expect(communicationLogService.finalizeLiveTranscript).toHaveBeenCalledWith(LOG);
    expect(summarizeCallInBackground).toHaveBeenCalledWith(LOG);
  });

  it('warns on the timeline when it cannot start or a side reports an error', async () => {
    (realtimeSettings as jest.Mock).mockResolvedValueOnce({ ...settings, apiKey: '' });
    new ListenSession({} as WebSocket, LOG);
    h.carrier?.handlers.onStart({} as never);
    await flushAsync();
    await flushAsync();
    expect(callEventService.record).toHaveBeenCalledWith(expect.objectContaining({ kind: 'STREAM', level: 'WARN', message: expect.stringContaining('not transcribed live') }));
    new ListenSession({} as WebSocket, LOG);
    h.carrier?.handlers.onStart({} as never);
    await flushAsync();
    await flushAsync();
    h.stt[1].handlers.onError('closed (1011)' as never);
    expect(callEventService.record).toHaveBeenCalledWith(expect.objectContaining({ message: 'Live transcription (agent): closed (1011)' }));
  });
});
