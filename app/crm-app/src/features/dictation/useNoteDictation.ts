import { useCallback, useEffect, useRef, useState } from 'react';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { appendHeard, dictationLanguage, joinHeard } from '@duncit/utils';
import { logs } from '@duncit/logs';

import { useLocaleStore } from '@/stores/locale.store';

/** Errors that only mean nobody spoke yet, or that listening was stopped on purpose. */
const HARMLESS = new Set(['no-speech', 'aborted', 'speech-timeout']);

export type DictationProblem = 'PERMISSION' | 'FAILED';

/** The phone has a speech recognizer to listen with. */
export function speechAvailable(): boolean {
  try {
    return ExpoSpeechRecognitionModule.isRecognitionAvailable();
  } catch (error) {
    logs.crmApp.warn('dictation', 'check', { error });
    return false;
  }
}

interface Session {
  /** What the box held when the mic was tapped; the heard words go after it. */
  before: string;
  settled: string;
  unsure: string;
}

/**
 * Speak a note instead of typing it: the phone's own recognizer writes the
 * words into the box while the person speaks; nothing is sent to Duncit's
 * servers. `onText` receives the whole box each time — what was typed before
 * the mic, then what has been heard.
 */
export function useNoteDictation(onText: (text: string) => void) {
  const locale = useLocaleStore((state) => state.locale);
  const [available] = useState(speechAvailable);
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<DictationProblem | null>(null);
  const session = useRef<Session | null>(null);
  /** The person tapped stop: the next end of listening is the last. */
  const stopping = useRef(false);

  const begin = useCallback(() => {
    ExpoSpeechRecognitionModule.start({
      lang: dictationLanguage(locale),
      interimResults: true,
      continuous: true,
      maxAlternatives: 1,
      addsPunctuation: true,
      iosTaskHint: 'dictation',
    });
  }, [locale]);

  const fail = useCallback((what: string, error: unknown) => {
    logs.crmApp.warn('dictation', what, { error });
    session.current = null;
    setListening(false);
    setProblem('FAILED');
  }, []);

  const write = (now: Session) =>
    onText(appendHeard(now.before, joinHeard(now.settled, now.unsure)));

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
    write(now);
  });
  useSpeechRecognitionEvent('error', (event) => {
    if (session.current && !HARMLESS.has(event.error)) fail('listen', event.error);
  });
  useSpeechRecognitionEvent('end', () => {
    const now = session.current;
    if (!now) return;
    now.settled = joinHeard(now.settled, now.unsure);
    now.unsure = '';
    if (stopping.current) {
      write(now);
      session.current = null;
      return;
    }
    // Android 12 and older stop after each pause: keep listening until the person taps stop.
    try {
      begin();
    } catch (error) {
      fail('restart', error);
    }
  });

  // Leaving the screen while listening gives the microphone back.
  useEffect(
    () => () => {
      if (session.current) ExpoSpeechRecognitionModule.abort();
    },
    [],
  );

  const start = useCallback(
    async (typed: string) => {
      setProblem(null);
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) {
        setProblem('PERMISSION');
        return;
      }
      session.current = { before: typed.trim(), settled: '', unsure: '' };
      stopping.current = false;
      try {
        begin();
        setListening(true);
      } catch (error) {
        fail('start', error);
      }
    },
    [begin, fail],
  );

  /** Stop listening; the last words still arrive and are written in. */
  const stop = useCallback(() => {
    stopping.current = true;
    setListening(false);
    ExpoSpeechRecognitionModule.stop();
  }, []);

  return { available, listening, problem, start, stop };
}
