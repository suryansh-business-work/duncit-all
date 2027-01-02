import { useCallback, useEffect, useRef, useState } from 'react';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import {
  DICTATION_TICK_MS,
  joinHeard,
  levelFromVolume,
  pushLevel,
  settleHeard,
  silentLevels,
  type DictationMode,
  type DictationPhase,
} from '@duncit/utils';
import { logs } from '@duncit/logs';

/** Errors that only mean nobody spoke yet, or that the recognizer was stopped on purpose. */
const HARMLESS = new Set(['no-speech', 'aborted', 'speech-timeout']);
/** How long a stopped recognizer may take to hand over its last words. */
export const LIVE_STOP_WAIT_MS = 1500;
/** The recording read again in LIVE_ACCURATE: 16 kHz 16-bit, small enough to send. */
const RECORDING = {
  persist: true,
  outputSampleRate: 16000,
  outputEncoding: 'pcmFormatInt16',
} as const;

/** The phone's speech recognizer is there and has a service to listen with. */
export function liveDictationAvailable(): boolean {
  try {
    return ExpoSpeechRecognitionModule.isRecognitionAvailable();
  } catch (error) {
    logs.mobileApp.warn('ask-duncit', 'live-dictation-check', { error });
    return false;
  }
}

interface Session {
  settled: string;
  unsure: string;
  complete: boolean;
  stopping: boolean;
  /** How many times the recognizer ran: Android 12 and older stop after each pause. */
  runs: number;
  uri: string | null;
  persist: boolean;
  ended: (() => void) | null;
}

const fresh = (persist: boolean): Session => ({
  settled: '',
  unsure: '',
  complete: true,
  stopping: false,
  runs: 1,
  uri: null,
  persist,
  ended: null,
});

/**
 * Live dictation on a phone — the twin of the web's useDictation: the Android /
 * iOS recognizer writes the words while somebody speaks, and its volume draws
 * the wave. In LIVE_ACCURATE the recognizer also keeps the recording, and
 * `readClip` reads it on the server once on stop.
 */
export function useLiveDictation(
  lang: string,
  mode: DictationMode,
  readClip: (uri: string, mime: string) => Promise<string | null>,
) {
  const [phase, setPhase] = useState<DictationPhase>('IDLE');
  const [levels, setLevels] = useState<number[]>(silentLevels);
  const [heard, setHeard] = useState('');
  const session = useRef<Session | null>(null);
  const mounted = useRef(true);

  // Leaving the screen lets the microphone go: a continuous recognizer would keep listening.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (!session.current) return;
      session.current = null;
      ExpoSpeechRecognitionModule.abort();
    };
  }, []);

  const begin = useCallback(
    (now: Session) => {
      ExpoSpeechRecognitionModule.start({
        lang,
        interimResults: true,
        continuous: true,
        maxAlternatives: 1,
        addsPunctuation: true,
        iosTaskHint: 'dictation',
        volumeChangeEventOptions: { enabled: true, intervalMillis: DICTATION_TICK_MS },
        recordingOptions: now.persist ? RECORDING : undefined,
      });
    },
    [lang],
  );

  useSpeechRecognitionEvent('result', (event) => {
    const now = session.current;
    if (!now) return;
    const words = event.results[0]?.transcript ?? '';
    // Android starts a new segment after each final result; iOS gives one final, the whole text, at the end.
    if (event.isFinal) {
      now.settled = joinHeard(now.settled, words);
      now.unsure = '';
    } else {
      now.unsure = words;
    }
    setHeard(joinHeard(now.settled, now.unsure));
  });
  useSpeechRecognitionEvent('volumechange', (event) => {
    if (session.current) setLevels((before) => pushLevel(before, levelFromVolume(event.value)));
  });
  useSpeechRecognitionEvent('error', (event) => {
    if (session.current && !HARMLESS.has(event.error)) {
      session.current.complete = false;
      logs.mobileApp.warn('ask-duncit', 'live-dictation', { error: event.error });
    }
  });
  useSpeechRecognitionEvent('audioend', (event) => {
    if (session.current) session.current.uri = event.uri;
  });
  useSpeechRecognitionEvent('end', () => {
    const now = session.current;
    if (!now) return;
    now.settled = joinHeard(now.settled, now.unsure);
    now.unsure = '';
    if (now.stopping || !now.complete) {
      now.ended?.();
      return;
    }
    now.runs += 1;
    try {
      begin(now);
    } catch (error) {
      // The recognizer refused to listen again: what was heard so far may be short.
      now.complete = false;
      logs.mobileApp.warn('ask-duncit', 'live-dictation-restart', { error });
    }
  });

  const start = useCallback(async (): Promise<string | null> => {
    try {
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) return 'PERMISSION';
      // The screen was left while the permission question was up.
      if (!mounted.current) return null;
      const now = fresh(
        mode === 'LIVE_ACCURATE' && ExpoSpeechRecognitionModule.supportsRecording(),
      );
      session.current = now;
      begin(now);
    } catch (error) {
      session.current = null;
      logs.mobileApp.warn('ask-duncit', 'live-dictation-start', { error });
      return 'UNSUPPORTED';
    }
    setLevels(silentLevels());
    setHeard('');
    setPhase('LISTENING');
    return null;
  }, [begin, mode]);

  const stop = useCallback(async (): Promise<string | null> => {
    const now = session.current;
    if (!now) return null;
    setPhase('READING');
    now.stopping = true;
    try {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, LIVE_STOP_WAIT_MS);
        now.ended = () => {
          clearTimeout(timer);
          resolve();
        };
        ExpoSpeechRecognitionModule.stop();
      });
      // A recording that missed earlier runs would read only the last part.
      const uri = now.runs === 1 ? now.uri : null;
      return await settleHeard(
        mode,
        { words: joinHeard(now.settled, now.unsure), complete: now.complete },
        async () => (uri ? readClip(uri, 'audio/wav') : null),
      );
    } finally {
      session.current = null;
      setPhase('IDLE');
      setHeard('');
    }
  }, [mode, readClip]);

  const cancel = useCallback(async (): Promise<void> => {
    if (!session.current) return;
    session.current = null;
    setPhase('IDLE');
    setHeard('');
    ExpoSpeechRecognitionModule.abort();
  }, []);

  return { phase, levels, heard, start, stop, cancel };
}
