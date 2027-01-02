import { useCallback, useEffect, useRef, useState } from 'react';
import { DICTATION_TICK_MS, levelFromWave, pushLevel, settleHeard, silentLevels, type DictationPhase } from '@duncit/utils';
import { speechEngineClass, startLiveSpeech, type LiveSpeech } from './liveSpeech';
import { useDictationMode } from './useDictationMode';

/** Why listening could not start. */
export type DictationRefusal = 'UNSUPPORTED' | 'PERMISSION';

interface Open {
  recorder: MediaRecorder;
  chunks: Blob[];
  context: AudioContext | null;
  timer: ReturnType<typeof setInterval> | null;
  /** The browser's engine writing the words live, when it has one. */
  live: LiveSpeech | null;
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

/** Start the browser's engine, or null when it has none or refuses to start. */
function listenLive(lang: string, onHeard: (words: string) => void): LiveSpeech | null {
  const Engine = speechEngineClass();
  if (!Engine) return null;
  try {
    return startLiveSpeech(Engine, lang, onHeard);
  } catch {
    // The engine would not start: the recording is read on the server instead.
    return null;
  }
}

export interface DictationOptions {
  /** The language the browser's engine listens in (dictationLanguage of the app's locale). */
  lang: string;
}

/**
 * Dictation in the browser: the microphone, a live wave of how loud it is, and
 * the words. Where the browser has a speech engine the words appear while the
 * person speaks; in the LIVE_ACCURATE mode (and in a browser with no engine)
 * the recording is also handed to `transcribe` on stop, so the server's reading
 * wins. The mode is chosen beside the mic and remembered on this browser.
 * The native app's twin is useAskDuncitVoice.
 */
export function useDictation(transcribe: (audio: Blob) => Promise<string | null>, { lang }: DictationOptions) {
  const [phase, setPhase] = useState<DictationPhase>('IDLE');
  const [levels, setLevels] = useState<number[]>(silentLevels);
  const [heard, setHeard] = useState('');
  const [mode, setMode] = useDictationMode();
  const [liveSupported] = useState(() => speechEngineClass() !== null);
  const open = useRef<Open | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      open.current?.live?.abort();
      if (open.current) release(open.current);
      open.current = null;
    };
  }, []);

  /** Resolves to why it could not listen, or null once it is listening. */
  const start = useCallback(async (): Promise<DictationRefusal | null> => {
    if (typeof MediaRecorder === 'undefined' || !globalThis.navigator?.mediaDevices?.getUserMedia) return 'UNSUPPORTED';
    let stream: MediaStream;
    try {
      stream = await globalThis.navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return 'PERMISSION';
    }
    // The screen was left while the permission question was up: let the microphone go.
    if (!mounted.current) {
      stream.getTracks().forEach((track) => track.stop());
      return null;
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
    setHeard('');
    const live = listenLive(lang, setHeard);
    open.current = { recorder, chunks, live, ...meter(stream, (level) => setLevels((before) => pushLevel(before, level))) };
    setPhase('LISTENING');
    return null;
  }, [lang]);

  /** Stop, and read what was said: the words, or null when nothing was heard. A failure to read is thrown. */
  const stop = useCallback(async (): Promise<string | null> => {
    const current = open.current;
    if (!current) return null;
    open.current = null;
    setPhase('READING');
    try {
      const live = current.live ? await current.live.stop() : null;
      // Always stopped: the recording is only read when the words need the server.
      const audio = finish(current);
      return await settleHeard(mode, live, async () => {
        const clip = await audio;
        return clip.size > 0 ? transcribe(clip) : null;
      });
    } finally {
      setPhase('IDLE');
      setHeard('');
    }
  }, [mode, transcribe]);

  /** Stop and throw the sound away. */
  const cancel = useCallback(async (): Promise<void> => {
    const current = open.current;
    open.current = null;
    setPhase('IDLE');
    setHeard('');
    current?.live?.abort();
    if (current) await finish(current);
  }, []);

  return { phase, levels, heard, mode, setMode, liveSupported, start, stop, cancel };
}
