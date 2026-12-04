import WebSocket from 'ws';

/**
 * The call side of a real-time session: Vobiz's audio-stream WebSocket.
 *
 * In: `start` (once, names the stream and call), `media` (≈20 ms of audio,
 * base64, tagged inbound/outbound), `playedStream` (a checkpoint we set has
 * been heard), `clearedAudio`. There is no `stop`: the stream ends when the
 * socket closes. Out: `playAudio`, `checkpoint`, `clearAudio`.
 */

export interface CarrierHandlers {
  onStart: (info: { streamId: string; callId: string }) => void;
  onAudio: (audio: Buffer, track: 'inbound' | 'outbound') => void;
  onPlayed?: (checkpoint: string) => void;
  onClose: () => void;
}

/** 40 ms of 8 kHz μ-law: inside Vobiz's recommended 20–60 ms per message. */
export const PLAY_CHUNK_BYTES = 320;

interface CarrierMessage {
  event?: string;
  start?: { streamId?: string; callId?: string };
  streamId?: string;
  name?: string;
  media?: { track?: string; payload?: string };
}

export class CarrierStream {
  private streamId = '';

  constructor(
    private readonly socket: WebSocket,
    private readonly handlers: CarrierHandlers
  ) {
    socket.on('message', (raw) => this.handle(raw.toString()));
    socket.on('close', () => handlers.onClose());
    socket.on('error', () => socket.terminate());
  }

  private handle(raw: string): void {
    let msg: CarrierMessage;
    try {
      msg = JSON.parse(raw) as CarrierMessage;
    } catch {
      return;
    }
    if (msg.event === 'start') {
      this.streamId = msg.start?.streamId ?? msg.streamId ?? '';
      this.handlers.onStart({ streamId: this.streamId, callId: msg.start?.callId ?? '' });
    } else if (msg.event === 'media' && msg.media?.payload) {
      this.handlers.onAudio(Buffer.from(msg.media.payload, 'base64'), msg.media.track === 'outbound' ? 'outbound' : 'inbound');
    } else if (msg.event === 'playedStream' && msg.name) {
      this.handlers.onPlayed?.(msg.name);
    }
  }

  private send(payload: Record<string, unknown>): void {
    if (this.socket.readyState === WebSocket.OPEN && this.streamId) this.socket.send(JSON.stringify({ ...payload, streamId: this.streamId }));
  }

  /** Play μ-law audio to the lead, in small messages so a barge-in can cut it short. */
  play(mulaw: Buffer): void {
    for (let at = 0; at < mulaw.length; at += PLAY_CHUNK_BYTES) {
      this.send({
        event: 'playAudio',
        media: { contentType: 'audio/x-mulaw', sampleRate: 8000, payload: mulaw.subarray(at, at + PLAY_CHUNK_BYTES).toString('base64') },
      });
    }
  }

  /** Mark a point in what has been queued; `onPlayed` fires once the lead has heard up to it. */
  checkpoint(name: string): void {
    this.send({ event: 'checkpoint', name });
  }

  /** Drop everything queued but not yet heard (the lead started talking). */
  clear(): void {
    this.send({ event: 'clearAudio' });
  }

  close(): void {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.close(1000);
  }
}
