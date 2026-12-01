import { logs } from '@observability/log';
import type { AuthedSocket } from '@realtime/io';
import { answerToRecord, askToRecord, inCall } from './staffCallConsent';

interface RecordingSignal {
  to?: string;
  allowed?: boolean;
  recording?: boolean;
}

/**
 * The four things said about recording a call.
 *
 * Asking and answering are checked here, so an answer nobody asked for is
 * worth nothing. "I am recording" and "please stop" only travel between two
 * people who are on a call with each other.
 */
export function attachRecordingRelay(socket: AuthedSocket, userId: string, room: (id: string) => string): void {
  const listen = (event: string, accepts: (peerId: string, signal: RecordingSignal) => boolean, body: (signal: RecordingSignal) => object) => {
    socket.on(event, (signal?: RecordingSignal) => {
      const peerId = signal?.to;
      if (!signal || typeof peerId !== 'string' || !accepts(peerId, signal)) return;
      logs.server.info('staffChat', 'callRecording', { event, from: userId, to: peerId, ...body(signal) });
      socket.to(room(peerId)).emit(event, { ...body(signal), from: userId });
    });
  };

  const together = (peerId: string) => inCall(userId, peerId);
  const nothing = () => ({});

  listen('call_record_ask', (peerId) => askToRecord(userId, peerId), nothing);
  listen('call_record_reply', (peerId, signal) => answerToRecord(userId, peerId, signal.allowed === true), (signal) => ({ allowed: signal.allowed === true }));
  listen('call_record_state', together, (signal) => ({ recording: signal.recording === true }));
  listen('call_record_stop', together, nothing);
}
