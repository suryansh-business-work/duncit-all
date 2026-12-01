import { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';

/** How long nobody answers before we say so. A late answer still counts. */
export const ASK_WAIT_MS = 30_000;

export type AskStage = 'IDLE' | 'WAITING' | 'NO_ANSWER' | 'REFUSED';

/** What the other person said about recording. */
interface RecordSignal {
  from?: string;
  allowed?: boolean;
  recording?: boolean;
}

interface Options {
  socket: Socket | null;
  peerId: string | null;
  connected: boolean;
  /** The take on THIS side is running. */
  recording: boolean;
  /** Starts the recorder when it is idle, stops it when it is running. */
  toggleRecorder: () => void;
}

/**
 * Nobody is recorded without being asked.
 *
 * The record button asks the other person first, and the recorder starts only
 * on their yes. While it runs their window says so and lets them stop it. The
 * server relays all of it and keeps the yes; without one the recording is never
 * turned into text.
 */
export function useRecordingConsent({ socket, peerId, connected, recording, toggleRecorder }: Readonly<Options>) {
  const [ask, setAsk] = useState<AskStage>('IDLE');
  /** They asked us, and we have not answered. */
  const [asked, setAsked] = useState(false);
  const [peerRecording, setPeerRecording] = useState(false);
  /** Read from socket handlers, which must not be re-registered per render. */
  const now = useRef({ ask, recording, toggleRecorder });
  now.current = { ask, recording, toggleRecorder };

  useEffect(() => {
    setAsk('IDLE');
    setAsked(false);
    setPeerRecording(false);
  }, [connected, peerId]);

  useEffect(() => {
    if (ask !== 'WAITING') return undefined;
    const id = globalThis.setTimeout(() => setAsk('NO_ANSWER'), ASK_WAIT_MS);
    return () => globalThis.clearTimeout(id);
  }, [ask]);

  // Told on the way in and on the way out, and never before there was a take.
  const told = useRef(false);
  useEffect(() => {
    if (!connected || !peerId) {
      told.current = false;
      return;
    }
    if (recording === told.current) return;
    told.current = recording;
    socket?.emit('call_record_state', { to: peerId, recording });
  }, [socket, connected, peerId, recording]);

  useEffect(() => {
    if (!socket || !connected || !peerId) return undefined;
    const ours = (act: (signal: RecordSignal) => void) => (signal: RecordSignal) => {
      if (signal.from === peerId) act(signal);
    };
    const onAsk = ours(() => setAsked(true));
    const onReply = ours((signal) => {
      const open = now.current.ask === 'WAITING' || now.current.ask === 'NO_ANSWER';
      if (!open) return;
      setAsk(signal.allowed ? 'IDLE' : 'REFUSED');
      if (signal.allowed && !now.current.recording) now.current.toggleRecorder();
    });
    const onState = ours((signal) => setPeerRecording(signal.recording === true));
    const onStop = ours(() => {
      if (now.current.recording) now.current.toggleRecorder();
    });

    socket.on('call_record_ask', onAsk);
    socket.on('call_record_reply', onReply);
    socket.on('call_record_state', onState);
    socket.on('call_record_stop', onStop);
    return () => {
      socket.off('call_record_ask', onAsk);
      socket.off('call_record_reply', onReply);
      socket.off('call_record_state', onState);
      socket.off('call_record_stop', onStop);
    };
  }, [socket, connected, peerId]);

  /** The record button: stop a running take, or ask for a new one. */
  const toggle = useCallback(() => {
    if (recording) {
      toggleRecorder();
      return;
    }
    if (!connected || !peerId) return;
    setAsk('WAITING');
    socket?.emit('call_record_ask', { to: peerId });
  }, [recording, toggleRecorder, connected, peerId, socket]);

  const reply = useCallback(
    (allowed: boolean) => {
      setAsked(false);
      socket?.emit('call_record_reply', { to: peerId, allowed });
    },
    [socket, peerId]
  );

  /** Ask them to stop. The notice goes when they confirm they have. */
  const stopPeer = useCallback(() => {
    socket?.emit('call_record_stop', { to: peerId });
  }, [socket, peerId]);

  const dismiss = useCallback(() => setAsk('IDLE'), []);

  return { ask, asked, peerRecording, toggle, reply, stopPeer, dismiss };
}
