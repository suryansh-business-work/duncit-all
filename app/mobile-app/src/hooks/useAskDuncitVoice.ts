import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioModule,
  RecordingPresets,
  createAudioPlayer,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
  type AudioPlayer,
} from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import {
  ASK_DUNCIT_SPEAK_PATH,
  DICTATION_TICK_MS,
  bytesToBase64,
  dictationLanguage,
  errorKey,
  levelFromDecibels,
  markdownToPlainText,
  pushLevel,
  silentLevels,
  type DictationControls,
  type DictationPhase,
} from '@duncit/utils';
import { logs } from '@duncit/logs';

import { config } from '@/constants/config';
import { useLocaleStore } from '@/stores/locale.store';
import { useDictationMode } from './dictation/useDictationMode';
import { liveDictationAvailable, useLiveDictation } from './dictation/useLiveDictation';
import { authHeaders, refused, transcribeClip } from './dictation/voiceApi';

/**
 * Voice for Ask Duncit on native — the twin of mWeb's useVoice, against the
 * same two server endpoints: dictation (the phone's recognizer writes the words
 * live, and in the accuracy mode its recording is read again on the server; a
 * phone with no recognizer records with expo-audio and the server reads the
 * clip) and answers read aloud from the server's MP3.
 */

export type VoiceError = 'PERMISSION' | 'UNSUPPORTED' | 'FAILED';

const SPEECH_FILE = `${FileSystem.cacheDirectory ?? ''}ask-duncit-speech.mp3`;
/** Metering is what draws the wave; the rest is the usual voice preset. */
const DICTATION_PRESET = { ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true };

/** The microphone as a live wave while it listens, and the server's words when it stops. */
function useDictationRecorder(query: string): DictationControls {
  const recorder = useAudioRecorder(DICTATION_PRESET);
  const status = useAudioRecorderState(recorder, DICTATION_TICK_MS);
  const [phase, setPhase] = useState<DictationPhase>('IDLE');
  const [levels, setLevels] = useState<number[]>(silentLevels);
  const listening = useRef(false);
  listening.current = phase === 'LISTENING';

  // Leaving while it records: expo-audio frees the recorder, the audio session goes back to playback.
  useEffect(
    () => () => {
      if (listening.current)
        setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(
          (error: unknown) => logs.mobileApp.warn('ask-duncit', 'release', { error }),
        );
    },
    [],
  );

  // One bar per reading of the meter, only while it listens.
  useEffect(() => {
    if (phase === 'LISTENING')
      setLevels((before) => pushLevel(before, levelFromDecibels(status.metering)));
  }, [phase, status]);

  const start = useCallback(async (): Promise<VoiceError | null> => {
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) return 'PERMISSION';
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setLevels(silentLevels());
      setPhase('LISTENING');
      return null;
    } catch (error) {
      logs.mobileApp.warn('ask-duncit', 'record', { error });
      return 'UNSUPPORTED';
    }
  }, [recorder]);

  /** Stop recording and give the microphone back to playback. */
  const release = useCallback(async () => {
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
  }, [recorder]);

  const stop = useCallback(async (): Promise<string | null> => {
    if (phase !== 'LISTENING') return null;
    setPhase('READING');
    try {
      await release();
      const uri = recorder.uri;
      if (!uri) return null;
      return await transcribeClip(query, uri, 'audio/mp4');
    } catch (error) {
      logs.mobileApp.warn('ask-duncit', 'transcribe', { error });
      return null;
    } finally {
      setPhase('IDLE');
    }
  }, [phase, query, recorder, release]);

  const cancel = useCallback(async (): Promise<void> => {
    if (phase !== 'LISTENING') return;
    setPhase('IDLE');
    try {
      await release();
    } catch (error) {
      logs.mobileApp.warn('ask-duncit', 'cancel', { error });
    }
  }, [phase, release]);

  return { phase, levels, start, stop, cancel };
}

/**
 * The mic: live words where the phone has a recognizer, the recording read on
 * the server where it has none; with the mode chosen beside the mic.
 */
function useVoiceDictation(query: string): DictationControls {
  // The app's language, from the same store the translator reads.
  const locale = useLocaleStore((state) => state.locale);
  const [mode, setMode] = useDictationMode();
  const [liveSupported] = useState(liveDictationAvailable);
  const readClip = useCallback(
    (uri: string, mime: string) => transcribeClip(query, uri, mime),
    [query],
  );
  const live = useLiveDictation(dictationLanguage(locale), mode, readClip);
  const recorded = useDictationRecorder(query);
  const chosen = liveSupported ? live : recorded;
  return { ...chosen, mode, setMode, liveSupported };
}

export function useAskDuncitVoice(role: string) {
  const query = `?role=${encodeURIComponent(role)}`;
  const dictation = useVoiceDictation(query);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [speakError, setSpeakError] = useState<string | null>(null);
  const player = useRef<AudioPlayer | null>(null);
  // The newest read-aloud: an older one still on its way plays nothing.
  const reading = useRef(0);

  useEffect(
    () => () => {
      reading.current += 1;
      player.current?.remove();
    },
    [],
  );

  const stopSpeaking = useCallback(() => {
    reading.current += 1;
    player.current?.remove();
    player.current = null;
    setSpeakingId(null);
  }, []);

  const speak = useCallback(
    async (messageId: string, markdown: string): Promise<boolean> => {
      if (speakingId === messageId) {
        stopSpeaking();
        return true;
      }
      stopSpeaking();
      const mine = reading.current;
      setSpeakError(null);
      setSpeakingId(messageId);
      try {
        const res = await fetch(`${config.apiUrl}${ASK_DUNCIT_SPEAK_PATH}${query}`, {
          method: 'POST',
          headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: markdownToPlainText(markdown) }),
        });
        if (!res.ok) return await refused('speak', res);
        const bytes = new Uint8Array(await res.arrayBuffer());
        // Stopped, replaced by another answer, or the screen was left meanwhile.
        if (mine !== reading.current) return true;
        await FileSystem.writeAsStringAsync(SPEECH_FILE, bytesToBase64(bytes), {
          encoding: FileSystem.EncodingType.Base64,
        });
        if (mine !== reading.current) return true;
        const next = createAudioPlayer({ uri: SPEECH_FILE });
        player.current = next;
        next.addListener('playbackStatusUpdate', (status) => {
          if (status.didJustFinish) stopSpeaking();
        });
        next.play();
        return true;
      } catch (error) {
        logs.mobileApp.warn('ask-duncit', 'speak', { error });
        if (mine !== reading.current) return true;
        setSpeakingId(null);
        setSpeakError(errorKey('INTERNAL'));
        return false;
      }
    },
    [query, speakingId, stopSpeaking],
  );

  const clearSpeakError = useCallback(() => setSpeakError(null), []);

  return { dictation, speakingId, speak, stopSpeaking, speakError, clearSpeakError };
}
