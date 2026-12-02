/**
 * The edges of the real-time pieces: sockets closed or refused before they
 * open, a stream start message in Vobiz's flat form, languages that are not
 * set, clauses too short to cut, a transcript segment that fails to save.
 */
import { EventEmitter } from 'node:events';

jest.mock('ws', () => {
  const { EventEmitter: Emitter } = jest.requireActual<typeof import('node:events')>('node:events');
  class FakeWebSocket extends Emitter {
    static readonly OPEN = 1;
    static instances: FakeWebSocket[] = [];
    readyState = 0;
    sent: string[] = [];
    terminated = false;
    closedWith: number | null = null;
    constructor(public url: string) {
      super();
      FakeWebSocket.instances.push(this);
    }
    send(raw: string) {
      this.sent.push(raw);
    }
    close(code: number) {
      this.closedWith = code;
    }
    terminate() {
      this.terminated = true;
    }
  }
  return { __esModule: true, default: FakeWebSocket, WebSocket: FakeWebSocket };
});
jest.mock('@modules/crm/communicationLog/communicationLog.service', () => ({
  communicationLogService: { appendTranscriptSegment: jest.fn(), finalizeLiveTranscript: jest.fn() },
}));
jest.mock('../../call.socket', () => ({ emitCallTranscript: jest.fn() }));
jest.mock('../../call.summary', () => ({ summarizeCallInBackground: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn() } } }));

import WebSocket from 'ws';
import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { emitCallTranscript } from '../../call.socket';
import { summarizeCallInBackground } from '../../call.summary';
import { logs } from '@observability/log';
import { SarvamStt } from '../../realtime/sarvam.stt';
import { SarvamTts } from '../../realtime/sarvam.tts';
import { CarrierStream } from '../../realtime/carrier.stream';
import { SpeechChunker } from '../../realtime/speech.chunker';
import { sttLanguage, ttsLanguage } from '../../realtime/realtime.settings';
import { TranscriptWriter } from '../../realtime/transcript.writer';

type Fake = EventEmitter & { readyState: number; sent: string[]; terminated: boolean; closedWith: number | null };
const Fake = WebSocket as unknown as { instances: Fake[] };
const last = () => Fake.instances[Fake.instances.length - 1];
const settings = { apiKey: 'sk', wsBase: 'wss://x', sttModel: 'saaras:v4', ttsModel: 'bulbul:v3', defaultVoice: 'priya', endOfTurnMs: 500, maxCallMs: 60_000 };
const flushAsync = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
  Fake.instances.length = 0;
});

describe('sockets that never opened', () => {
  it('speech-to-text is torn down on close and says nothing when it closes normally', () => {
    const onError = jest.fn();
    const stt = new SarvamStt(settings, 'auto', { onFinal: jest.fn(), onError });
    stt.connect().catch(() => undefined);
    stt.close();
    expect(last().terminated).toBe(true);
    last().emit('close', 1000, Buffer.alloc(0));
    expect(onError).not.toHaveBeenCalled();
  });

  it('the voice is torn down on close, rejects a refused or silent connection, and reports a reasonless error', async () => {
    jest.useFakeTimers();
    const tts = new SarvamTts(settings, 'priya', 'hi-IN', { onAudio: jest.fn(), onFlushed: jest.fn(), onError: jest.fn() });
    const silent = tts.connect();
    jest.advanceTimersByTime(8000);
    await expect(silent).rejects.toThrow('did not answer in time');
    expect(last().terminated).toBe(true);

    const refused = new SarvamTts(settings, 'priya', 'hi-IN', { onAudio: jest.fn(), onFlushed: jest.fn(), onError: jest.fn() });
    const pending = refused.connect();
    last().emit('error', 'not an Error');
    await expect(pending).rejects.toThrow('Sarvam text-to-speech connection failed');
    refused.close();
    expect(last().terminated).toBe(true);
  });

  it('speech-to-text rejects a reasonless error with its own message', async () => {
    const pending = new SarvamStt(settings, 'auto', { onFinal: jest.fn(), onError: jest.fn() }).connect();
    last().emit('error', 'odd');
    await expect(pending).rejects.toThrow('Sarvam speech-to-text connection failed');
  });
});

describe('the call stream', () => {
  it('accepts a start message that carries the stream id at the top, and ignores a close once closed', () => {
    const socket = new (WebSocket as unknown as new (url: string) => Fake)('vobiz');
    const onStart = jest.fn();
    const stream = new CarrierStream(socket as unknown as WebSocket, { onStart, onAudio: jest.fn(), onClose: jest.fn() });
    socket.emit('message', Buffer.from(JSON.stringify({ event: 'start', streamId: 'flat-1' })));
    expect(onStart).toHaveBeenCalledWith({ streamId: 'flat-1', callId: '' });
    socket.emit('message', Buffer.from(JSON.stringify({ event: 'start' })));
    expect(onStart).toHaveBeenLastCalledWith({ streamId: '', callId: '' });
    stream.close();
    expect(socket.closedWith).toBeNull();
  });
});

describe('languages and pieces', () => {
  it('treats a missing language as Hindi for the voice and auto for speech-to-text', () => {
    expect(ttsLanguage(null)).toBe('hi-IN');
    expect(sttLanguage(undefined)).toBe('auto');
  });

  it('does not cut a long clause whose only comma is near its start', () => {
    expect(new SpeechChunker().push('Haan, humare paas Lucknow mein bahut saare community events')).toEqual([]);
  });
});

describe('TranscriptWriter', () => {
  it('logs a segment that could not be saved, emits only new ones, and skips the summary when nothing was said', async () => {
    const writer = new TranscriptWriter('L1');
    writer.setOwner('agent-1');
    (communicationLogService.appendTranscriptSegment as jest.Mock).mockRejectedValueOnce(new Error('db down')).mockResolvedValueOnce(false);
    writer.add('LEAD', 'pehla');
    writer.add('AGENT', 'doosra');
    writer.add('AGENT', '   ');
    await flushAsync();
    expect(logs.server.warn).toHaveBeenCalledWith('crm', 'call-transcript', expect.objectContaining({ log_id: 'L1' }));
    expect(emitCallTranscript).not.toHaveBeenCalled();
    (communicationLogService.finalizeLiveTranscript as jest.Mock).mockResolvedValueOnce(null);
    await writer.finish();
    expect(summarizeCallInBackground).not.toHaveBeenCalled();
    await new TranscriptWriter('L2').finish();
    expect(communicationLogService.finalizeLiveTranscript).toHaveBeenCalledTimes(1);
  });
});
