import WebSocket from 'ws';
import type { RealtimeSettings } from './realtime.settings';

/**
 * Sarvam's real-time speech-to-text socket
 * (`/speech-to-text-realtime/ws`): telephone μ-law audio in, voice-activity
 * events and partial/final transcripts out. Audio is sent in ~100 ms frames,
 * which is what Sarvam asks for; the phone line delivers 20 ms ones.
 */

export interface SttHandlers {
  onSpeechStart?: () => void;
  onSpeechEnd?: () => void;
  onFinal: (text: string, language: string | null) => void;
  onError: (message: string, fatal: boolean) => void;
  onClose?: () => void;
}

/** 100 ms of 8 kHz μ-law. */
export const STT_FRAME_BYTES = 800;
const OPEN_TIMEOUT_MS = 8_000;
/** After `end`, how long the last utterance's transcript may take before the socket is closed anyway. */
const DRAIN_MS = 2_000;

export function sttUrl(settings: Pick<RealtimeSettings, 'wsBase' | 'sttModel' | 'endOfTurnMs'>, language: string): string {
  const params = new URLSearchParams({
    language_code: language,
    model: settings.sttModel,
    stream_type: 'fast',
    // English words stay in Latin script, Indic in its own: how Hinglish is spoken.
    mode: 'codemix',
    endpointing: 'vad',
    encoding: 'mulaw',
    sample_rate: '8000',
    silence_duration_ms: String(settings.endOfTurnMs),
  });
  return `${settings.wsBase}/speech-to-text-realtime/ws?${params.toString()}`;
}

interface SttMessage {
  event?: string;
  text?: string;
  language?: string;
  message?: string;
  is_fatal?: boolean;
  code?: string;
}

export class SarvamStt {
  private socket: WebSocket | null = null;
  private pending: Buffer[] = [];
  private pendingBytes = 0;
  private closed = false;

  constructor(
    private readonly settings: RealtimeSettings,
    private readonly language: string,
    private readonly handlers: SttHandlers
  ) {}

  /** Resolves once the socket is open; rejects when it cannot open in time. */
  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(sttUrl(this.settings, this.language), {
        headers: { 'Api-Subscription-Key': this.settings.apiKey },
      });
      this.socket = socket;
      const timer = setTimeout(() => {
        socket.terminate();
        reject(new Error('Sarvam speech-to-text did not answer in time'));
      }, OPEN_TIMEOUT_MS);
      socket.once('open', () => {
        clearTimeout(timer);
        resolve();
      });
      socket.once('error', (error) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error('Sarvam speech-to-text connection failed'));
      });
      socket.on('message', (raw) => this.handle(raw.toString()));
      socket.on('close', (code, reason) => {
        const why = reason.length ? `${code}: ${reason.toString()}` : String(code);
        if (!this.closed && code !== 1000) this.handlers.onError(`Speech-to-text closed (${why})`, true);
        this.handlers.onClose?.();
      });
    });
  }

  private handle(raw: string): void {
    let msg: SttMessage;
    try {
      msg = JSON.parse(raw) as SttMessage;
    } catch {
      return;
    }
    switch (msg.event) {
      case 'vad.speech_start':
        this.handlers.onSpeechStart?.();
        break;
      case 'vad.speech_end':
        this.handlers.onSpeechEnd?.();
        break;
      case 'transcript.final': {
        const text = (msg.text ?? '').trim();
        if (text) this.handlers.onFinal(text, msg.language ?? null);
        break;
      }
      case 'error':
        this.handlers.onError(msg.message || msg.code || 'Speech-to-text error', msg.is_fatal === true);
        break;
      default:
        break;
    }
  }

  /** Queue caller audio; a full 100 ms frame goes out at once. */
  sendAudio(chunk: Buffer): void {
    if (this.closed) return;
    this.pending.push(chunk);
    this.pendingBytes += chunk.length;
    if (this.pendingBytes >= STT_FRAME_BYTES) this.flushAudio();
  }

  private flushAudio(): void {
    if (!this.pendingBytes || this.socket?.readyState !== WebSocket.OPEN) return;
    const frame = Buffer.concat(this.pending, this.pendingBytes);
    this.pending = [];
    this.pendingBytes = 0;
    this.socket.send(JSON.stringify({ event: 'audio_input', audio: frame.toString('base64') }));
  }

  /** Finish the pending utterance (its transcript can still arrive for a moment), then close. */
  close(): void {
    if (this.closed) return;
    this.flushAudio();
    this.closed = true;
    const socket = this.socket;
    if (socket?.readyState !== WebSocket.OPEN) {
      socket?.terminate();
      return;
    }
    socket.send(JSON.stringify({ event: 'end' }));
    setTimeout(() => {
      if (socket.readyState === WebSocket.OPEN) socket.close(1000);
    }, DRAIN_MS).unref();
  }
}
