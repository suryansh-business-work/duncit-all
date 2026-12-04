import WebSocket from 'ws';
import type { RealtimeSettings } from './realtime.settings';

/**
 * Sarvam's streaming text-to-speech socket (`/text-to-speech/ws`): text goes
 * in sentence by sentence as the model writes it, telephone μ-law audio
 * comes back in chunks, and a `final` event follows each flush. The socket is
 * opened before the call needs it and kept warm with a ping, so the first
 * reply does not pay for a TLS handshake.
 */

export interface TtsHandlers {
  onAudio: (mulaw: Buffer) => void;
  /** Every chunk of the last flush has been sent. */
  onFlushed: () => void;
  onError: (message: string) => void;
}

const OPEN_TIMEOUT_MS = 8_000;
const PING_MS = 20_000;
/** A WAV header, when a chunk arrives wrapped in one. */
const WAV_HEADER_BYTES = 44;

export function ttsUrl(settings: Pick<RealtimeSettings, 'wsBase' | 'ttsModel'>): string {
  const params = new URLSearchParams({ model: settings.ttsModel, send_completion_event: 'true' });
  return `${settings.wsBase}/text-to-speech/ws?${params.toString()}`;
}

/** Raw μ-law bytes of one audio message: a WAV wrapper, if Sarvam sent one, is dropped. */
export function rawAudio(base64: string): Buffer {
  const bytes = Buffer.from(base64, 'base64');
  return bytes.subarray(0, 4).toString('ascii') === 'RIFF' ? bytes.subarray(WAV_HEADER_BYTES) : bytes;
}

interface TtsMessage {
  type?: string;
  data?: { audio?: string; event_type?: string; message?: string };
}

export class SarvamTts {
  private socket: WebSocket | null = null;
  private ping: NodeJS.Timeout | null = null;
  private closed = false;
  /** Messages written before the socket opened: sent, in order, right after its config. */
  private queue: string[] = [];

  constructor(
    private readonly settings: RealtimeSettings,
    private readonly voice: string,
    private readonly language: string,
    private readonly handlers: TtsHandlers
  ) {}

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(ttsUrl(this.settings), { headers: { 'Api-Subscription-Key': this.settings.apiKey } });
      this.socket = socket;
      const timer = setTimeout(() => {
        socket.terminate();
        reject(new Error('Sarvam text-to-speech did not answer in time'));
      }, OPEN_TIMEOUT_MS);
      socket.once('open', () => {
        clearTimeout(timer);
        socket.send(
          JSON.stringify({
            type: 'config',
            data: {
              language_code: this.language,
              speaker: this.voice,
              speech_sample_rate: 8000,
              output_audio_codec: 'mulaw',
              // The smallest buffer Sarvam allows: speech starts after the first clause, not the first paragraph.
              min_buffer_size: 30,
              max_chunk_length: 150,
              enable_preprocessing: true,
            },
          })
        );
        for (const queued of this.queue.splice(0)) socket.send(queued);
        this.ping = setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'ping' }));
        }, PING_MS);
        this.ping.unref();
        resolve();
      });
      socket.once('error', (error) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error('Sarvam text-to-speech connection failed'));
      });
      socket.on('message', (raw) => this.handle(raw.toString()));
      socket.on('close', (code) => {
        this.stopPing();
        if (!this.closed && code !== 1000) this.handlers.onError(`Text-to-speech closed (${code})`);
      });
    });
  }

  private handle(raw: string): void {
    let msg: TtsMessage;
    try {
      msg = JSON.parse(raw) as TtsMessage;
    } catch {
      return;
    }
    if (msg.type === 'audio' && msg.data?.audio) this.handlers.onAudio(rawAudio(msg.data.audio));
    else if (msg.type === 'event' && msg.data?.event_type === 'final') this.handlers.onFlushed();
    else if (msg.type === 'error') this.handlers.onError(msg.data?.message || 'Text-to-speech error');
  }

  /** Send now when open; hold until it opens otherwise (a replaced voice socket is still connecting). */
  private send(message: Record<string, unknown>): void {
    if (this.closed) return;
    const raw = JSON.stringify(message);
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(raw);
    else this.queue.push(raw);
  }

  /** Text to speak; Sarvam buffers it until there is enough for a natural phrase. */
  speak(text: string): void {
    const trimmed = text.trim();
    if (trimmed) this.send({ type: 'text', data: { text: trimmed } });
  }

  /** Speak whatever is buffered: the end of one reply. */
  flush(): void {
    this.send({ type: 'flush' });
  }

  private stopPing(): void {
    if (this.ping) clearInterval(this.ping);
    this.ping = null;
  }

  close(): void {
    this.closed = true;
    this.queue = [];
    this.stopPing();
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.close(1000);
    else this.socket?.terminate();
  }
}
