import { useCallback, useEffect, useRef, useState } from 'react';
import { DICTATION_TICK_MS, levelFromWave, pushLevel, silentLevels, type DictationPhase } from '@duncit/utils';

/** Why listening could not start. */
export type DictationRefusal = 'UNSUPPORTED' | 'PERMISSION';

interface Open {
  recorder: MediaRecorder;
  chunks: Blob[];
  context: AudioContext | null;
  timer: ReturnType<typeof setInterval> | null;
}

/** Let go of the microphone and of the meter. */
function release({ recorder, context, timer }: Open): void {
  if (timer !== null) clearInterval(timer);
  recorder.stream.getTracks().forEach((track) => track.stop());
  // Closing a context that is closing already is refused, and changes nothing.
  context?.close().catch(() => undefined);
}

/** Read the loudness of the microphone every tick, for the wave. */
function meter(stream: MediaStream, onLevel: (level: number) => void): Pick<Open, 'context' | 'timer'> {
  if (typeof AudioContext === 'undefined') return { context: null, timer: null };
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  context.createMediaStreamSource(stream).connect(analyser);
  const frame = new Uint8Array(analyser.fftSize);
  const timer = setInterval(() => {
    analyser.getByteTimeDomainData(frame);
    onLevel(levelFromWave(frame));
  }, DICTATION_TICK_MS);
  return { context, timer };
}

/** Stop recording and hand back everything that was said. */
function finish(open: Open): Promise<Blob> {
  const { recorder, chunks } = open;
  const done = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
  });
  recorder.stop();
  release(open);
  return done;
}

/**
 * Dictation in the browser: the microphone, a live wave of how loud it is, and
 * the recording handed to `transcribe` when the person is done. The words come
 * from the server, so every browser hears Hindi and Hinglish the same.
 * The native app's twin is useAskDuncitVoice.
 */
export function useDictation(transcribe: (audio: Blob) => Promise<string | null>) {
  const [phase, setPhase] = useState<DictationPhase>('IDLE');
  const [levels, setLevels] = useState<number[]>(silentLevels);
  const open = useRef<Open | null>(null);

  useEffect(
    () => () => {
      if (open.current) release(open.current);
      open.current = null;
    },
    []
  );

  /** Resolves to why it could not listen, or null once it is listening. */
  const start = useCallback(async (): Promise<DictationRefusal | null> => {
    if (typeof MediaRecorder === 'undefined' || !globalThis.navigator?.mediaDevices?.getUserMedia) return 'UNSUPPORTED';
    let stream: MediaStream;
    try {
      stream = await globalThis.navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return 'PERMISSION';
    }
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream);
      recorder.start();
    } catch {
      // The browser gave the microphone and cannot record it: let it go again.
      stream.getTracks().forEach((track) => track.stop());
      return 'UNSUPPORTED';
    }
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    setLevels(silentLevels());
    open.current = { recorder, chunks, ...meter(stream, (level) => setLevels((before) => pushLevel(before, level))) };
    setPhase('LISTENING');
    return null;
  }, []);

  /** Stop, and read what was said: the words, or null when nothing was heard. A failure to read is thrown. */
  const stop = useCallback(async (): Promise<string | null> => {
    const current = open.current;
    if (!current) return null;
    open.current = null;
    setPhase('READING');
    try {
      const audio = await finish(current);
      return audio.size > 0 ? await transcribe(audio) : null;
    } finally {
      setPhase('IDLE');
    }
  }, [transcribe]);

  /** Stop and throw the sound away. */
  const cancel = useCallback(async (): Promise<void> => {
    const current = open.current;
    open.current = null;
    setPhase('IDLE');
    if (current) await finish(current);
  }, []);

  return { phase, levels, start, stop, cancel };
}
