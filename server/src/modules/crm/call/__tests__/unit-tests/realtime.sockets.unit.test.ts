/**
 * The three sockets of a real-time call, against a fake WebSocket: Sarvam's
 * speech-to-text (100 ms frames out, VAD + final transcripts in), Sarvam's
 * voice (config first, text queued until open, μ-law audio and flush events
 * in) and Vobiz's call stream (start/media/playedStream in, playAudio in
 * 40 ms chunks, checkpoint and clearAudio out).
 */
import { EventEmitter } from 'node:events';

jest.mock('ws', () => {
  const { EventEmitter: Emitter } = jest.requireActual<typeof import('node:events')>('node:events');
  class FakeWebSocket extends Emitter {
    static readonly OPEN = 1;
    static instances: FakeWebSocket[] = [];
    readyState = 0;
    sent: string[] = [];
    closedWith: number | null = null;
    terminated = false;
    constructor(
      public url: string,
      public options?: { headers?: Record<string, string> }
    ) {
      super();
      FakeWebSocket.instances.push(this);
    }
    send(raw: string) {
      this.sent.push(raw);
    }
    close(code: number) {
      this.closedWith = code;
      this.readyState = 3;
    }
    terminate() {
      this.terminated = true;
      this.readyState = 3;
    }
    open() {
      this.readyState = 1;
      this.emit('open');
    }
    receive(message: unknown) {
      this.emit('message', Buffer.from(JSON.stringify(message)));
    }
  }
  return { __esModule: true, default: FakeWebSocket, WebSocket: FakeWebSocket };
});

import WebSocket from 'ws';
import { SarvamStt, STT_FRAME_BYTES } from '../../realtime/sarvam.stt';
import { SarvamTts } from '../../realtime/sarvam.tts';
import { CarrierStream, PLAY_CHUNK_BYTES } from '../../realtime/carrier.stream';

interface Fake extends EventEmitter {
  url: string;
  options?: { headers?: Record<string, string> };
  readyState: number;
  sent: string[];
  closedWith: number | null;
  terminated: boolean;
  open(): void;
  receive(message: unknown): void;
}
const Fake = WebSocket as unknown as { instances: Fake[] };
const last = () => Fake.instances[Fake.instances.length - 1];
const sentJson = (socket: Fake) => socket.sent.map((raw) => JSON.parse(raw) as Record<string, unknown>);
const settings = { apiKey: 'sk-test', wsBase: 'wss://api.sarvam.test', sttModel: 'saaras:v4', ttsModel: 'bulbul:v3', defaultVoice: 'priya', endOfTurnMs: 500, maxCallMs: 60_000 };

beforeEach(() => {
  Fake.instances.length = 0;
  jest.useRealTimers();
});

describe('SarvamStt', () => {
  const handlers = () => ({ onSpeechStart: jest.fn(), onSpeechEnd: jest.fn(), onFinal: jest.fn(), onError: jest.fn(), onClose: jest.fn() });

  it('opens with the subscription key and sends audio in 100 ms frames', async () => {
    const h = handlers();
    const stt = new SarvamStt(settings, 'auto', h);
    const opened = stt.connect();
    const socket = last();
    expect(socket.options?.headers).toEqual({ 'Api-Subscription-Key': 'sk-test' });
    socket.open();
    await opened;
    stt.sendAudio(Buffer.alloc(160, 1));
    expect(socket.sent).toHaveLength(0);
    for (let i = 0; i < 4; i += 1) stt.sendAudio(Buffer.alloc(160, 1));
    const [frame] = sentJson(socket);
    expect(frame.event).toBe('audio_input');
    expect(Buffer.from(String(frame.audio), 'base64')).toHaveLength(STT_FRAME_BYTES);
  });

  it('reports speech start/end, final words (not empty ones) and errors', async () => {
    const h = handlers();
    const stt = new SarvamStt(settings, 'hi-IN', h);
    const opened = stt.connect();
    last().open();
    await opened;
    const socket = last();
    socket.receive({ event: 'vad.speech_start' });
    socket.receive({ event: 'vad.speech_end' });
    socket.receive({ event: 'transcript.partial', text: 'hel' });
    socket.receive({ event: 'transcript.final', text: '  hello ji ', language: 'hi-IN' });
    socket.receive({ event: 'transcript.final', text: '   ' });
    socket.receive({ event: 'error', message: 'chunk too large', is_fatal: false });
    socket.emit('message', Buffer.from('not json'));
    expect(h.onSpeechStart).toHaveBeenCalledTimes(1);
    expect(h.onSpeechEnd).toHaveBeenCalledTimes(1);
    expect(h.onFinal).toHaveBeenCalledTimes(1);
    expect(h.onFinal).toHaveBeenCalledWith('hello ji', 'hi-IN');
    expect(h.onError).toHaveBeenCalledWith('chunk too large', false);
  });

  it('flushes the last audio, ends the utterance, and closes after a drain window', async () => {
    jest.useFakeTimers();
    const h = handlers();
    const stt = new SarvamStt(settings, 'auto', h);
    const opened = stt.connect();
    last().open();
    await opened;
    const socket = last();
    stt.sendAudio(Buffer.alloc(100));
    stt.close();
    expect(sentJson(socket).map((m) => m.event)).toEqual(['audio_input', 'end']);
    expect(socket.closedWith).toBeNull();
    jest.advanceTimersByTime(2000);
    expect(socket.closedWith).toBe(1000);
    stt.sendAudio(Buffer.alloc(900));
    expect(socket.sent).toHaveLength(2);
  });

  it('says so when the socket drops unexpectedly, and rejects a socket that never opens', async () => {
    const h = handlers();
    const stt = new SarvamStt(settings, 'auto', h);
    const opened = stt.connect();
    last().open();
    await opened;
    last().emit('close', 1011, Buffer.from('internal'));
    expect(h.onError).toHaveBeenCalledWith('Speech-to-text closed (1011: internal)', true);
    expect(h.onClose).toHaveBeenCalled();

    const failing = new SarvamStt(settings, 'auto', handlers()).connect();
    last().emit('error', new Error('403'));
    await expect(failing).rejects.toThrow('403');
  });

  it('times out a socket that never answers', async () => {
    jest.useFakeTimers();
    const pending = new SarvamStt(settings, 'auto', handlers()).connect();
    jest.advanceTimersByTime(8000);
    await expect(pending).rejects.toThrow('did not answer in time');
    expect(last().terminated).toBe(true);
  });
});

describe('SarvamTts', () => {
  const handlers = () => ({ onAudio: jest.fn(), onFlushed: jest.fn(), onError: jest.fn() });

  it('sends its telephone config first, then text that was written before it opened', async () => {
    const h = handlers();
    const tts = new SarvamTts(settings, 'shubh', 'hi-IN', h);
    const opened = tts.connect();
    tts.speak('  Namaste!  ');
    tts.flush();
    tts.speak('   ');
    expect(last().sent).toHaveLength(0);
    last().open();
    await opened;
    expect(sentJson(last())).toEqual([
      {
        type: 'config',
        data: expect.objectContaining({ language_code: 'hi-IN', speaker: 'shubh', speech_sample_rate: 8000, output_audio_codec: 'mulaw', min_buffer_size: 30 }),
      },
      { type: 'text', data: { text: 'Namaste!' } },
      { type: 'flush' },
    ]);
    tts.speak('Aap kaise hain?');
    expect(sentJson(last())[3]).toEqual({ type: 'text', data: { text: 'Aap kaise hain?' } });
  });

  it('hands out audio, the end of each flush and errors', async () => {
    const h = handlers();
    const tts = new SarvamTts(settings, 'priya', 'en-IN', h);
    const opened = tts.connect();
    last().open();
    await opened;
    last().receive({ type: 'audio', data: { audio: Buffer.from([1, 2, 3]).toString('base64') } });
    last().receive({ type: 'event', data: { event_type: 'final' } });
    last().receive({ type: 'error', data: { message: 'Invalid speaker' } });
    expect([...(h.onAudio.mock.calls[0][0] as Buffer)]).toEqual([1, 2, 3]);
    expect(h.onFlushed).toHaveBeenCalledTimes(1);
    expect(h.onError).toHaveBeenCalledWith('Invalid speaker');
  });

  it('keeps the socket warm with a ping, and stops once closed', async () => {
    jest.useFakeTimers();
    const tts = new SarvamTts(settings, 'priya', 'hi-IN', handlers());
    const opened = tts.connect();
    last().open();
    await opened;
    jest.advanceTimersByTime(20_000);
    expect(sentJson(last()).at(-1)).toEqual({ type: 'ping' });
    tts.close();
    expect(last().closedWith).toBe(1000);
    tts.speak('after close');
    expect(sentJson(last()).at(-1)).toEqual({ type: 'ping' });
  });

  it('reports an unexpected drop but not its own close', async () => {
    const h = handlers();
    const tts = new SarvamTts(settings, 'priya', 'hi-IN', h);
    const opened = tts.connect();
    last().open();
    await opened;
    last().emit('close', 1006);
    expect(h.onError).toHaveBeenCalledWith('Text-to-speech closed (1006)');
  });
});

describe('CarrierStream', () => {
  const make = () => {
    const socket = new (WebSocket as unknown as new (url: string) => Fake)('vobiz');
    socket.readyState = 1;
    const handlers = { onStart: jest.fn(), onAudio: jest.fn(), onPlayed: jest.fn(), onClose: jest.fn() };
    const stream = new CarrierStream(socket as unknown as WebSocket, handlers);
    return { socket, handlers, stream };
  };

  it('reads start, both audio tracks and played checkpoints', () => {
    const { socket, handlers } = make();
    socket.receive({ event: 'start', start: { streamId: 's1', callId: 'c1' } });
    socket.receive({ event: 'media', media: { track: 'inbound', payload: Buffer.from([7]).toString('base64') } });
    socket.receive({ event: 'media', media: { track: 'outbound', payload: Buffer.from([8]).toString('base64') } });
    socket.receive({ event: 'playedStream', name: 'turn-1' });
    socket.receive({ event: 'clearedAudio' });
    socket.emit('message', Buffer.from('garbage'));
    expect(handlers.onStart).toHaveBeenCalledWith({ streamId: 's1', callId: 'c1' });
    expect(handlers.onAudio.mock.calls.map(([audio, track]) => [[...audio], track])).toEqual([
      [[7], 'inbound'],
      [[8], 'outbound'],
    ]);
    expect(handlers.onPlayed).toHaveBeenCalledWith('turn-1');
  });

  it('sends nothing before Vobiz names the stream', () => {
    const { socket, stream } = make();
    stream.play(Buffer.alloc(10));
    stream.clear();
    expect(socket.sent).toHaveLength(0);
  });

  it('plays audio in 40 ms chunks and sends checkpoint and clear for the stream', () => {
    const { socket, stream } = make();
    socket.receive({ event: 'start', start: { streamId: 's1', callId: 'c1' } });
    stream.play(Buffer.alloc(PLAY_CHUNK_BYTES * 2 + 10));
    stream.checkpoint('turn-2');
    stream.clear();
    const sent = sentJson(socket);
    expect(sent.slice(0, 3).map((m) => Buffer.from(String((m.media as { payload: string }).payload), 'base64').length)).toEqual([320, 320, 10]);
    expect(sent[0]).toMatchObject({ event: 'playAudio', streamId: 's1', media: { contentType: 'audio/x-mulaw', sampleRate: 8000 } });
    expect(sent[3]).toEqual({ event: 'checkpoint', name: 'turn-2', streamId: 's1' });
    expect(sent[4]).toEqual({ event: 'clearAudio', streamId: 's1' });
  });

  it('tells the session when the call stream closes, and closes it on request', () => {
    const { socket, handlers, stream } = make();
    stream.close();
    expect(socket.closedWith).toBe(1000);
    socket.emit('close');
    expect(handlers.onClose).toHaveBeenCalled();
    socket.emit('error', new Error('reset'));
    expect(socket.terminated).toBe(true);
  });
});
